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
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type AppRole,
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
import { Loader2, Pencil, ChevronDown, ChevronRight } from "lucide-react";

const ROLE_ORDER: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"];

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

interface RoleModuleRow {
  role: string;
  modules: Record<string, unknown> | null;
}

export function RolesPanel() {
  const [roleModules, setRoleModules] = useState<Record<string, RoleModuleRow>>({});
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<AppRole | null>(null);
  const [modules, setModules] = useState<Record<ModuleKey, ModuleConfig>>(buildDefaultModules());
  const [expanded, setExpanded] = useState<Set<ModuleKey>>(new Set());
  const [submitting, setSubmitting] = useState(false);

  const fetchRoleModules = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("role_modules").select("role, modules");
    if (error) {
      toast.error("No se pudieron cargar las configuraciones de rol", { description: error.message });
    } else {
      const map: Record<string, RoleModuleRow> = {};
      for (const row of (data as RoleModuleRow[] | null) ?? []) {
        map[row.role] = row;
      }
      setRoleModules(map);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRoleModules();
  }, []);

  const openEdit = (role: AppRole) => {
    setEditingRole(role);
    const existing = roleModules[role];
    const raw = (existing?.modules as Record<string, unknown> | null) ?? {};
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
    if (!editingRole) return;
    setSubmitting(true);
    const { error } = await supabase
      .from("role_modules")
      .upsert({ role: editingRole, modules })
      .eq("role", editingRole);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la configuración del rol", { description: error.message });
      return;
    }
    toast.success("Configuración del rol actualizada");
    setFormOpen(false);
    fetchRoleModules();
  };

  const visibleModulesCount = (role: AppRole) => {
    const raw = (roleModules[role]?.modules as Record<string, unknown> | null) ?? {};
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
      <p className="text-sm text-muted-foreground">
        Configura qué módulos, submódulos y acciones CRUD (ver/crear/editar/eliminar) tiene permitido
        cada rol del sistema. Esta configuración se aplica cuando un usuario <strong>no tiene</strong> un
        perfil de acceso personal asignado; si lo tiene, el perfil personal toma prioridad.
      </p>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rol</TableHead>
              <TableHead>Alcance de acceso</TableHead>
              <TableHead>Módulos visibles</TableHead>
              <TableHead className="w-16" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {ROLE_ORDER.map((role) => {
              const hasConfig = !!roleModules[role];
              return (
                <TableRow key={role}>
                  <TableCell className="font-medium">{ROLE_LABELS[role]}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</TableCell>
                  <TableCell>
                    <Badge variant={hasConfig ? "secondary" : "outline"}>
                      {hasConfig ? `${visibleModulesCount(role)} de ${ACCESS_TREE.length}` : "Sin configurar"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(role)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Configurar rol: {editingRole ? ROLE_LABELS[editingRole] : ""}</DialogTitle>
            <DialogDescription>
              Marca módulos, submódulos y las acciones CRUD permitidas para este rol. {grantedCount} elemento(s) habilitado(s).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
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
                Guardar configuración
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
