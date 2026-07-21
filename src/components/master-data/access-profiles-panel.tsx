import { useEffect, useState } from "react";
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
  MODULE_LABELS,
  type AccessProfile,
  type ModuleKey,
  type ModulePermissions,
} from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const MODULE_ORDER: ModuleKey[] = [
  "dashboard",
  "negocios",
  "personal",
  "nomina",
  "reportes",
  "tablas_maestras",
  "usuarios",
];

const EMPTY_MODULES: ModulePermissions = {
  dashboard: true,
  negocios: true,
  personal: true,
  nomina: true,
  reportes: true,
  tablas_maestras: true,
  usuarios: true,
};

export function AccessProfilesPanel() {
  const { profile } = useAuth();
  const [profiles, setProfiles] = useState<AccessProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AccessProfile | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccessProfile | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [modules, setModules] = useState<ModulePermissions>(EMPTY_MODULES);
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
    setModules(EMPTY_MODULES);
    setFormOpen(true);
  };

  const openEdit = (item: AccessProfile) => {
    setEditing(item);
    setName(item.name);
    setDescription(item.description ?? "");
    setModules({ ...EMPTY_MODULES, ...(item.modules as Partial<ModulePermissions>) });
    setFormOpen(true);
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
    const m = item.modules as Partial<ModulePermissions>;
    return MODULE_ORDER.filter((key) => m?.[key] !== false).length;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define perfiles que restringen qué módulos ve un usuario en el menú, como capa adicional a
          su rol. Un usuario sin perfil asignado ve todo lo que su rol ya permite.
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
                    {visibleModulesCount(item)} de {MODULE_ORDER.length}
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
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar perfil de acceso" : "Nuevo perfil de acceso"}</DialogTitle>
            <DialogDescription>
              Marca los módulos que un usuario con este perfil podrá ver en el menú.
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
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Módulos visibles</Label>
              <div className="space-y-2 pt-1">
                {MODULE_ORDER.map((key) => (
                  <label key={key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={modules[key]}
                      onCheckedChange={(checked) =>
                        setModules((m) => ({ ...m, [key]: !!checked }))
                      }
                    />
                    {MODULE_LABELS[key]}
                  </label>
                ))}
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
