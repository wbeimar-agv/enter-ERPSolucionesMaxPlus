import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
  ROLE_LABELS,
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
    return typeof raw === "boolean" ? raw : true;
  }
  if (typeof raw === "boolean") return raw;
  if (raw && typeof raw === "object") return raw as SubmodulePermissions;
  return true;
}

/** Genera un key seguro a partir de un nombre (para el campo role de role_modules). */
function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, "_")
    .replace(/^_|_$/g, "");
}

interface RoleModuleRow {
  id: string;
  role: string;
  name: string | null;
  description: string | null;
  modules: Record<string, unknown> | null;
  is_system: boolean;
  status: string;
}

export function RolesPanel() {
  const [rows, setRows] = useState<RoleModuleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<RoleModuleRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleModuleRow | null>(null);

  // Form state
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [modules, setModules] = useState<Record<ModuleKey, ModuleConfig>>(buildDefaultModules());
  const [expanded, setExpanded] = useState<Set<ModuleKey>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const fetchRoles = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("role_modules")
      .select("id, role, name, description, modules, is_system, status")
      .order("is_system", { ascending: false })
      .order("name");
    if (error) {
      toast.error("No se pudieron cargar los roles", { description: error.message });
    } else {
      setRows((data as RoleModuleRow[] | null) ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRoles();
  }, []);

  const openCreate = () => {
    setEditingRow(null);
    setRoleName("");
    setRoleDescription("");
    setModules(buildDefaultModules());
    setExpanded(new Set());
    setFormOpen(true);
  };

  const openEdit = (row: RoleModuleRow) => {
    setEditingRow(row);
    setRoleName(row.name ?? ROLE_LABELS[row.role as keyof typeof ROLE_LABELS] ?? row.role);
    setRoleDescription(row.description ?? "");
    const raw = (row.modules as Record<string, unknown> | null) ?? {};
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

  const isModuleOn = (key: ModuleKey) => modules[key] !== false;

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
    if (!roleName.trim()) {
      toast.error("El nombre del rol es obligatorio");
      return;
    }
    setSubmitting(true);

    if (editingRow) {
      // Editar rol existente (sistema o personalizado)
      const { error } = await supabase
        .from("role_modules")
        .update({
          name: roleName,
          description: roleDescription || null,
          modules,
        })
        .eq("id", editingRow.id);
      setSubmitting(false);
      if (error) {
        toast.error("No se pudo guardar el rol", { description: error.message });
        return;
      }
      toast.success("Rol actualizado");
    } else {
      // Crear nuevo rol personalizado
      const roleKey = slugify(roleName);
      const { error } = await supabase.from("role_modules").insert({
        role: roleKey,
        name: roleName,
        description: roleDescription || null,
        modules,
        is_system: false,
        status: "activo",
      });
      setSubmitting(false);
      if (error) {
        toast.error("No se pudo crear el rol", { description: error.message });
        return;
      }
      toast.success("Rol creado");
    }
    setFormOpen(false);
    fetchRoles();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("role_modules").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar el rol", { description: error.message });
    } else {
      toast.success("Rol eliminado");
      fetchRoles();
    }
    setDeleteTarget(null);
  };

  const visibleModulesCount = (row: RoleModuleRow) => {
    const raw = (row.modules as Record<string, unknown> | null) ?? {};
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
          Configura qué módulos, submódulos y acciones CRUD tiene permitido cada rol. Los roles del
          sistema se pueden editar pero no eliminar; los personalizados se pueden crear, editar y eliminar.
        </p>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Nuevo rol
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay roles configurados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rol</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Módulos visibles</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead className="w-20" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name ?? row.role}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.description || "—"}</TableCell>
                <TableCell>
                  <Badge variant="secondary">
                    {visibleModulesCount(row)} de {ACCESS_TREE.length}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={row.is_system ? "outline" : "default"}>
                    {row.is_system ? "Sistema" : "Personalizado"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    {!row.is_system && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(row)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRow ? `Editar rol: ${editingRow.name ?? editingRow.role}` : "Nuevo rol"}</DialogTitle>
            <DialogDescription>
              Marca módulos, submódulos y las acciones CRUD permitidas. {grantedCount} elemento(s) habilitado(s).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="role-name">Nombre del rol</Label>
              <Input
                id="role-name"
                required
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                disabled={!!editingRow?.is_system}
                placeholder="ej. Coordinador de Operaciones"
              />
              {editingRow?.is_system && (
                <p className="text-xs text-muted-foreground">Los roles del sistema no pueden cambiar de nombre.</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="role-description">Descripción (opcional)</Label>
              <Input
                id="role-description"
                value={roleDescription}
                onChange={(e) => setRoleDescription(e.target.value)}
                placeholder="Describe el alcance de este rol"
              />
            </div>
            <div className="space-y-1 rounded-lg border border-border p-3">
              <Label>Permisos del rol</Label>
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
                {editingRow ? "Guardar cambios" : "Crear rol"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar rol?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el rol "{deleteTarget?.name ?? deleteTarget?.role}". Los usuarios que lo
              tengan asignado volverán a su rol base del sistema.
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
