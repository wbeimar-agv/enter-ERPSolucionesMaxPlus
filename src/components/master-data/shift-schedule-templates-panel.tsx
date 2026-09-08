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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  CAN_DELETE_RECORDS,
  CAN_MANAGE_WAGE_RATES,
  DAYS_OF_WEEK,
  type JobPosition,
  type ModuleKey,
  type ShiftScheduleTemplate,
  type ShiftType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const NONE = "__none__";

interface ShiftScheduleTemplatesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ShiftScheduleTemplatesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "nomina",
}: ShiftScheduleTemplatesPanelProps = {}) {
  const { profile } = useAuth();
  const [templates, setTemplates] = useState<ShiftScheduleTemplate[]>([]);
  const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [entryMap, setEntryMap] = useState<Record<string, Record<string, string>>>({});
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ShiftScheduleTemplate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShiftScheduleTemplate | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [jobPositionId, setJobPositionId] = useState<string>("");
  const [matrix, setMatrix] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_WAGE_RATES,
    CAN_DELETE_RECORDS
  );

  const fetchData = async () => {
    setLoading(true);
    const [tplRes, typesRes, entriesRes, posRes] = await Promise.all([
      supabase.from("shift_schedule_templates").select("*").order("name"),
      supabase.from("shift_types").select("*").eq("status", "activo").order("name"),
      supabase.from("shift_schedule_template_entries").select("*"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
    ]);
    if (tplRes.error) {
      toast.error("No se pudieron cargar las plantillas", { description: tplRes.error.message });
    }
    setTemplates(tplRes.data ?? []);
    setShiftTypes(typesRes.data ?? []);
    setJobPositions(posRes.data ?? []);
    const map: Record<string, Record<string, string>> = {};
    for (const e of entriesRes.data ?? []) {
      if (!map[e.template_id]) map[e.template_id] = {};
      map[e.template_id][e.day_of_week] = e.shift_type_id ?? NONE;
    }
    setEntryMap(map);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setJobPositionId("");
    setMatrix({});
    setFormOpen(true);
  };

  const openEdit = (tpl: ShiftScheduleTemplate) => {
    setEditing(tpl);
    setName(tpl.name);
    setDescription(tpl.description ?? "");
    setJobPositionId(tpl.job_position_id ?? "");
    setMatrix(entryMap[tpl.id] ?? {});
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      name,
      description: description || null,
      job_position_id: jobPositionId || null,
    };
    const { data: saved, error } = editing
      ? await supabase.from("shift_schedule_templates").update(payload).eq("id", editing.id).select().single()
      : await supabase.from("shift_schedule_templates").insert(payload).select().single();
    if (error || !saved) {
      setSubmitting(false);
      toast.error("No se pudo guardar la plantilla", { description: error?.message });
      return;
    }
    await supabase.from("shift_schedule_template_entries").delete().eq("template_id", saved.id);
    const rows = DAYS_OF_WEEK.filter((d) => matrix[d.value] && matrix[d.value] !== NONE).map((d) => ({
      template_id: saved.id,
      day_of_week: d.value,
      shift_type_id: matrix[d.value],
    }));
    if (rows.length > 0) {
      await supabase.from("shift_schedule_template_entries").insert(rows);
    }
    setSubmitting(false);
    toast.success(editing ? "Plantilla actualizada" : "Plantilla creada");
    setFormOpen(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("shift_schedule_templates").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Plantilla eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const shiftName = (id?: string) => {
    if (!id || id === NONE) return "—";
    const st = shiftTypes.find((s) => s.id === id);
    return st?.name ?? "—";
  };

  const jobPositionName = (id?: string | null) => {
    if (!id) return "Todos los cargos";
    const pos = jobPositions.find((p) => p.id === id);
    return pos?.name ?? "—";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Plantillas semanales de turnos (una por día de la semana). Se pueden estampar sobre
          cualquier mes desde la matriz de Turnos.
        </p>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nueva plantilla
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : templates.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay plantillas registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plantilla</TableHead>
              <TableHead>Cargo</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Turnos</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {templates.map((tpl) => {
              const entries = entryMap[tpl.id] ?? {};
              return (
                <TableRow key={tpl.id}>
                  <TableCell className="font-medium">{tpl.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{jobPositionName(tpl.job_position_id)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{tpl.description ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {DAYS_OF_WEEK.map((d) => `${d.label}: ${shiftName(entries[d.value])}`).join(" · ")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={tpl.status === "activo" ? "success" : "secondary"}>
                      {tpl.status === "activo" ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  {(canManage || canDelete) && (
                    <TableCell>
                      <div className="flex gap-1">
                        {canManage && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(tpl)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => setDeleteTarget(tpl)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar plantilla" : "Nueva plantilla"}</DialogTitle>
            <DialogDescription>Asigna un tipo de turno a cada día de la semana.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sst-name">Nombre</Label>
              <Input id="sst-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sst-desc">Descripción</Label>
              <Textarea id="sst-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sst-cargo">Cargo (opcional)</Label>
              <Select value={jobPositionId || NONE} onValueChange={(v) => setJobPositionId(v === NONE ? "" : v)}>
                <SelectTrigger id="sst-cargo">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Todos los cargos</SelectItem>
                  {jobPositions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Al aplicar la plantilla desde Turnos, solo se cargarán los empleados con este cargo.
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">Días de la semana</Label>
              <div className="space-y-2 pt-1">
                {DAYS_OF_WEEK.map((d) => (
                  <div key={d.value} className="flex items-center justify-between gap-3">
                    <Label className="w-10 text-sm">{d.label}</Label>
                    <Select
                      value={matrix[d.value] ?? NONE}
                      onValueChange={(v) => setMatrix((prev) => ({ ...prev, [d.value]: v }))}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Sin turno</SelectItem>
                        {shiftTypes.map((st) => (
                          <SelectItem key={st.id} value={st.id}>
                            {st.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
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
            <AlertDialogTitle>¿Eliminar plantilla?</AlertDialogTitle>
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
