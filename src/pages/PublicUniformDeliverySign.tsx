import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { SignaturePad } from "@/components/shared/signature-pad";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { Loader2, ShieldCheck, Camera, Upload, CheckCircle2, Shirt, CalendarDays, IdCard } from "lucide-react";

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

interface DeliveryData {
  id: string;
  period_label: string;
  scheduled_date: string | null;
  items_description: string | null;
  signed_at: string | null;
  signed_by_name: string | null;
  employee_id: string;
}

const PublicUniformDeliverySign = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [delivery, setDelivery] = useState<DeliveryData | null>(null);
  const [employee, setEmployee] = useState<{ full_name: string; document_id: string | null } | null>(null);

  const [signature, setSignature] = useState<string | null>(null);
  const [sigFile, setSigFile] = useState<File | null>(null);
  const [sigPreview, setSigPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [signedByName, setSignedByName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      const { data, error: queryError } = await supabase
        .from("uniform_deliveries")
        .select(`
          id, period_label, scheduled_date, items_description,
          signed_at, signed_by_name, link_disabled, employee_id,
          inventory_item_id, quantity
        `)
        .eq("public_token", token)
        .maybeSingle();

      if (queryError || !data) {
        setError("No se encontró el recibido de dotación o el enlace ya no es válido.");
        setLoading(false);
        return;
      }

      const d = data as unknown as DeliveryData & { link_disabled: boolean };
      if (d.link_disabled || d.signed_at) {
        setDelivery(d);
        setSigned(true);
        setLoading(false);
        return;
      }

      // Carga el nombre del empleado (si el colaborador está autenticado; si no, lo escribe él).
      const { data: empRes } = await supabase
        .from("employees")
        .select("full_name, document_id")
        .eq("id", d.employee_id)
        .maybeSingle();
      if (empRes) {
        setEmployee(empRes as { full_name: string; document_id: string | null });
        setSignedByName((empRes as { full_name: string }).full_name);
      }

      setDelivery(d);
      setLoading(false);
    })();
  }, [token]);

  const handleSigFile = (file: File | null) => {
    if (!file) return;
    setSigFile(file);
    setSigPreview(URL.createObjectURL(file));
    setSignature(null);
  };

  const handlePhotoFile = (file: File | null) => {
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !delivery) return;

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
    if (!photoFile) {
      toast.error("Debes tomar o cargar una foto para protocolizar el recibido");
      return;
    }

    setSubmitting(true);
    try {
      const photoB64 = await fileToBase64(photoFile);

      const { data: res, error: fnError } = await supabase.functions.invoke("sign-uniform-delivery", {
        body: {
          token,
          signature_data: sigBase64,
          signed_by_name: signedByName.trim(),
          photo_base64: photoB64,
        },
      });
      const payload = res as { error?: string; success?: boolean; warning?: string };
      if (fnError || payload?.error) {
        toast.error("No se pudo registrar la firma", { description: payload?.error ?? fnError?.message });
        return;
      }
      setSigned(true);
      if (payload?.warning) {
        toast.warning("Recibido firmado", { description: payload.warning });
      } else {
        toast.success("Recibido de dotación firmado correctamente");
      }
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

  if (error || !delivery) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 text-center">
        <p className="text-sm text-muted-foreground">{error ?? "No se encontró el recibido solicitado."}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Shirt className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">
              Firma de recibido de dotación
            </p>
            <p className="text-xs text-muted-foreground">{delivery.period_label}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos de la entrega</CardTitle>
            <CardDescription>{employee?.full_name ?? "—"}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <IdCard className="h-4 w-4" /> {employee?.document_id ?? "—"}
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4" /> Programada: {delivery.scheduled_date ?? "—"}
            </div>
            {delivery.items_description && (
              <div className="sm:col-span-2">{delivery.items_description}</div>
            )}
          </CardContent>
        </Card>

        {signed ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-primary" />
              <div>
                <p className="font-display text-lg font-semibold text-foreground">Recibido firmado</p>
                <p className="text-sm text-muted-foreground">
                  {delivery.signed_by_name ?? ""} ·{" "}
                  {delivery.signed_at ? new Date(delivery.signed_at).toLocaleString("es-CO") : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                El recibido de dotación ha sido protocolizado. Ya puedes cerrar esta página.
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Firma del recibido</CardTitle>
              <CardDescription>
                Firma con tu dedo o mouse, o carga una imagen de tu firma. Además, toma una foto
                para protocolizar el recibido. <strong className="text-foreground">Ambos son obligatorios.</strong>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div className="space-y-2">
                  <Label>Firma digital <span className="text-destructive">*</span></Label>
                  {!sigPreview ? (
                    <SignaturePad onChange={setSignature} height={180} />
                  ) : (
                    <div className="space-y-2">
                      <img src={sigPreview} alt="Firma cargada" className="max-h-[180px] rounded-md border border-border bg-white object-contain p-2" />
                      <Button type="button" size="sm" variant="outline" onClick={() => { setSigFile(null); setSigPreview(null); }}>
                        <Upload className="h-3.5 w-3.5" /> Cambiar
                      </Button>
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

                <div className="space-y-2">
                  <Label htmlFor="signed-by-name">Nombre completo de quien firma <span className="text-destructive">*</span></Label>
                  <Input id="signed-by-name" required value={signedByName} onChange={(e) => setSignedByName(e.target.value)} />
                </div>

                <div className="space-y-2">
                  <Label>Foto para protocolizar <span className="text-destructive">*</span></Label>
                  <p className="text-xs text-muted-foreground">Toma una foto con la cámara o carga una imagen. Es obligatoria.</p>
                  {photoPreview ? (
                    <div className="space-y-2">
                      <img src={photoPreview} alt="Foto" className="h-32 w-32 rounded-full border-4 border-border object-cover" />
                      <Button type="button" size="sm" variant="outline" onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}>
                        <Camera className="h-3.5 w-3.5" /> Cambiar
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <CameraCaptureButton onCapture={handlePhotoFile} label="Tomar foto" />
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs hover:bg-accent">
                        <Upload className="h-3 w-3" />
                        Subir imagen
                        <input type="file" accept="image/*" className="hidden" onChange={(e) => handlePhotoFile(e.target.files?.[0] ?? null)} />
                      </label>
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <Button type="submit" disabled={submitting}>
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    <ShieldCheck className="h-4 w-4" />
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

export default PublicUniformDeliverySign;
