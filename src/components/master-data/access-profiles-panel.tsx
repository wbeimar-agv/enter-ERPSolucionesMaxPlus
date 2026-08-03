import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  CAN_MANAGE_ACCESS_PROFILES,
  type AccessProfile,
  type CrudAction,
  type CrudActions,
  type ModuleConfig,
  type ModuleKey,
  type SubmodulePermissions,
} from "@/lib/types";
import {
  ACCESS_TREE,
  buildDefaultModules,
  submodulesOf,
} from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, ChevronDown, ChevronRight } from "lucide-react";

const CRUD_ACTIONS: { key: CrudAction; label: string }[] = [
  { key: "read", label: "Ver" },
  { key: "create", label: "Crear" },
  { key: "update", label: "Editar" },
  { key: "delete", label: "Eliminar" },
];

const FULL_ACTIONS: CrudActions = { read: true, create: true, update: true, delete: true };

/** Lee la config de un módulo desde el jsonb crudo, normalizando a la forma anidada. */
function readModuleConfig(raw: unknown, moduleKey: ModuleKey): ModuleConfig {
  const subs = submodulesOf(moduleKey);
  if (subs.length === 0) {
    // Link-módulo: solo visibilidad (booleano). Un objeto viejo se trata como "true".
    return typeof raw === "boolean" ? raw : true;
  }
  if (typeof raw === "boolean") return raw; // perfil viejo: true = acceso total
  if (raw && typeof raw === "object") return raw as SubmodulePermissions;
  return true;
}

