import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SignaturePad } from "@/components/shared/signature-pad";
import { Loader2, RefreshCw, XCircle, CheckCircle2 } from "lucide-react";
import type { Employee, EmployeeContract } from "@/lib/types";

interface ContractRenewalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract: EmployeeContract;
  employee: Employee | null;
  onSaved: () => void;
}

type Step = "choose" | "renew" | "terminate";

export function ContractRenewalDialog({ open, onOpenChange, contract, employee, onSaved }: ContractRenewalDialogProps) {
  const { profile } = useAuth();
  const [step, setStep] = useState<Step>("choose");
  const [newEndDate, setNewEndDate] = useState(contract.end_date ?? "");
  const [terminationReason, setTerminationReason] = useState("");
  const [employeeAckSignature, setEmployeeAckSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const resetAndClose = () => {
    setStep("choose");
    setNewEndDate(contract.end_date ?? "");
    setTerminationReason("");
    setEmployeeAckSignature(null);
    onOpenChange(false);
  };

  const handleRenew = async () => {
    if (!newEndDate) {
      toast.error("Ingresa la nueva fecha de vencimiento");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("employee_contracts")
      .update({
        end_date: newEndDate,
        status: "vigente",
        renewal_decision: "renovado",
        renewal_decided_at: new Date().toISOString(),
        renewal_decided_by: profile?.id ?? null,
      })
      .eq("id", contract.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la renovación", { description: error.message });
      return;
    }
    toast.success("Contrato renovado");
    onSaved();
    resetAndClose();
  };

  const handleTerminate = async () => {
    if (!terminationReason.trim()) {
      toast.error("Ingresa el motivo de terminación");
      return;
    }
    if (!employeeAckSignature) {
      toast.error("Registra la firma del empleado para notificar la decisión");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("employee_contracts")
      .update({
        status: "terminado",
        renewal_decision: "terminado",
        renewal_decided_at: new Date().toISOString(),
        renewal_decided_by: profile?.id ?? null,
        termination_reason: terminationReason,
        termination_notified_at: new Date().toISOString(),
        employee_ack_signature_data: employeeAckSignature,
        employee_ack_signed_at: new Date().toISOString(),
      })
      .eq("id", contract.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la finalización", { description: error.message });
      return;
    }
    toast.success("Terminación registrada y notificada");
    onSaved();
    resetAndClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : resetAndClose())}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Decisión sobre el contrato</DialogTitle>
          <DialogDescription>
            {employee ? `Contrato de ${employee.full_name}. ` : ""}
            Registra si el contrato se renueva o se termina.
          </DialogDescription>
        </DialogHeader>

        {step === "choose" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Button variant="outline" className="h-auto flex-col gap-2 py-6" onClick={() => setStep("renew")}>
              <RefreshCw className="h-6 w-6 text-success" />
              <span>Renovar contrato</span>
            </Button>
            <Button
              variant="outline"
              className="h-auto flex-col gap-2 py-6 text-destructive hover:text-destructive"
              onClick={() => setStep("terminate")}
            >
              <XCircle className="h-6 w-6" />
              <span>Terminar contrato</span>
            </Button>
          </div>
        )}

        {step === "renew" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-end-date">Nueva fecha de vencimiento</Label>
              <Input
                id="new-end-date"
                type="date"
                value={newEndDate}
                onChange={(e) => setNewEndDate(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Se extenderá el mismo contrato con esta nueva fecha de vigencia.
              </p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep("choose")}>
                Volver
              </Button>
              <Button onClick={handleRenew} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                Confirmar renovación
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "terminate" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="termination-reason">Motivo de terminación</Label>
              <Textarea
                id="termination-reason"
                rows={4}
                placeholder="Describe el motivo por el cual se termina el contrato..."
                value={terminationReason}
                onChange={(e) => setTerminationReason(e.target.value)}
              />
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Firma de notificación del empleado</Label>
              <p className="text-xs text-muted-foreground">
                El empleado firma aquí para confirmar que fue notificado de la decisión de terminación.
              </p>
              <SignaturePad onChange={setEmployeeAckSignature} height={120} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStep("choose")}>
                Volver
              </Button>
              <Button variant="destructive" onClick={handleTerminate} disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Notificar y terminar contrato
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
