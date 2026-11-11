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
import { buildContractPdf, previewDoc, type PdfAddon } from "@/lib/pdf";
import {
  Loader2,
  Eye,
  ShieldCheck,
  Camera,
  Upload,
  CheckCircle2,
  Download,
  Building2,
  CalendarDays,
  Wallet,
  Users,
} from "lucide-react";
import type {
  Client,
  ClientContract,
  ClientContractService,
  CompanyBankAccount,
  CompanyProfile,
} from "@/lib/types";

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

const fileToDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

interface PublicClientContractData {
  contract: ClientContract;
  client: Client | null;
  services: ClientContractService[];
  serviceTypeNames: Record<string, string>;
  addons: PdfAddon[];
  company: CompanyProfile | null;
  bankAccounts: CompanyBankAccount[];
  signed: boolean;
}

const PublicClientContractSign = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicClientContractData | null>(null);

  const [signature, setSignature] = useState<string | null>(null);
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigPreview, setSigPreview] = useState<string | null>(null);
  const [selfieFile, setSelfieFile] = useState<File | null>(null);
  const [selfiePreview, setSelfiePreview] = useState<string | null>(null);
  const [signedByName, setSignedByName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  // Snapshot of the signature once submitted, so the signed PDF can be built client-side.
  const [signedSignature, setSignedSignature] = useState<string | null>(null);
  const [signedName, setSignedName] = useState<string | null>(null);
  const [signedAt, setSignedAt] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    supabase.functions
      .invoke("get-public-client-contract", { body: { token } })
      .then(({ data: res, error: fnError }) => {
        const payload = res as PublicClientContractData & { error?: string };
        if (fnError || payload?.error) {
          setError(payload?.error ?? fnError?.message ?? "No se pudo cargar el contrato");
          setLoading(false);
          return;
        }
        setData(payload);
        setSignedByName(payload.client?.contact_name ?? "");
        if (payload.signed) {
          setSignedSignature(payload.contract.counterpart_signature_data);
          setSignedName(payload.contract.counterpart_signed_by_name);
          setSignedAt(payload.contract.counterpart_signed_at);
        }
        setLoading(false);
      });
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
    if (!token || !data) return;

    let sigDataUrl: string | null = signature;
    if (!sigDataUrl && sigFile) {
      sigDataUrl = await fileToDataUrl(sigFile);
    }
    if (!sigDataUrl) {
      toast.error("Debes dibujar tu firma o cargar una imagen de firma");
      return;
    }
    if (!signedByName.trim()) {
      toast.error("Confirma tu nombre completo");
      return;
    }
    if (!selfieFile) {
      toast.error("Debes tomar o cargar una foto (selfie) para protocolizar el contrato");
      return;
    }

    setSubmitting(true);
    try {
      const photoBase64 = await fileToBase64(selfieFile);
      const photoExt = (selfieFile.name.split(".").pop() || "jpg").toLowerCase();
      const { data: res, error: fnError } = await supabase.functions.invoke(
        "sign-public-client-contract",
        {
          body: {
            token,
            signature_data: sigDataUrl,
            signed_by_name: signedByName.trim(),
            photo_base64: photoBase64,
            photo_ext: photoExt,
          },
        }
      );
      const payload = res as { error?: string; success?: boolean };
      if (fnError || payload?.error) {
        toast.error("No se pudo registrar la firma", {
          description: payload?.error ?? fnError?.message,
        });
        return;
      }
      const nowIso = new Date().toISOString();
      setSignedSignature(sigDataUrl);
      setSignedName(signedByName.trim());
      setSignedAt(nowIso);
      setData({
        ...data,
        contract: {
          ...data.contract,
          counterpart_signature_data: sigDataUrl,
          counterpart_signed_by_name: signedByName.trim(),
          counterpart_signed_at: nowIso,
          link_disabled: true,
        },
        signed: true,
      });
      toast.success("Contrato firmado correctamente");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadPdf = async (preview = false) => {
    if (!data) return;
    setPdfBusy(true);
    try {
      const contractForPdf: ClientContract = {
        ...data.contract,
        counterpart_signature_data: signedSignature,
        counterpart_signed_by_name: signedName,
        counterpart_signed_at: signedAt,
      };
      const serviceLines = data.services.map((s) => ({
        serviceTypeName: data.serviceTypeNames[s.service_type_id] ?? "—",
        staffCount: Number(s.staff_count ?? 0),
        unitRate: Number(s.unit_rate ?? 0),
        shiftStartTime: s.shift_start_time,
        shiftEndTime: s.shift_end_time,
        daysOfWeek: s.days_of_week ?? [],
      }));
      const doc = await buildContractPdf(
        contractForPdf,
        data.client!,
        data.addons,
        data.company,
        serviceLines,
        data.bankAccounts
      );
      const safeName = (data.client?.name ?? "cliente").replace(/\s+/g, "_");
      if (preview) previewDoc(doc);
      else doc.save(`contrato-${safeName}.pdf`);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: String(err) });
    } finally {
      setPdfBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 text-center">
        <p className="text-sm text-muted-foreground">{error ?? "No se encontró el contrato solicitado."}</p>
      </div>
    );
  }

  const { contract, client } = data;

  return (
    <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">
              Firma digital de contrato de servicios
            </p>
            <p className="text-xs text-muted-foreground">
              Contrato {contract.contract_number || ""}
            </p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos del contrato</CardTitle>
            <CardDescription>{client?.name ?? "—"}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4" /> NIT: {client?.nit ?? "—"}
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" /> Inicio: {contract.start_date}
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" /> Fin: {contract.end_date ?? "Indefinido"}
            </div>
            {contract.staff_count != null && (
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4" /> Personal: {contract.staff_count}
              </div>
            )}
            {contract.monthly_rate != null && (
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4" /> $ {contract.monthly_rate.toLocaleString("es-CO")} COP
              </div>
            )}
          </CardContent>
        </Card>

        {data.services.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Servicios contratados</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              {data.services.map((s) => (
                <div key={s.id} className="flex items-center justify-between">
                  <span>{data.serviceTypeNames[s.service_type_id] ?? "—"}</span>
                  <Badge variant="secondary">{s.staff_count} personas</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {data.addons.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Valores agregados incluidos</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {data.addons.map((a) => (
                <Badge key={a.name} variant="secondary">
                  {a.name}
                </Badge>
              ))}
            </CardContent>
          </Card>
        )}

        {(contract.billing_terms || contract.custom_clause_text || contract.notes) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Cláusulas y condiciones</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 whitespace-pre-wrap text-sm text-muted-foreground">
              {contract.custom_clause_text && <p>{contract.custom_clause_text}</p>}
              {contract.billing_terms && (
                <p>
                  <strong>Condiciones:</strong> {contract.billing_terms}
                </p>
              )}
              {contract.notes && (
                <p>
                  <strong>Notas:</strong> {contract.notes}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {data.signed ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-primary" />
              <div>
                <p className="font-display text-lg font-semibold text-foreground">
                  Contrato firmado
                </p>
                <p className="text-sm text-muted-foreground">
                  {signedName ?? ""} ·{" "}
                  {signedAt ? new Date(signedAt).toLocaleString("es-CO") : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                El contrato ha sido protocolizado. Descarga el documento firmado a continuación.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => handleDownloadPdf()} disabled={pdfBusy}>
                  {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                  Descargar contrato firmado (PDF)
                </Button>
                <Button variant="outline" onClick={() => handleDownloadPdf(true)} disabled={pdfBusy}>
                  {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                  Ver
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Firma del contrato</CardTitle>
              <CardDescription>
                Firma con tu dedo o mouse, o carga una imagen de tu firma. Además, toma una selfie
                para protocolizar el contrato.{" "}
                <strong className="text-foreground">Ambos son obligatorios.</strong>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Signature */}
                <div className="space-y-2">
                  <Label>
                    Firma digital <span className="text-destructive">*</span>
                  </Label>
                  {!sigPreview ? (
                    <SignaturePad onChange={setSignature} height={180} />
                  ) : (
                    <div className="space-y-2">
                      <img
                        src={sigPreview}
                        alt="Firma cargada"
                        className="max-h-[180px] rounded-md border border-border bg-white object-contain p-2"
                      />
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSigFile(null);
                            setSigPreview(null);
                          }}
                        >
                          <Upload className="h-3.5 w-3.5" /> Cambiar
                        </Button>
                      </div>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">
                      o carga una imagen de firma:
                    </span>
                    <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs hover:bg-accent">
                      <Upload className="h-3 w-3" />
                      Subir imagen
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleSigFile(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                </div>

                {/* Name */}
                <div className="space-y-2">
                  <Label htmlFor="signed-by-name">
                    Nombre completo de quien firma <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="signed-by-name"
                    required
                    value={signedByName}
                    onChange={(e) => setSignedByName(e.target.value)}
                  />
                </div>

                {/* Selfie */}
                <div className="space-y-2">
                  <Label>
                    Selfie para protocolizar <span className="text-destructive">*</span>
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Toma una foto con la cámara (puedes girarla) o carga una imagen. Es obligatoria.
                  </p>
                  {selfiePreview ? (
                    <div className="space-y-2">
                      <img
                        src={selfiePreview}
                        alt="Selfie"
                        className="h-32 w-32 rounded-full border-4 border-border object-cover"
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelfieFile(null);
                          setSelfiePreview(null);
                        }}
                      >
                        <Camera className="h-3.5 w-3.5" /> Cambiar
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <CameraCaptureButton onCapture={handleSelfieFile} label="Tomar selfie" />
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs hover:bg-accent">
                        <Upload className="h-3 w-3" />
                        Subir imagen
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleSelfieFile(e.target.files?.[0] ?? null)}
                        />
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

export default PublicClientContractSign;