export function AccessProfilesPanel() {
  const { profile } = useAuth();
  const [profiles, setProfiles] = useState<AccessProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AccessProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccessProfile | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [modules, setModules] = useState<Record<ModuleKey, ModuleConfig>>(buildDefaultModules());
  const [expanded, setExpanded] = useState<Set<ModuleKey>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const canManage = profile ? CAN_MANAGE_ACCESS_PROFILES.includes(profile.role) : false;

  const fetchProfiles = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("access_profiles").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar los perfiles de acceso", { description: error.message });
    } else {
      setProfiles(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProfiles();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setModules(buildDefaultModules());
    setExpanded(new Set());
    setFormOpen(true);
  };

  const openEdit = (item: AccessProfile) => {
    setEditing(item);
    setName(item.name);
    setDescription(item.description ?? "");
    const raw = (item.modules as Record<string, unknown> | null) ?? {};
    const next = {} as Record<ModuleKey, ModuleConfig>;
    for (const m of ACCESS_TREE) next[m.key] = readModuleConfig(raw[m.key], m.key);
    setModules(next);
    setExpanded(new Set());
    setFormOpen(true);
  };

  const toggleExpanded = (key: ModuleKey) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  /** ¿Está "visible" un módulo (no apagado)? */
  const isModuleOn = (key: ModuleKey) => modules[key] !== false;

  /** Submódulos efectivos de un módulo (objeto normalizado) */
  const submoduleState = (key: ModuleKey): SubmodulePermissions => {
    const cfg = modules[key];
    if (cfg === true || cfg === false) return {};
    return cfg;
  };

  const setModuleOn = (key: ModuleKey, on: boolean) => {
    setModules((prev) => {
      const next = { ...prev };
      const subs = submodulesOf(key);
      if (!on) {
        next[key] = false;
      } else if (subs.length === 0) {
        next[key] = true;
      } else {
        // Al activar un grupo, si estaba apagado, se reconstruye con acceso total.
        next[key] = prev[key] === false ? buildDefaultModules()[key] : prev[key];
      }
      return next;
    });
  };

  const toggleAction = (
    moduleKey: ModuleKey,
    submoduleKey: string,
    action: CrudAction,
    value: boolean
  ) => {
    setModules((prev) => {
      const next = { ...prev };
      const cfg = prev[moduleKey];
      const base: SubmodulePermissions =
        cfg === true || cfg === false ? {} : { ...cfg };
      const cur = base[submoduleKey] ?? { ...FULL_ACTIONS };
      base[submoduleKey] = { ...cur, [action]: value };
      next[moduleKey] = base;
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, description: description || null, modules };
    const { error } = editing
      ? await supabase.from("access_profiles").update(payload).eq("id", editing.id)
      : await supabase.from("access_profiles").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el perfil de acceso", { description: error.message });
      return;
    }
    toast.success(editing ? "Perfil de acceso actualizado" : "Perfil de acceso creado");
    setFormOpen(false);
    fetchProfiles();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("access_profiles").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Perfil de acceso eliminado");
      fetchProfiles();
    }
    setDeleteTarget(null);
  };

  const visibleModulesCount = (item: AccessProfile) => {
    const raw = (item.modules as Record<string, unknown> | null) ?? {};
    return ACCESS_TREE.filter((m) => raw[m.key] !== false).length;
  };

  const grantedCount = useMemo(() => {
    let n = 0;
    for (const m of ACCESS_TREE) {
      if (modules[m.key] === false) continue;
      if (m.submodules.length === 0) n += 1;
      else n += m.submodules.length;
    }
    return n;
  }, [modules]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define qué módulos, submódulos y acciones CRUD (ver/crear/editar/eliminar) puede usar un
          usuario con este perfil. Es una capa restrictiva sobre el rol: nunca da más de lo que el
          rol ya permite.
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo perfil
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : profiles.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay perfiles de acceso registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Módulos visibles</TableHead>
              {canManage && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{item.description || "—"}</TableCell>
                <TableCell>
                  <Badge variant="secondary">
                    {visibleModulesCount(item)} de {ACCESS_TREE.length}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(item)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(item)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar perfil de acceso" : "Nuevo perfil de acceso"}</DialogTitle>
            <DialogDescription>
              Marca módulos, submódulos y las acciones CRUD permitidas. {grantedCount} elemento(s) habilitado(s).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="access-profile-name">Nombre</Label>
              <Input id="access-profile-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="access-profile-description">Descripción (opcional)</Label>
              <Input
                id="access-profile-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-1 rounded-lg border border-border p-3">
              <Label>Permisos</Label>
              <div className="space-y-1 pt-1">
                {ACCESS_TREE.map((m) => {
                  const on = isModuleOn(m.key);
                  const isOpen = expanded.has(m.key);
                  const subs = m.submodules;
                  return (
                    <div key={m.key} className="rounded-md border border-border/60">
                      <div className="flex items-center gap-2 p-2">
                        {subs.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleExpanded(m.key)}
                            className="text-muted-foreground hover:text-foreground"
                            aria-label={isOpen ? "Contraer" : "Expandir"}
                          >
                            {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                          </button>
                        ) : (
                          <span className="inline-block w-4" />
                        )}
                        <Checkbox checked={on} onCheckedChange={(v) => setModuleOn(m.key, !!v)} />
                        <span className="text-sm font-medium">{m.label}</span>
                      </div>
                      {subs.length > 0 && isOpen && on && (
                        <div className="space-y-2 border-t border-border/60 bg-muted/30 p-2 pl-8">
                          {subs.map((s) => {
                            const state = submoduleState(m.key)[s.key] ?? FULL_ACTIONS;
                            return (
                              <div key={s.key} className="flex flex-wrap items-center gap-4">
                                <span className="w-44 text-sm text-muted-foreground">{s.label}</span>
                                <div className="flex flex-wrap gap-4">
                                  {CRUD_ACTIONS.map((a) => (
                                    <label key={a.key} className="flex items-center gap-1.5 text-xs">
                                      <Checkbox
                                        checked={state[a.key]}
                                        onCheckedChange={(v) => toggleAction(m.key, s.key, a.key, !!v)}
                                      />
                                      {a.label}
                                    </label>
                                  ))}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {subs.length > 0 && isOpen && !on && (
                        <p className="border-t border-border/60 p-2 pl-8 text-xs text-muted-foreground">
                          Módulo desactivado.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar perfil de acceso?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{deleteTarget?.name}". Los usuarios que lo tengan asignado volverán a ver todo lo
              que su rol permite.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
