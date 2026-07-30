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
  CAN_MANAGE_LOGBOOK_TYPES,
  type JobPosition,
  type LogbookType,
} from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const NONE = "none";

export function LogbookTypesPanel() {
  const { profile } = useAuth();
  const [types, setTypes] = useState<LogbookType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LogbookType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LogbookType | null>(null);

  const [name, setName] = useState("");
  const [responsibleJobPositionId, setResponsibleJobPositionId] = useState("");
  const [requiresValidation, setRequiresValidation] = useState(false);
  const [supervisorJobPositionId, setSupervisorJobPositionId] = useState("");
  const [registrantJobPositionId, setRegistrantJobPositionId] = useState("");
  const [frequencyDays, setFrequencyDays] = useState("7");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const canManage = profile ? CAN_MANAGE_LOGBOOK_TYPES.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((j) => [j.id, j.name])), [jobPositions]);

  const fetchAll = async () => {
    setLoading(true);
    const [typesRes, jobsRes] = await Promise.all([
      supabase.from("logbook_types").select("*").order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
    ]);
    if (typesRes.error) {
      toast.error("No se pudieron cargar los tipos de bitácora", { description: typesRes.error.message });
    } else {
      setTypes(typesRes.data ?? []);
    }
    setJobPositions(jobsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setResponsibleJobPositionId("");
    setRequiresValidation(false);
    setSupervisorJobPositionId("");
    setRegistrantJobPositionId("");
    setFrequencyDays("7");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (type: LogbookType) => {
    setEditing(type);
    setName(type.name);
    setResponsibleJobPositionId(type.responsible_job_position_id ?? "");
    setRequiresValidation(type.requires_supervisor_validation);
    setSupervisorJobPositionId(type.supervisor_job_position_id ?? "");
    setRegistrantJobPositionId(type.registrant_job_position_id ?? "");
    setFrequencyDays(String(type.report_frequency_days));
    setStatus(type.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!responsibleJobPositionId) {
      toast.error("Selecciona el cargo responsable de resolver");
      return;
    }
    if (requiresValidation && !supervisorJobPositionId) {
      toast.error("Selecciona el cargo supervisor que validará");
      return;
    }
    const freq = Number(frequencyDays);
    if (!Number.isFinite(freq) || freq < 1) {
      toast.error("La frecuencia del informe debe ser de al menos 1 día");
      return;
    }
    setSubmitting(true);
    const payload = {
      name,
      responsible_job_position_id: responsibleJobPositionId,
      requires_supervisor_validation: requiresValidation,
      supervisor_job_position_id: requiresValidation ? supervisorJobPositionId || null : null,
      registrant_job_position_id: registrantJobPositionId || null,
      report_frequency_days: freq,
      status,
    };
    const { error } = editing
      ? await supabase.from("logbook_types").update(payload).eq("id", editing.id)
      : await supabase.from("logbook_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de bitácora", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de bitácora actualizado" : "Tipo de bitácora creado");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("logbook_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de bitácora eliminado");
      fetchAll();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define cada tipo de novedad de bitácora: el cargo responsable de resolverla, si requiere
          validación de un supervisor y cada cuántos días se reenvía el informe de pendientes al cliente.
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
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
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de bitácora registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Cargo responsable</TableHead>
              <TableHead>Validación</TableHead>
              <TableHead>Cargo que registra</TableHead>
              <TableHead>Informe cada</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((type) => (
              <TableRow key={type.id}>
                <TableCell className="font-medium">{type.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {jobPositionsMap.get(type.responsible_job_position_id) ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {type.requires_supervisor_validation
                    ? `Sí — ${type.supervisor_job_position_id ? jobPositionsMap.get(type.supervisor_job_position_id) ?? "—" : "—"}`
                    : "No requiere"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {type.registrant_job_position_id
                    ? jobPositionsMap.get(type.registrant_job_position_id) ?? "—"
                    : "Cualquier admin."}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{type.report_frequency_days} días</TableCell>
                <TableCell>
                  <Badge variant={type.status === "activo" ? "success" : "secondary"}>
                    {type.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(type)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(type)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de bitácora" : "Nuevo tipo de bitácora"}</DialogTitle>
            <DialogDescription>
              Configura el cargo responsable, la validación del supervisor y la periodicidad del informe.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="logbook-type-name">Nombre del tipo</Label>
              <Input
                id="logbook-type-name"
                required
                placeholder="ej. Novedad locativa, Solicitud de dotación adicional"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Cargo responsable de resolver</Label>
              <Select value={responsibleJobPositionId} onValueChange={setResponsibleJobPositionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cargo" />
                </SelectTrigger>
                <SelectContent>
                  {jobPositions.map((jp) => (
                    <SelectItem key={jp.id} value={jp.id}>
                      {jp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Cualquier empleado con este cargo podrá ver y resolver las bitácoras de este tipo.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Cargo que puede registrar</Label>
              <Select
                value={registrantJobPositionId || NONE}
                onValueChange={(v) => setRegistrantJobPositionId(v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Cualquier personal administrativo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Cualquier personal administrativo</SelectItem>
                  {jobPositions.map((jp) => (
                    <SelectItem key={jp.id} value={jp.id}>
                      {jp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Si se define, sólo los empleados con este cargo podrán registrar bitácoras de este tipo.
                Si se deja en "Cualquier personal administrativo", cualquier usuario con permiso de
                clientes puede registrarlas (comportamiento por defecto).
              </p>
            </div>
            <div className="space-y-3 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={requiresValidation}
                  onCheckedChange={(checked) => {
                    setRequiresValidation(!!checked);
                    if (!checked) setSupervisorJobPositionId("");
                  }}
                />
                Requiere validación de un supervisor
              </label>
              {requiresValidation && (
                <div className="space-y-2">
                  <Label>Cargo supervisor que valida</Label>
                  <Select value={supervisorJobPositionId} onValueChange={setSupervisorJobPositionId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un cargo supervisor" />
                    </SelectTrigger>
                    <SelectContent>
                      {jobPositions.map((jp) => (
                        <SelectItem key={jp.id} value={jp.id}>
                          {jp.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    El empleado con este cargo podrá dar el visto bueno o solicitar ajustes.
                  </p>
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="logbook-type-frequency">Periodicidad del informe (días)</Label>
              <Input
                id="logbook-type-frequency"
                type="number"
                min={1}
                required
                value={frequencyDays}
                onChange={(e) => setFrequencyDays(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Cada cuántos días se reenvía al cliente el informe de pendientes de este tipo.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="logbook-type-status">Activo</Label>
              <input
                id="logbook-type-status"
                type="checkbox"
                checked={status === "activo"}
                onChange={(e) => setStatus(e.target.checked ? "activo" : "inactivo")}
                className="h-4 w-4 accent-primary"
              />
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
            <AlertDialogTitle>¿Eliminar tipo de bitácora?</AlertDialogTitle>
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
