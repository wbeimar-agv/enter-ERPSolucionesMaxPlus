import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2 } from "lucide-react";
import {
  type Invoice, type Client, type DianCorrectionConcept, type DianConfig,
} from "@/lib/types";
import { computeCUFE, computeSoftwareSecurityCode, cufeAmount, formatCOP } from "@/lib/billing";

interface NotaFormDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  invoice: Invoice | null;
  client: Client | undefined;
  noteType: "nota_credito" | "nota_debito";
  onSaved: () => void;
}

export function NotaFormDialog({
  open, onOpenChange, invoice, client, noteType, onSaved,
}: NotaFormDialogProps) {
  const { companyProfile } = useCompanyProfile();
  const [saving, setSaving] = useState(false);
  const [concepts, setConcepts] = useState<DianCorrectionConcept[]>([]);
  const [dianConfig, setDianConfig] = useState<DianConfig | null>(null);
  const [correctionConceptId, setCorrectionConceptId] = useState("");
  const [subtotal, setSubtotal] = useState("");
  const [ivaRate, setIvaRate] = useState("19");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    supabase.from("dian_correction_concepts").select("*").eq("status", "activo").eq("applies_to", noteType)
      .then(({ data }) => setConcepts((data ?? []) as DianCorrectionConcept[]));
    supabase.from("dian_config").select("*").maybeSingle().then(({ data }) => setDianConfig((data ?? null) as DianConfig | null));
    setCorrectionConceptId(""); setSubtotal(String(invoice?.subtotal ?? 0)); setIvaRate("19"); setReason("");
  }, [open, noteType, invoice]);

  if (!invoice) return null;

  const sub = Number(subtotal) || 0;
  const iva = sub * (Number(ivaRate) / 100);
  const total = sub + iva;
  const isCredito = noteType === "nota_credito";

  const handleSave = async () => {
    if (!correctionConceptId) { toast.error("Selecciona el concepto de corrección"); return; }
    if (sub <= 0) { toast.error("El subtotal debe ser mayor a 0"); return; }
    setSaving(true);
    try {
      // Consecutivo interno de nota
      const { count } = await supabase.from("billing_notes").select("*", { count: "exact", head: true });
      const seq = (count ?? 0) + 1;
      const prefix = isCredito ? "NC" : "ND";
      const number = `${prefix}${new Date().getFullYear()}${String(seq).padStart(6, "0")}`;
      const issueDate = new Date().toISOString().slice(0, 10);
      const issueTime = new Date().toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" }).slice(0, 8);
      const nitEmisor = companyProfile?.nit ?? "";
      const numAdquirente = client?.nit || "222222222222";
      const pin = ""; // modo simulado
      // CUDE usa el PIN del software en lugar de la clave técnica
      const cude = await computeCUFE({
        numFac: number,
        fecFac: issueDate,
        horFac: `${issueTime}-05:00`,
        valFac: cufeAmount(sub),
        valIva: cufeAmount(iva),
        valInc: "0.00",
        valIca: "0.00",
        valTot: cufeAmount(total),
        nitEmisor,
        numAdquirente,
        claveTecnica: pin,
        tipoAmbiente: String(dianConfig?.ambiente ?? 2),
      });
      const softwareSC = dianConfig?.software_id
        ? await computeSoftwareSecurityCode(dianConfig.software_id, pin, number)
        : null;
      const correctionConcept = concepts.find((c) => c.id === correctionConceptId);
      const { error } = await supabase.from("billing_notes").insert({
        note_type: noteType,
        number,
        cude,
        issue_date: issueDate,
        client_id: invoice.client_id,
        origin_invoice_id: invoice.id,
        origin_cufe: invoice.cufe,
        origin_number: invoice.number,
        correction_concept_id: correctionConceptId,
        correction_concept_code: correctionConcept?.code ?? null,
        subtotal: sub,
        total_iva: iva,
        total_pagar: total,
        status: "validada",
        dian_response: {
          isValid: true,
          statusCode: "00",
          statusDescription: "Nota validada por la DIAN (modo simulado)",
          cude,
          softwareSC,
          environment: dianConfig?.ambiente ?? 2,
          simulationMode: dianConfig?.simulation_mode ?? true,
        },
      });
      if (error) throw error;
      toast.success(`${isCredito ? "Nota crédito" : "Nota débito"} emitida (simulado)`, { description: `N° ${number}` });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error("No se pudo emitir la nota", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isCredito ? "Nota crédito electrónica" : "Nota débito electrónica"}</DialogTitle>
          <DialogDescription>
            Referencia la factura {invoice.number ?? "—"} (CUFE {invoice.cufe?.slice(0, 12) ?? "—"}…). Calcula su propio CUDE.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Concepto de corrección DIAN *</Label>
            <Select value={correctionConceptId || "none"} onValueChange={setCorrectionConceptId}>
              <SelectTrigger><SelectValue placeholder="Selecciona" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {concepts.map((c) => <SelectItem key={c.id} value={c.id}>{c.code} — {c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Subtotal</Label>
              <Input type="number" value={subtotal} onChange={(e) => setSubtotal(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>IVA %</Label>
              <Input type="number" value={ivaRate} onChange={(e) => setIvaRate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Motivo / descripción</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="rounded-md bg-primary/5 p-3 text-sm">
            <div className="flex justify-between"><span>Total</span><span className="font-semibold">{formatCOP(total)}</span></div>
          </div>
          <p className="text-xs text-muted-foreground">
            La nota afecta automáticamente la cartera ({isCredito ? "reduce" : "aumenta"} el saldo de la factura origen).
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Emitir nota (simulado)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
