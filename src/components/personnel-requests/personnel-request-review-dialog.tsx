import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WeeklyScheduleView } from "@/components/schedule/weekly-schedule-view";
import type { ScheduleMatrixValue } from "@/components/schedule/activity-schedule-matrix";
import { Loader2, Check, X, FileText } from "lucide-react";
import type { Activity, PersonnelRequest, PersonnelRequestSchedule } from "@/lib/types";

interface PersonnelRequestReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: PersonnelRequest | null;
  requestTypeName: string;
  requestingAreaName: string;
  requestingJobPositionName: string;
  requestedJobPositionName: string;
  clientName: string;
  onReviewed: () => void;
}

export function PersonnelRequestReviewDialog({
  open,
  onOpenChange,
  request,
  requestTypeName,
  requestingAreaName,
  requestingJobPositionName,
  requestedJobPositionName,
  clientName,
  onReviewed,
}: PersonnelRequestReviewDialogProps) {
  const { profile } = useAuth();
  const [mode, setMode] = useState<"approve" | "reject">("approve");
  const [rrhhNotes, setRrhhNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [activities, setActivities] = useState<Activity[]>([]);
  const [matrix, setMatrix] = useState<Record<string, ScheduleMatrixValue>>({});
  const [loading, setLoading] = useState(false);

  const isRrhhStage = request?.status === "pendiente";
  const isDireccionStage = request?.status === "validado_rrhh";
  const approveLabel = isRrhhStage ? "Validar" : "Aprobar";

  useEffect(() => {
    if (!open || !request) return;
    setMode("approve");
    setRrhhNotes(request.rrhh_notes ?? "");
    setRejectionReason("");
    setActivities([]);
    setMatrix([]);

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const [activitiesRes, schedulesRes] = await Promise.all([
        supabase
          .from("activities")
          .select("*")
          .eq("job_position_id", request.requested_job_position_id)
          .eq("status", "activo")
          .order("name"),
        supabase.from("personnel_request_schedules").select("*").eq("personnel_request_id", request.id),
      ]);
      if (cancelled) return;
      setActivities(activitiesRes.data ?? []);
      const nextMatrix: Record<string, ScheduleMatrixValue> = {};
      for (const line of (schedulesRes.data ?? []) as PersonnelRequestSchedule[]) {
        nextMatrix[line.activity_id] = {
          days_of_week: line.days_of_week ?? [],
          start_time: line.start_time ?? "",
          end_time: line.end_time ?? "",
        };
      }
      setMatrix(nextMatrix);
      setLoading(false);
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [open, request]);

  if (!request) return null;

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const now = new Date().toISOString();
    const payload = isRrhhStage
      ? {
          status: "validado_rrhh",
          rrhh_validated_by: profile?.id,
          rrhh_validated_at: now,
          rrhh_notes: rrhhNotes || null,
        }
      : {
          status: "aprobado",
          approved_by: profile?.id,
          approved_at: now,
        };
    const { error } = await supabase.from("personnel_requests").update(payload).eq("id", request.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo actualizar la solicitud", { description: error.message });
      return;
    }
    toast.success(isRrhhStage ? "Solicitud validada por RRHH" : "Solicitud aprobada");
    onOpenChange(false);
    onReviewed();
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionReason.trim()) {
      toast.error("Ingresa el motivo del rechazo");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("personnel_requests")
      .update({
        status: "rechazado",
        rejection_reason: rejectionReason,
        rejected_by: profile?.id,
        rejected_stage: isRrhhStage ? "rrhh" : "direccion",
      })
      .eq("id", request.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo rechazar la solicitud", { description: error.message });
      return;
    }
    toast.success("Solicitud rechazada");
    onOpenChange(false);
    onReviewed();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Revisar solicitud de personal</DialogTitle>
          <DialogDescription>
            {requestTypeName} · {requestedJobPositionName} · {request.quantity} persona(s)
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 rounded-lg border border-border p-4 text-sm">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Detail label="Tipo de solicitud" value={requestTypeName} />
            <Detail label="Fecha de la solicitud" value={request.request_date} />
            <Detail label="Área que solicita" value={requestingAreaName} />
            <Detail label="Cargo que solicita" value={requestingJobPositionName} />
            <Detail label="Cargo / perfil solicitado" value={requestedJobPositionName} />
            <Detail label="Cantidad" value={String(request.quantity)} />
            <Detail label="Cliente" value={clientName} />
          </div>
          {request.justification && (
            <div className="space-y-1">
              <span className="text-xs font-medium uppercase text-muted-foreground">Justificación</span>
              <p className="text-sm text-foreground">{request.justification}</p>
            </div>
          )}
          {request.status === "rechazado" && request.rejection_reason && (
            <div className="space-y-1 rounded-md bg-destructive/10 p-2">
              <span className="text-xs font-medium uppercase text-destructive">
                Rechazado ({request.rejected_stage === "rrhh" ? "RRHH" : "Dirección"})
              </span>
              <p className="text-sm text-foreground">{request.rejection_reason}</p>
            </div>
          )}
          {request.status === "validado_rrhh" && request.rrhh_notes && (
            <div className="space-y-1 rounded-md bg-muted/50 p-2">
              <span className="text-xs font-medium uppercase text-muted-foreground">Notas RRHH</span>
              <p className="text-sm text-foreground">{request.rrhh_notes}</p>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-foreground">Funciones y horarios del cargo</h4>
            <Badge variant="secondary">Solo lectura</Badge>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
            </div>
          ) : activities.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              El cargo no tiene funciones ni horarios registrados.
            </p>
          ) : (
            <div className="space-y-3">
              <ul className="space-y-1.5">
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
                    {a.description && <p className="mt-1 text-xs text-muted-foreground">{a.description}</p>}
                  </li>
                ))}
              </ul>
              <WeeklyScheduleView activities={activities} value={matrix} />
            </div>
          )}
        </div>

        {(isRrhhStage || isDireccionStage) && (
          <>
            <div className="flex gap-2">
              <Button
                type="button"
                variant={mode === "approve" ? "default" : "outline"}
                size="sm"
                onClick={() => setMode("approve")}
              >
                <Check className="h-3.5 w-3.5" />
                {approveLabel}
              </Button>
              <Button
                type="button"
                variant={mode === "reject" ? "destructive" : "outline"}
                size="sm"
                onClick={() => setMode("reject")}
              >
                <X className="h-3.5 w-3.5" />
                Rechazar
              </Button>
            </div>

            {mode === "approve" ? (
              <form onSubmit={handleApprove} className="space-y-4">
                {isRrhhStage && (
                  <div className="space-y-2">
                    <Label htmlFor="rrhh-notes">Notas de RRHH (opcional)</Label>
                    <Textarea
                      id="rrhh-notes"
                      rows={3}
                      value={rrhhNotes}
                      onChange={(e) => setRrhhNotes(e.target.value)}
                      placeholder="Observaciones de la validación de RRHH..."
                    />
                  </div>
                )}
                {isDireccionStage && (
                  <p className="text-sm text-muted-foreground">
                    Al aprobar, la solicitud queda registrada como aprobada por dirección general.
                  </p>
                )}
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    {approveLabel} solicitud
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <form onSubmit={handleReject} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="rejection-reason">Motivo del rechazo</Label>
                  <Textarea
                    id="rejection-reason"
                    rows={3}
                    required
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                </div>
                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" variant="destructive" disabled={submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Rechazar solicitud
                  </Button>
                </DialogFooter>
              </form>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-0.5">
      <span className="text-xs font-medium uppercase text-muted-foreground">{label}</span>
      <p className="text-sm text-foreground">{value || "—"}</p>
    </div>
  );
}
