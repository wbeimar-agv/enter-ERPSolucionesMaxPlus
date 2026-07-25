import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import { ActivityScheduleMatrix, type ScheduleMatrixValue } from "@/components/schedule/activity-schedule-matrix";
import { Loader2, FileText } from "lucide-react";
import type {
  Activity,
  Area,
  Client,
  JobPosition,
  PersonnelRequestType,
  ScheduleEntry,
} from "@/lib/types";

interface PersonnelRequestFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  requestTypes: PersonnelRequestType[];
  areas: Area[];
  jobPositions: JobPosition[];
  clients: Client[];
  onSaved: () => void;
}

export function PersonnelRequestFormDialog({
  open,
  onOpenChange,
  requestTypes,
  areas,
  jobPositions,
  clients,
  onSaved,
}: PersonnelRequestFormDialogProps) {
  const { profile } = useAuth();
  const [requestTypeId, setRequestTypeId] = useState("");
  const [requestingAreaId, setRequestingAreaId] = useState("");
  const [requestingJobPositionId, setRequestingJobPositionId] = useState("");
  const [requestedJobPositionId, setRequestedJobPositionId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [clientId, setClientId] = useState("");
  const [requestDate, setRequestDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [justification, setJustification] = useState("");

  const [activities, setActivities] = useState<Activity[]>([]);
  const [matrix, setMatrix] = useState<Record<string, ScheduleMatrixValue>>({});
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const requestingPositions = useMemo(
    () => jobPositions.filter((p) => p.can_request_personnel && p.status === "activo"),
    [jobPositions]
  );

  useEffect(() => {
    if (open) {
      setRequestTypeId("");
      setRequestingAreaId("");
      setRequestingJobPositionId("");
      setRequestedJobPositionId("");
      setQuantity("1");
      setClientId("");
      setRequestDate(new Date().toISOString().slice(0, 10));
      setJustification("");
      setActivities([]);
      setMatrix({});
    }
  }, [open]);

  // Autocarga de funciones (activities) y horarios (schedule_entries) del cargo solicitado.
  useEffect(() => {
    if (!open || !requestedJobPositionId) {
      setActivities([]);
      setMatrix({});
      return;
    }
    let cancelled = false;
    const load = async () => {
      setLoadingProfile(true);
      const [activitiesRes, entriesRes] = await Promise.all([
        supabase
          .from("activities")
          .select("*")
          .eq("job_position_id", requestedJobPositionId)
          .eq("status", "activo")
          .order("name"),
        supabase.from("schedule_entries").select("*").eq("job_position_id", requestedJobPositionId),
      ]);
      if (cancelled) return;
      setActivities(activitiesRes.data ?? []);
      const nextMatrix: Record<string, ScheduleMatrixValue> = {};
      for (const entry of (entriesRes.data ?? []) as ScheduleEntry[]) {
        nextMatrix[entry.activity_id] = {
          days_of_week: entry.days_of_week ?? [],
          start_time: entry.start_time ?? "",
          end_time: entry.end_time ?? "",
        };
      }
      setMatrix(nextMatrix);
      setLoadingProfile(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open, requestedJobPositionId]);

  const updateMatrix = (activityId: string, patch: Partial<ScheduleMatrixValue>) => {
    setMatrix((prev) => ({
      ...prev,
      [activityId]: {
        days_of_week: prev[activityId]?.days_of_week ?? [],
        start_time: prev[activityId]?.start_time ?? "",
        end_time: prev[activityId]?.end_time ?? "",
        ...patch,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestTypeId || !requestingAreaId || !requestingJobPositionId || !requestedJobPositionId || !clientId || !requestDate) {
      toast.error("Completa todos los campos obligatorios");
      return;
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      toast.error("La cantidad de personas debe ser un número entero mayor o igual a 1");
      return;
    }
    setSubmitting(true);

    const { data: request, error } = await supabase
      .from("personnel_requests")
      .insert({
        request_type_id: requestTypeId,
        requesting_area_id: requestingAreaId,
        requesting_job_position_id: requestingJobPositionId,
        requested_job_position_id: requestedJobPositionId,
        quantity: qty,
        client_id: clientId,
        request_date: requestDate,
        justification: justification || null,
        status: "pendiente",
        created_by: profile?.id,
      })
      .select()
      .single();

    if (error || !request) {
      setSubmitting(false);
      toast.error("No se pudo radicar la solicitud", { description: error?.message });
      return;
    }

    const scheduleRows = activities
      .filter((a) => {
        const row = matrix[a.id];
        return row && (row.days_of_week.length > 0 || row.start_time || row.end_time);
      })
      .map((a) => ({
        personnel_request_id: request.id,
        activity_id: a.id,
        days_of_week: matrix[a.id].days_of_week,
        start_time: matrix[a.id].start_time || null,
        end_time: matrix[a.id].end_time || null,
      }));

    if (scheduleRows.length > 0) {
      const { error: scheduleError } = await supabase.from("personnel_request_schedules").insert(scheduleRows);
      if (scheduleError) {
        setSubmitting(false);
        toast.error("La solicitud se creó pero no se guardaron los horarios", { description: scheduleError.message });
        return;
      }
    }

    setSubmitting(false);
    toast.success("Solicitud de personal radicada, queda pendiente de validación");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva solicitud de personal</DialogTitle>
          <DialogDescription>
            Diligencia la solicitud. Las funciones y horarios del cargo solicitado se autocargan como referencia
            editable.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Tipo de solicitud</Label>
              <Select value={requestTypeId} onValueChange={setRequestTypeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {requestTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Área que solicita</Label>
              <Select value={requestingAreaId} onValueChange={setRequestingAreaId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un área" />
                </SelectTrigger>
                <SelectContent>
                  {areas.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Cargo que solicita</Label>
              <Select value={requestingJobPositionId} onValueChange={setRequestingJobPositionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Cargo habilitado para solicitar" />
                </SelectTrigger>
                <SelectContent>
                  {requestingPositions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {requestingPositions.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  No hay cargos habilitados. Activa "Puede solicitar personal" en el cargo desde Tablas maestras.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Cargo / perfil solicitado</Label>
              <Select value={requestedJobPositionId} onValueChange={setRequestedJobPositionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Perfil que se requiere contratar" />
                </SelectTrigger>
                <SelectContent>
                  {jobPositions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="personnel-quantity">Cantidad de personas</Label>
              <Input
                id="personnel-quantity"
                type="number"
                min={1}
                step={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Cliente donde será asignado</Label>
              <Select value={clientId} onValueChange={setClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="personnel-request-date">Fecha de la solicitud</Label>
              <Input
                id="personnel-request-date"
                type="date"
                required
                value={requestDate}
                onChange={(e) => setRequestDate(e.target.value)}
              />
            </div>
          </div>

          {requestedJobPositionId && (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-foreground">Funciones del cargo</h4>
                <Badge variant="secondary">Solo lectura</Badge>
              </div>
              {loadingProfile ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                </div>
              ) : activities.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  Este cargo no tiene actividades registradas.
                </p>
              ) : (
                <ul className="space-y-2">
                  {activities.map((a) => (
                    <li key={a.id} className="rounded-md bg-muted/40 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-foreground">{a.name}</span>
                        {a.instructions_pdf_url && (
                          <a
                            href={a.instructions_pdf_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            <FileText className="h-3 w-3" />
                            Ver PDF
                          </a>
                        )}
                      </div>
                      {a.description && (
                        <p className="mt-1 text-xs text-muted-foreground">{a.description}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {requestedJobPositionId && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Horarios requeridos</Label>
                <span className="text-xs text-muted-foreground">Editable para esta solicitud</span>
              </div>
              {loadingProfile ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                </div>
              ) : (
                <ActivityScheduleMatrix activities={activities} value={matrix} onChange={updateMatrix} />
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="personnel-justification">Justificación (opcional)</Label>
            <Textarea
              id="personnel-justification"
              rows={3}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Radicar solicitud
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
