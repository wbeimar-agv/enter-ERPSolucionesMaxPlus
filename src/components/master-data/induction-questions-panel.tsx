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
  CAN_DELETE_RECORDS, CAN_MANAGE_INDUCTION,
  type InductionGroup, type InductionQuestion, type InductionType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, FolderOpen } from "lucide-react";

const NONE = "__none__";

export function InductionQuestionsPanel() {
  const { profile } = useAuth();
  const [types, setTypes] = useState<InductionType[]>([]);
  const [questions, setQuestions] = useState<InductionQuestion[]>([]);
  const [groups, setGroups] = useState<InductionGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTypeId, setFilterTypeId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InductionQuestion | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InductionQuestion | null>(null);
  const [inductionTypeId, setInductionTypeId] = useState("");
  const [groupName, setGroupName] = useState("General");
  const [questionText, setQuestionText] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  // Group management state
  const [groupFormOpen, setGroupFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<InductionGroup | null>(null);
  const [grpName, setGrpName] = useState("");
  const [grpDesc, setGrpDesc] = useState("");
  const [grpSort, setGrpSort] = useState(0);
  const [grpSubmitting, setGrpSubmitting] = useState(false);
  const [deleteGroup, setDeleteGroup] = useState<InductionGroup | null>(null);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile, "tablas_maestras", "sgsst", CAN_MANAGE_INDUCTION, CAN_DELETE_RECORDS
  );

  const fetchTypes = async () => {
    const { data } = await supabase.from("induction_types").select("*").eq("status", "activo").order("name");
    setTypes(data ?? []);
    if (data && data.length > 0 && !filterTypeId) setFilterTypeId(data[0].id);
  };

  const fetchQuestions = async () => {
    if (!filterTypeId) { setQuestions([]); setLoading(false); return; }
    setLoading(true);
    const [qRes, gRes] = await Promise.all([
      supabase.from("induction_questions").select("*").eq("induction_type_id", filterTypeId).order("group_name").order("sort_order"),
      supabase.from("induction_groups").select("*").eq("induction_type_id", filterTypeId).order("sort_order"),
    ]);
    if (qRes.error) toast.error("No se pudieron cargar las preguntas", { description: qRes.error.message });
    setQuestions(qRes.data ?? []);
    setGroups(gRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchTypes(); }, []);
  useEffect(() => { fetchQuestions(); }, [filterTypeId]);

  const groupsMap = new Map(groups.map((g) => [g.group_name, g]));

  const openCreate = () => {
    setEditing(null); setInductionTypeId(filterTypeId);
    setGroupName(groups.length > 0 ? groups[0].group_name : "General");
    setQuestionText(""); setSortOrder(0); setStatus("activo"); setFormOpen(true);
  };
  const openEdit = (q: InductionQuestion) => {
    setEditing(q); setInductionTypeId(q.induction_type_id); setGroupName(q.group_name);
    setQuestionText(q.question_text); setSortOrder(q.sort_order); setStatus(q.status as "activo" | "inactivo");
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { induction_type_id: inductionTypeId, group_name: groupName, question_text: questionText, sort_order: sortOrder, status };
    const { data: saved, error } = editing
      ? await supabase.from("induction_questions").update(payload).eq("id", editing.id).select().single()
      : await supabase.from("induction_questions").insert(payload).select().single();
    setSubmitting(false);
    if (error || !saved) { toast.error("No se pudo guardar", { description: error?.message }); return; }
    toast.success(editing ? "Pregunta actualizada" : "Pregunta creada");
    setFormOpen(false); fetchQuestions();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("induction_questions").delete().eq("id", deleteTarget.id);
    if (error) { toast.error("No se pudo eliminar", { description: error.message }); }
    else { toast.success("Pregunta eliminada"); fetchQuestions(); }
    setDeleteTarget(null);
  };

  // Group CRUD
  const openCreateGroup = () => {
    setEditingGroup(null); setGrpName(""); setGrpDesc(""); setGrpSort(0); setGroupFormOpen(true);
  };
  const openEditGroup = (g: InductionGroup) => {
    setEditingGroup(g); setGrpName(g.group_name); setGrpDesc(g.description ?? ""); setGrpSort(g.sort_order);
    setGroupFormOpen(true);
  };
  const handleGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setGrpSubmitting(true);
    const payload = { induction_type_id: filterTypeId, group_name: grpName, description: grpDesc || null, sort_order: grpSort };
    const { data: saved, error } = editingGroup
      ? await supabase.from("induction_groups").update(payload).eq("id", editingGroup.id).select().single()
      : await supabase.from("induction_groups").insert(payload).select().single();
    setGrpSubmitting(false);
    if (error || !saved) { toast.error("No se pudo guardar el grupo", { description: error?.message }); return; }
    toast.success(editingGroup ? "Grupo actualizado" : "Grupo creado");
    setGroupFormOpen(false); fetchQuestions();
  };
  const handleGroupDelete = async () => {
    if (!deleteGroup) return;
    const { error } = await supabase.from("induction_groups").delete().eq("id", deleteGroup.id);
    if (error) { toast.error("No se pudo eliminar el grupo", { description: error.message }); }
    else { toast.success("Grupo eliminado"); fetchQuestions(); }
    setDeleteGroup(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <Select value={filterTypeId || NONE} onValueChange={(v) => setFilterTypeId(v === NONE ? "" : v)}>
          <SelectTrigger className="w-full sm:w-64"><SelectValue placeholder="Tipo de inducción" /></SelectTrigger>
          <SelectContent><SelectItem value={NONE}>Selecciona un tipo</SelectItem>
            {types.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
          </SelectContent>
        </Select>
        {canCreate && filterTypeId && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={openCreateGroup}><FolderOpen className="h-4 w-4" />Grupos</Button>
            <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4" />Nueva pregunta</Button>
          </div>
        )}
      </div>

      {/* Sección de grupos */}
      {filterTypeId && groups.length > 0 && (
        <div className="rounded-lg border border-border p-3">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Grupos y sus descripciones</p>
          <div className="space-y-2">
            {groups.map((g) => (
              <div key={g.id} className="flex items-start justify-between gap-2 rounded-md bg-muted/30 p-2">
                <div className="flex-1">
                  <Badge variant="secondary">{g.group_name}</Badge>
                  {g.description && <p className="mt-1 text-sm text-muted-foreground">{g.description}</p>}
                </div>
                {canManage && (
                  <div className="flex gap-1">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditGroup(g)}><Pencil className="h-3 w-3" /></Button>
                    {canDelete && <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteGroup(g)}><Trash2 className="h-3 w-3" /></Button>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : !filterTypeId ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Selecciona un tipo de inducción para ver sus preguntas.</p>
      ) : questions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay preguntas registradas para este tipo.</p>
      ) : (
        <Table>
          <TableHeader><TableRow>
            <TableHead>Grupo</TableHead><TableHead>Pregunta</TableHead><TableHead>Orden</TableHead><TableHead>Estado</TableHead>
            {(canManage || canDelete) && <TableHead className="w-20" />}
          </TableRow></TableHeader>
          <TableBody>
            {questions.map((q) => (
              <TableRow key={q.id}>
                <TableCell><Badge variant="secondary">{q.group_name}</Badge></TableCell>
                <TableCell className="text-sm">{q.question_text}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{q.sort_order}</TableCell>
                <TableCell><Badge variant={q.status === "activo" ? "success" : "secondary"}>{q.status === "activo" ? "Activo" : "Inactivo"}</Badge></TableCell>
                {(canManage || canDelete) && (
                  <TableCell><div className="flex gap-1">
                    {canManage && <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(q)}><Pencil className="h-3.5 w-3.5" /></Button>}
                    {canDelete && <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => setDeleteTarget(q)}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div></TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {/* Dialog de pregunta */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Editar pregunta" : "Nueva pregunta de inducción"}</DialogTitle>
          <DialogDescription>Las preguntas se agrupan por nombre de grupo para mostrarlas en secciones.</DialogDescription></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2"><Label>Tipo de inducción</Label>
              <Select value={inductionTypeId || NONE} onValueChange={(v) => setInductionTypeId(v === NONE ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Selecciona un tipo" /></SelectTrigger>
                <SelectContent>{types.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label htmlFor="iq-group">Grupo / sección</Label>
              {groups.length > 0 ? (
                <Select value={groupName} onValueChange={setGroupName}>
                  <SelectTrigger id="iq-group"><SelectValue placeholder="Selecciona un grupo" /></SelectTrigger>
                  <SelectContent>
                    {groups.map((g) => (
                      <SelectItem key={g.id} value={g.group_name}>{g.group_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input id="iq-group" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="Crea grupos primero con el botón Grupos" />
              )}
              {groups.length > 0 && groups.find((g) => g.group_name === groupName)?.description && (
                <p className="text-xs text-muted-foreground">{groups.find((g) => g.group_name === groupName)?.description}</p>
              )}
            </div>
            <div className="space-y-2"><Label htmlFor="iq-question">Pregunta</Label><Textarea id="iq-question" rows={3} required value={questionText} onChange={(e) => setQuestionText(e.target.value)} /></div>
            <div className="flex gap-3">
              <div className="space-y-2"><Label htmlFor="iq-order">Orden</Label><Input id="iq-order" type="number" value={sortOrder} onChange={(e) => setSortOrder(Number(e.target.value))} /></div>
              <div className="space-y-2"><Label>Estado</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as "activo" | "inactivo")}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="activo">Activo</SelectItem><SelectItem value="inactivo">Inactivo</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={submitting || !inductionTypeId}>{submitting && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog de grupo */}
      <Dialog open={groupFormOpen} onOpenChange={setGroupFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{editingGroup ? "Editar grupo" : "Nuevo grupo"}</DialogTitle>
          <DialogDescription>Configura el nombre del grupo y su descripción aclaratoria.</DialogDescription></DialogHeader>
          <form onSubmit={handleGroupSubmit} className="space-y-4">
            <div className="space-y-2"><Label htmlFor="grp-name">Nombre del grupo</Label>
              <Input id="grp-name" required value={grpName} onChange={(e) => setGrpName(e.target.value)} placeholder="Ej. Seguridad, Higiene, General" />
            </div>
            <div className="space-y-2"><Label htmlFor="grp-desc">Descripción / aclaración</Label>
              <Textarea id="grp-desc" rows={3} value={grpDesc} onChange={(e) => setGrpDesc(e.target.value)} placeholder="Descripción que aparecerá debajo del nombre del grupo en el checklist" />
            </div>
            <div className="space-y-2"><Label htmlFor="grp-sort">Orden</Label>
              <Input id="grp-sort" type="number" value={grpSort} onChange={(e) => setGrpSort(Number(e.target.value))} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setGroupFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={grpSubmitting}>{grpSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* AlertDialogs */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>¿Eliminar pregunta?</AlertDialogTitle>
          <AlertDialogDescription>Se eliminará "{deleteTarget?.question_text}".</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteGroup} onOpenChange={(open) => !open && setDeleteGroup(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>¿Eliminar grupo?</AlertDialogTitle>
          <AlertDialogDescription>Se eliminará el grupo "{deleteGroup?.group_name}" y su descripción. Las preguntas del grupo no se eliminan.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={handleGroupDelete}>Eliminar</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
