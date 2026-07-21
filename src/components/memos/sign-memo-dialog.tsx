import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { Loader2, PenLine } from "lucide-react";
import type { Memo } from "@/lib/types";

interface SignMemoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memo: Memo | null;
  defaultName: string;
  onSigned: () => void;
}

export function SignMemoDialog({ open, onOpenChange, memo, defaultName, onSigned }: SignMemoDialogProps) {
  const [signedByName, setSignedByName] = useState(defaultName);
  const [signature, setSignature] = useState<string | null>(null);
  const [descargos, setDescargos] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!memo) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signature) {
      toast.error("Debes dibujar tu firma antes de continuar");
      return;
    }
    if (memo.requires_descargos && !descargos.trim()) {
      toast.error("Este memorando requiere que diligencies tu hoja de descargos");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("memos")
      .update({
        signature_data: signature,
        signed_by_name: signedByName,
        signed_at: new Date().toISOString(),
        descargos_text: descargos || null,
        descargos_submitted_at: descargos ? new Date().toISOString() : null,
        status: descargos ? "con_descargos" : "firmado",
      })
      .eq("id", memo.id);

    if (error) {
      setSubmitting(false);
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const { error: emailError } = await supabase.functions.invoke("send-memo-email", {
      body: { memo_id: memo.id },
      headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
    });
    setSubmitting(false);

    if (emailError) {
      toast.warning("Firma registrada, pero no se pudo enviar el correo de notificación");
    } else {
      toast.success("Memorando firmado y enviado por correo");
    }
    onOpenChange(false);
    onSigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="h-4 w-4 text-module" />
            {memo.subject}
          </DialogTitle>
          <DialogDescription>
            Lee el contenido del memorando y firma el acuso de recibido
            {memo.requires_descargos ? "; este tipo requiere que presentes tu hoja de descargos." : "."}
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-module-border bg-module-soft p-4 text-sm">
          {memo.body}
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {memo.requires_descargos && (
            <div className="space-y-2">
              <Label htmlFor="descargos">Hoja de descargos (tu respuesta)</Label>
              <Textarea
                id="descargos"
                rows={5}
                required
                value={descargos}
                onChange={(e) => setDescargos(e.target.value)}
                placeholder="Explica tu versión de los hechos..."
              />
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="memo-signed-name">Nombre de quien firma</Label>
            <Input
              id="memo-signed-name"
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
            <Button type="submit" disabled={submitting} className="bg-module text-module-foreground hover:bg-module/90">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Firmar y aceptar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
