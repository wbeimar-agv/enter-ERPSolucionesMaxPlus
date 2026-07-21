import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { Loader2, PenLine } from "lucide-react";
import type { UniformDelivery } from "@/lib/types";

interface SignDeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  delivery: UniformDelivery | null;
  defaultName: string;
  onSigned: () => void;
}

export function SignDeliveryDialog({
  open,
  onOpenChange,
  delivery,
  defaultName,
  onSigned,
}: SignDeliveryDialogProps) {
  const [signedByName, setSignedByName] = useState(defaultName);
  const [signature, setSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery || !signature) {
      toast.error("Debes dibujar tu firma antes de continuar");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("uniform_deliveries")
      .update({
        status: "entregada",
        delivered_date: new Date().toISOString().slice(0, 10),
        signature_data: signature,
        signed_by_name: signedByName,
        signed_at: new Date().toISOString(),
      })
      .eq("id", delivery.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }
    toast.success("Recibido de dotación firmado");
    onOpenChange(false);
    onSigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="h-4 w-4 text-module" />
            Firmar recibido de dotación
          </DialogTitle>
          <DialogDescription>
            {delivery ? `Periodo: ${delivery.period_label}. ${delivery.items_description ?? ""}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="signed-by-name">Nombre de quien firma</Label>
            <Input
              id="signed-by-name"
              required
              value={signedByName}
              onChange={(e) => setSignedByName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Firma</Label>
            <SignaturePad onChange={setSignature} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar recibido
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
