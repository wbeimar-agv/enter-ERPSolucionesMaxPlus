import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { CAN_MANAGE_MEMO_TYPES, type MemoType } from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const EMPTY = {
  name: "",
  description: "",
  legal_basis: "",
  requires_descargos: true,
  body_template: "",
};

export function MemoTypesPanel() {
  const { profile } = useAuth();
  const [types, setTypes] = useState<MemoType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MemoType | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MemoType | null>(null);

  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_MEMO_TYPES.includes(profile.role) : false);

  const fetchTypes = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("memo_types").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar los tipos de memorando", { description: error.message });
    } else {
      setTypes(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchTypes();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormOpen(true);
  };

  const openEdit = (type: MemoType) => {
    setEditing(type);
    setForm({
      name: type.name,
      description: type.description ?? "",
      legal_basis: type.legal_basis ?? "",
      requires_descargos: type.requires_descargos,
      body_template: type.body_template ?? "",
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      name: form.name,
      description: form.description || null,
      legal_basis: form.legal_basis || null,
      requires_descargos: form.requires_descargos,
      body_template: form.body_template || null,
    };
    const { error } = editing
      ? await supabase.from("memo_types").update(payload).eq("id", editing.id)
      : await supabase.from("memo_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo actualizado" : "Tipo creado");
    setFormOpen(false);
    fetchTypes();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("memo_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo eliminado");
      fetchTypes();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Tabla maestra de tipos de memorando, con su base normativa y plantilla de redacción.
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate} className="bg-module text-module-foreground hover:bg-module/90">
            <Plus className="h-4 w-4" />
            Nuevo tipo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : types.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de memorando registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Requiere descargos</TableHead>
              <TableHead>Estado</TableHead>
              {canManage && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="font-medium">{t.name}</TableCell>
                <TableCell>
                  <Badge variant={t.requires_descargos ? "warning" : "secondary"}>
                    {t.requires_descargos ? "Sí" : "No"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={t.status === "activo" ? "success" : "secondary"}>
                    {t.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(t)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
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
            <DialogTitle>{editing ? "Editar tipo de memorando" : "Nuevo tipo de memorando"}</DialogTitle>
            <DialogDescription>
              Define la redacción base y la normatividad colombiana aplicable a este tipo de llamado de atención.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="memo-type-name">Nombre</Label>
              <Input
                id="memo-type-name"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memo-type-desc">Descripción / cuándo se usa</Label>
              <Textarea
                id="memo-type-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memo-type-legal">Base normativa (Colombia)</Label>
              <Textarea
                id="memo-type-legal"
                rows={2}
                value={form.legal_basis}
                onChange={(e) => setForm((f) => ({ ...f, legal_basis: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="memo-type-body">Plantilla de redacción</Label>
              <Textarea
                id="memo-type-body"
                rows={8}
                value={form.body_template}
                onChange={(e) => setForm((f) => ({ ...f, body_template: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Puedes usar variables como {"{{empleado}}"}, {"{{documento}}"}, {"{{cliente}}"}, {"{{especialidad}}"},{" "}
                {"{{fecha}}"} y {"{{hechos}}"}, que se completan al crear el memorando.
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={form.requires_descargos}
                onCheckedChange={(v) => setForm((f) => ({ ...f, requires_descargos: !!v }))}
              />
              Este tipo requiere hoja de descargos del empleado
            </label>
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
            <AlertDialogTitle>¿Eliminar tipo de memorando?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}".</AlertDialogDescription>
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
