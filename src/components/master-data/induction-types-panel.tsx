import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  CAN_DELETE_RECORDS, CAN_MANAGE_INDUCTION, type InductionType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

export function InductionTypesPanel() {
  const { profile } = useAuth();
  const [types, setTypes] = useState<InductionType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InductionType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InductionType | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile, "tablas_maestras", "sgsst", CAN_MANAGE_INDUCTION, CAN_DELETE_RECORDS
  );

  const fetchData = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("induction_types").select("*").order("name");
    if (error) toast.error("No se pudieron cargar los tipos de inducción", { description: error.message });
    setTypes(data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setEditing(null); setName(""); setDescription(""); setStatus("activo"); setFormOpen(true); };
  const openEdit = (t: InductionType) => {
    setEditing(t); setName(t.name); setDescription(t.description ?? ""); setStatus(t.status as "activo" | "inactivo"); setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, description: description || null, status };
    const { data: saved, error } = editing
      ? await supabase.from("induction_types").update(payload).eq("id", editing.id).select().single()
      : await supabase.from("induction_types").insert(payload).select().single();
    setSubmitting(false);
    if (error || !saved) { toast.error("No se pudo guardar", { description: error?.message }); return; }
    toast.success(editing ? "Tipo actualizado" : "Tipo creado");
    setFormOpen(false); fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("induction_types").delete().eq("id", deleteTarget.id);
    if (error) { toast.error("No se pudo eliminar", { description: error.message }); }
    else { toast.success("Tipo eliminado"); fetchData(); }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">Tipos de inducción configurables para los empleados.</p>
        {canCreate && <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4" />Nuevo tipo</Button>}
      </div>
      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : types.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de inducción registrados.</p>
      ) : (
        <Table>
          <TableHeader><TableRow>
            <TableHead>Nombre</TableHead><TableHead>Descripción</TableHead><TableHead>Estado</TableHead>
            {(canManage || canDelete) && <TableHead className="w-20" />}
          </TableRow></TableHeader>
          <TableBody>
            {types.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="font-medium">{t.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{t.description ?? "—"}</TableCell>
                <TableCell><Badge variant={t.status === "activo" ? "success" : "secondary"}>{t.status === "activo" ? "Activo" : "Inactivo"}</Badge></TableCell>
                {(canManage || canDelete) && (
                  <TableCell><div className="flex gap-1">
                    {canManage && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}><Pencil className="h-3.5 w-3.5" /></Button>}
                    {canDelete && <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(t)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div></TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Editar tipo" : "Nuevo tipo de inducción"}</DialogTitle>
          <DialogDescription>Configura el tipo de inducción y sus preguntas.</DialogDescription></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="it-name">Nombre</Label><Input id="it-name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="space-y-2"><Label htmlFor="it-desc">Descripción</Label><Textarea id="it-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            <div className="space-y-2"><Label>Estado</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "activo" | "inactivo")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="activo">Activo</SelectItem><SelectItem value="inactivo">Inactivo</SelectItem></SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={submitting}>{submitting && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>¿Eliminar tipo?</AlertDialogTitle>
          <AlertDialogDescription>Se eliminará "{deleteTarget?.name}" y todas sus preguntas.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
