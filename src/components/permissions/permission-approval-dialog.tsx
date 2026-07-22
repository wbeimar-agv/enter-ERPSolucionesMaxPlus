import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { SignaturePad } from "@/components/shared/signature-pad";
import { Loader2, Check, X } from "lucide-react";
import type { JobPosition, PermissionRequest, PermissionType } from "@/lib/types";

interface PermissionApprovalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: PermissionRequest | null;
  permissionType: PermissionType | null;
  employeeName: string;
  jobPositions: JobPosition[];
  onReviewed: () => void;
}

export function PermissionApprovalDialog({
  open,
  onOpenChange,
  request,
  permissionType,
  employeeName,
  jobPositions,
  onReviewed,
}: PermissionApprovalDialogProps) {
  const { profile } = useAuth();
  const [mode, setMode] = useState<"approve" | "reject">("approve");
  const [signedByName, setSignedByName] = useState(profile?.full_name ?? "");
  const [approverJobPositionId, setApproverJobPositionId] = useState(
    permissionType?.approving_job_position_id ?? ""
  );
  const [signature, setSignature] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode("approve");
      setSignedByName(profile?.full_name ?? "");
      setApproverJobPositionId(permissionType?.approving_job_position_id ?? "");
      setSignature(null);
      setRejectionReason("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, request?.id]);

  if (!request || !permissionType) return null;

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature) {
      toast.error("Debes dibujar tu firma antes de aprobar");
      return;
    }
    if (!signedByName.trim()) {
      toast.error("Ingresa el nombre de quien aprueba");
      return;
    }
    setSubmitting(true);

    let payrollEventId: string | null = null;
    if (permissionType.causes_payroll_deduction) {
      const { data: payrollEvent, error: payrollError } = await supabase
        .from("payroll_events")
        .insert({
          employee_id: request.employee_id,
          type: "permiso_remunerado",
          start_date: request.start_date,
          end_date: request.end_date,
          hours: request.hours_requested ?? permissionType.deduction_hours ?? null,
          description: `Permiso: ${permissionType.name}${request.reason ? ` — ${request.reason}` : ""}`,
          status: "aprobada",
          reviewed_by: profile?.id,
          reviewed_at: new Date().toISOString(),
          created_by: profile?.id,
        })
        .select()
        .single();
      if (payrollError || !payrollEvent) {
        setSubmitting(false);
        toast.error("No se pudo generar la novedad de nómina asociada", { description: payrollError?.message });
        return;
      }
      payrollEventId = payrollEvent.id;
    }

    const { error } = await supabase
      .from("permission_requests")
      .update({
        status: "aprobado",
        approver_signature_data: signature,
        approver_signed_by_name: signedByName,
        approver_job_position_id: approverJobPositionId || null,
        approved_by: profile?.id,
        approved_at: new Date().toISOString(),
        payroll_event_id: payrollEventId,
      })
      .eq("id", request.id);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo aprobar la solicitud", { description: error.message });
      return;
    }
    toast.success("Solicitud de permiso aprobada");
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
      .from("permission_requests")
      .update({
        status: "rechazado",
        rejection_reason: rejectionReason,
        approved_by: profile?.id,
        approved_at: new Date().toISOString(),
      })
      .eq("id", request.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo rechazar la solicitud", { description: error.message });
      return;
    }
    toast.success("Solicitud de permiso rechazada");
    onOpenChange(false);
    onReviewed();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Revisar solicitud de permiso</DialogTitle>
          <DialogDescription>
            {employeeName} · {permissionType.name} · {request.start_date}
            {request.end_date ? ` → ${request.end_date}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2">
          <Button
            type="button"
            variant={mode === "approve" ? "default" : "outline"}
            size="sm"
            onClick={() => setMode("approve")}
          >
            <Check className="h-3.5 w-3.5" />
            Aprobar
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
            <div className="space-y-2">
              <Label htmlFor="approver-name">Nombre de quien aprueba</Label>
              <Input
                id="approver-name"
                required
                value={signedByName}
                onChange={(e) => setSignedByName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Cargo de quien aprueba</Label>
              <Select value={approverJobPositionId} onValueChange={setApproverJobPositionId}>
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
            </div>
            <div className="space-y-2">
              <Label>Firma de aprobación</Label>
              <SignaturePad onChange={setSignature} height={120} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Firmar y aprobar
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
      </DialogContent>
    </Dialog>
  );
}
