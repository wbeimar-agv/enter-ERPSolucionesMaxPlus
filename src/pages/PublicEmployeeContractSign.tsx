import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SignaturePad } from "@/components/shared/signature-pad";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { Loader2, ShieldCheck, Camera, Upload, CheckCircle2, IdCard, Briefcase, CalendarDays, Wallet, Clock } from "lucide-react";

const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

interface ContractData {
  id: string;
  contract_number: string | null;
  position_title: string | null;
  start_date: string;
  end_date: string | null;
  is_indefinite: boolean;
  monthly_rate: number | null;
  shift_start_time: string | null;
  shift_end_time: string | null;
  days_of_week: string[];
  billing_terms: string | null;
  custom_clause_text: string | null;
  notes: string | null;
  counterpart_signed_at: string | null;
  counterpart_signed_by_name: string | null;
}

const PublicEmployeeContractSign = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [contract, setContract] = useState<ContractData | null>(null);
  const [employee, setEmployee] = useState<{ full_name: string; document_id: string | null } | null>(null);

  const [signature, setSignature] = useState<string | null>(null);
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigPreview, setSigPreview] = useState<string | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [signedByName, setSignedByName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data, error: queryError } = await supabase
        .from("employee_contracts")
        .select(`
          id, contract_number, position_title, start_date, end_date, is_indefinite,
          monthly_rate, shift_start_time, shift_end_time, days_of_week,
          billing_terms, custom_clause_text, notes,
          counterpart_signed_at, counterpart_signed_by_name, link_disabled,
          employee_id
        `)
        .eq("public_token", token)
        .maybeSingle();

      if (queryError || !data) {
        setError("No se encontró el contrato o el enlace ya no es válido.");
        setLoading(false);
        return;
      }

      const c = data as unknown as ContractData & { link_disabled: boolean; employee_id: string };
      if (c.link_disabled || c.counterpart_signed_at) {
        setSigned(true);
      }

      // Load employee name.
      const { data: empRes } = await supabase
        .from("employees")
        .select("full_name, document_id")
        .eq("id", c.employee_id)
        .maybeSingle();
      if (empRes) {
        setEmployee(empRes as { full_name: string; document_id: string | null });
        setSignedByName((empRes as { full_name: string }).full_name);
      }

      setContract(c);
      setLoading(false);
    })();
  }, [token]);

  const handleSigFile = (file: File | null) => {
    if (!file) return;
    setSigFile(file);
    setSigPreview(URL.createObjectURL(file));
    setSignature(null);
  };

  const handleSelfieFile = (file: File | null) => {
    if (!file) return;
    setSelfieFile(file);
    setSelfiePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !contract) return;

    // Validate: signature (drawn or uploaded) is mandatory.
    let sigBase64: string | null = signature;
    if (!sigBase64 && sigFile) {
      const b64 = await fileToBase64(sigFile);
      sigBase64 = `data:image/${(sigFile.name.split(".").pop() || "png").toLowerCase()};base64,${b64}`;
    }
    if (!sigBase64) {
      toast.error("Debes dibujar tu firma o cargar una imagen de firma");
      return;
    }
    if (!signedByName.trim()) {
      toast.error("Confirma tu nombre completo");
      return;
    }
    // Selfie is mandatory.
    if (!selfieFile) {
      toast.error("Debes tomar o cargar una foto (selfie) para protocolizar el contrato");
      return;
    }

    setSubmitting(true);
    try {
      const selfieB64 = await fileToBase64(selfieFile);
      const selfieDataUrl = `data:image/jpeg;base64,${selfieB64}`;

      const { error: updateError } = await supabase
        .from("employee_contracts")
        .update({
          counterpart_signature_data: sigBase64,
          counterpart_photo_url: selfieDataUrl,
          counterpart_signed_at: new Date().toISOString(),
          counterpart_signed_by_name: signedByName.trim(),
          link_disabled: true,
        })
        .eq("public_token", token);

      if (updateError) {
        toast.error("No se pudo registrar la firma", { description: updateError.message });
        return;
      }
      setSigned(true);
      toast.success("Contrato firmado correctamente");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 text-center">
        <p className="text-sm text-muted-foreground">{error ?? "No se encontró el contrato solicitado."}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">
              Firma digital de contrato de trabajo
            </p>
            <p className="text-xs text-muted-foreground">Contrato {contract.contract_number || ""}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos del contrato</CardTitle>
            <CardDescription>{employee?.full_name ?? "—"}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <div className="flex items-center gap-2"><IdCard className="h-4 w-4" /> {employee?.document_id ?? "—"}</div>
            <div className="flex items-center gap-2"><Briefcase className="h-4 w-4" /> {contract.position_title ?? "—"}</div>
            <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /> Inicio: {contract.start_date}</div>
            <div className="flex items-center gap-2"><CalendarDays className="h-4 w-4" /> {contract.is_indefinite ? "Término indefinido" : `Fin: ${contract.end_date ?? "—"}`}</div>
            {contract.monthly_rate != null && (
              <div className="flex items-center gap-2"><Wallet className="h-4 w-4" /> $ {contract.monthly_rate.toLocaleString("es-CO")} COP</div>
            )}
            {(contract.shift_start_time || contract.shift_end_time) && (
              <div className="flex items-center gap-2"><Clock className="h-4 w-4" /> {contract.shift_start_time ?? ""} - {contract.shift_end_time ?? ""}</div>
            )}
          </CardContent>
        </Card>

        {(contract.custom_clause_text || contract.billing_terms || contract.notes) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Cláusulas y condiciones</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground whitespace-pre-wrap">
              {contract.custom_clause_text && <p>{contract.custom_clause_text}</p>}
              {contract.billing_terms && <p><strong>Condiciones:</strong> {contract.billing_terms}</p>}
              {contract.notes && <p><strong>Notas:</strong> {contract.notes}</p>}
            </CardContent>
          </Card>
        )}

        {signed ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-primary" />
              <div>
                <p className="font-display text-lg font-semibold text-foreground">Contrato firmado</p>
                <p className="text-sm text-muted-foreground">
                  {contract.counterpart_signed_by_name ?? ""} ·{" "}
                  {contract.counterpart_signed_at
                    ? new Date(contract.counterpart_signed_at).toLocaleString("es-CO")
                    : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                El contrato ha sido protocolizado. Ya puedes cerrar esta página.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Firma del contrato</CardTitle>
              <CardDescription>
                Firma con tu dedo o mouse, o carga una imagen de tu firma. Además, toma una selfie
                para protocolizar el contrato. <strong className="text-foreground">Ambos son obligatorios.</strong>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Signature */}
                <div className="space-y-2">
                  <Label>Firma digital <span className="text-destructive">*</span></Label>
                  {!sigPreview ? (
                    <SignaturePad onChange={setSignature} height={180} />
                  ) : (
                    <div className="space-y-2">
                      <img src={sigPreview} alt="Firma cargada" className="max-h-[180px] rounded-md border border-border bg-white object-contain p-2" />
                      <div className="flex gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => { setSigFile(null); setSigPreview(null); }}>
                          <Upload className="h-3.5 w-3.5" /> Cambiar
                        </Button>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">o carga una imagen de firma:</span>
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs hover:bg-accent">
                      <Upload className="h-3 w-3" />
                      Subir imagen
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleSigFile(e.target.files?.[0] ?? null)} />
                    </label>
                  </div>
                </div>

                {/* Name */}
                <div className="space-y-2">
                  <Label htmlFor="signed-by-name">Nombre completo de quien firma <span className="text-destructive">*</span></Label>
                  <Input id="signed-by-name" required value={signedByName} onChange={(e) => setSignedByName(e.target.value)} />
                </div>

                {/* Selfie */}
                <div className="space-y-2">
                  <Label>Selfie para protocolizar <span className="text-destructive">*</span></Label>
                  <p className="text-xs text-muted-foreground">Toma una foto con la cámara o carga una imagen. Es obligatoria.</p>
                  {selfiePreview ? (
                    <div className="space-y-2">
                      <img src={selfiePreview} alt="Selfie" className="h-32 w-32 rounded-full border-4 border-border object-cover" />
                      <Button type="button" size="sm" variant="outline" onClick={() => { setSelfieFile(null); setSelfiePreview(null); }}>
                        <Camera className="h-3.5 w-3.5" /> Cambiar
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <CameraCaptureButton onCapture={handleSelfieFile} label="Tomar selfie" />
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs hover:bg-accent">
                        <Upload className="h-3 w-3" />
                        Subir imagen
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handleSelfieFile(e.target.files?.[0] ?? null)} />
                      </label>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <CheckCircle2 className="h-4 w-4" />
                    Firmar y protocolizar
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};

export default PublicEmployeeContractSign;
