import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, FileSignature, CheckCircle2 } from "lucide-react";
import type { ContractAnnex } from "@/lib/types";

const PublicAnnexSign = () => {
  const { token } = useParams<{ token: string }>();
  const [annex, setAnnex] = useState<ContractAnnex | null>(null);
  const [loading, setLoading] = useState(true);
  const [signing, setSigning] = useState(false);
  const [signed, setSigned] = useState(false);
  const [signerName, setSignerName] = useState("");
  const [signatureData, setSignatureData] = useState("");

  useEffect(() => {
    if (!token) return;
    supabase
      .from("contract_annexes")
      .select("*")
      .eq("public_token", token)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) {
          toast.error("Anexo no encontrado o enlace inválido");
        } else {
          const a = data as ContractAnnex;
          setAnnex(a);
          if (a.counterpart_signature_data) setSigned(true);
          if (a.link_disabled) toast.error("Este enlace ha sido desactivado");
        }
        setLoading(false);
      });
  }, [token]);

  const handleSign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annex || !signatureData.trim() || !signerName.trim()) {
      toast.error("Completa tu nombre y firma");
      return;
    }
    setSigning(true);
    const { error } = await supabase
      .from("contract_annexes")
      .update({
        counterpart_signature_data: signatureData,
        counterpart_signed_by_name: signerName,
        counterpart_signed_at: new Date().toISOString(),
        status: "firmado",
      })
      .eq("id", annex.id);
    setSigning(false);
    if (error) {
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }
    setSigned(true);
    toast.success("Anexo firmado correctamente");
  };

  // Canvas de firma
  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const rect = canvas.getBoundingClientRect();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    const move = (ev: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      ctx.lineTo(ev.clientX - r.left, ev.clientY - r.top);
      ctx.stroke();
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setSignatureData(canvas.toDataURL());
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const clearSignature = () => {
    const canvas = document.querySelector<HTMLCanvasElement>("canvas");
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setSignatureData("");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!annex) {
    return (
      <div className="flex min-h-screen items-center justify-center text-center text-sm text-muted-foreground">
        Anexo no encontrado.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 md:p-8">
      <div className="flex items-center gap-2">
        <FileSignature className="h-6 w-6 text-primary" />
        <h1 className="font-display text-xl font-semibold">Anexo de Contrato — Otro Sí</h1>
      </div>

      <div className="rounded-lg border border-border p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">{annex.title}</h2>
          <Badge variant={signed ? "success" : "warning"}>
            {signed ? "Firmado" : "Pendiente"}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">Fecha: {annex.annex_date}</p>
        {annex.content && (
          <div className="whitespace-pre-wrap rounded-md border border-border bg-muted/40 p-3 text-sm">
            {annex.content}
          </div>
        )}
      </div>

      {signed ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <CheckCircle2 className="h-12 w-12 text-success" />
          <p className="text-lg font-medium">Anexo firmado</p>
          <p className="text-sm text-muted-foreground">
            Firmado por {annex.counterpart_signed_by_name} el{" "}
            {new Date(annex.counterpart_signed_at ?? "").toLocaleString("es-CO")}
          </p>
        </div>
      ) : (
        <form onSubmit={handleSign} className="space-y-4 rounded-lg border border-border p-4">
          <div className="space-y-2">
            <Label htmlFor="signer-name">Nombre completo</Label>
            <Input
              id="signer-name"
              required
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              placeholder="Tu nombre completo"
            />
          </div>
          <div className="space-y-2">
            <Label>Firma</Label>
            <canvas
              width={500}
              height={150}
              onPointerDown={startDraw}
              className="w-full rounded-md border border-border bg-background touch-none"
            />
            <Button type="button" variant="ghost" size="sm" onClick={clearSignature}>
              Limpiar firma
            </Button>
          </div>
          <Button type="submit" disabled={signing} className="w-full">
            {signing && <Loader2 className="h-4 w-4 animate-spin" />}
            Firmar anexo
          </Button>
        </form>
      )}
    </div>
  );
};

export default PublicAnnexSign;
