import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SignaturePad } from "@/components/shared/signature-pad";
import { Loader2, PenLine, CheckCircle2 } from "lucide-react";

interface SignContractDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  table: "client_contracts" | "employee_contracts";
  contractId: string | null;
  counterpartLabel: string; // "Cliente" or "Empleado"
  defaultCounterpartName?: string;
  defaultRepName?: string;
  onSigned: () => void;
}

export function SignContractDialog({
  open,
  onOpenChange,
  table,
  contractId,
  counterpartLabel,
  defaultCounterpartName,
  defaultRepName,
  onSigned,
}: SignContractDialogProps) {
  const { companyProfile } = useCompanyProfile();
  const [repSignature, setRepSignature] = useState<string | null>(null);
  const [repName, setRepName] = useState(defaultRepName ?? companyProfile?.legal_rep_name ?? "");
  const [counterpartSignature, setCounterpartSignature] = useState<string | null>(null);
  const [counterpartName, setCounterpartName] = useState(defaultCounterpartName ?? "");
  const [submitting, setSubmitting] = useState(false);

  const useRegisteredSignature = () => {
    if (companyProfile?.legal_rep_signature_url) {
      setRepSignature(companyProfile.legal_rep_signature_url);
      setRepName(companyProfile.legal_rep_name ?? repName);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contractId) return;
    if (!repSignature && !counterpartSignature) {
      toast.error("Registra al menos una firma antes de guardar");
      return;
    }
    setSubmitting(true);
    const payload: Record<string, unknown> = {};
    if (repSignature) {
      payload.company_rep_signature_data = repSignature;
      payload.company_rep_signed_by_name = repName;
      payload.company_rep_signed_at = new Date().toISOString();
    }
    if (counterpartSignature) {
      payload.counterpart_signature_data = counterpartSignature;
      payload.counterpart_signed_by_name = counterpartName;
      payload.counterpart_signed_at = new Date().toISOString();
    }

    const { error } = await supabase.from(table).update(payload).eq("id", contractId);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }
    toast.success("Firma registrada correctamente");
    onOpenChange(false);
    onSigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="h-4 w-4" />
            Firmar contrato
          </DialogTitle>
          <DialogDescription>
            Registra la firma del representante legal de la empresa y/o la firma de {counterpartLabel.toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Representante legal de la empresa</Label>
            <Input
              placeholder="Nombre de quien firma"
              value={repName}
              onChange={(e) => setRepName(e.target.value)}
            />
            {companyProfile?.legal_rep_signature_url && (
              <Button type="button" size="sm" variant="outline" onClick={useRegisteredSignature}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Usar firma registrada en "Mi empresa"
              </Button>
            )}
            {repSignature && repSignature === companyProfile?.legal_rep_signature_url ? (
              <img src={repSignature} alt="Firma representante legal" className="h-24 rounded-md border border-border bg-white object-contain p-2" />
            ) : (
              <SignaturePad onChange={setRepSignature} height={120} />
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Firma de {counterpartLabel.toLowerCase()}</Label>
            <Input
              placeholder="Nombre de quien firma"
              value={counterpartName}
              onChange={(e) => setCounterpartName(e.target.value)}
            />
            <SignaturePad onChange={setCounterpartSignature} height={120} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar firmas
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
