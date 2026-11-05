import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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
import { Loader2, ShieldCheck, Upload, CheckCircle2, IdCard, Briefcase, CalendarDays, FileText } from "lucide-react";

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

interface ResignationData {
  id: string;
  employee_name: string;
  employee_document: string;
  job_position_name: string | null;
  resignation_date: string;
  termination_date: string;
  status: string;
  signed_at: string | null;
}

const PublicResignationSign = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ResignationData | null>(null);
  const [examDecision, setExamDecision] = useState<"si" | "no" | null>(null);
  const [signature, setSignature] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    if (!token) return;
    supabase
      .from("resignation_acceptances")
      .select("id, employee_name, employee_document, job_position_name, resignation_date, termination_date, status, signed_at")
      .eq("public_token", token)
      .maybeSingle()
      .then(({ data: row, error }) => {
        if (error || !row) {
          toast.error("Enlace inválido o expirado");
        } else {
          setData(row as ResignationData);
          if ((row as ResignationData).status === "firmado") setSigned(true);
        }
        setLoading(false);
      });
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !data) return;
    if (!examDecision) {
      toast.error("Selecciona una opción: SÍ o NO");
      return;
    }
    if (!signature) {
      toast.error("Debes dibujar tu firma");
      return;
    }
    if (!photoFile) {
      toast.error("Debes tomar o cargar una foto");
      return;
    }
    setSubmitting(true);
    try {
      const photoB64 = await fileToBase64(photoFile);
      const photoDataUrl = `data:image/jpeg;base64,${photoB64}`;
      const { error } = await supabase
        .from("resignation_acceptances")
        .update({
          exam_decision: examDecision,
          employee_signature_data: signature,
          employee_photo_url: photoDataUrl,
          signed_at: new Date().toISOString(),
          status: "firmado",
          link_disabled: true,
        })
        .eq("public_token", token);
      if (error) {
        toast.error("No se pudo registrar la firma", { description: error.message });
        return;
      }
      setSigned(true);
      toast.success("Documento firmado correctamente");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
        <Card className="max-w-md text-center">
          <CardHeader>
            <CardTitle>Enlace inválido</CardTitle>
            <CardDescription>El enlace de firma no es válido o ha expirado.</CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  if (signed) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-6">
        <Card className="max-w-md text-center">
          <CardHeader className="items-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <CardTitle>Documento firmado</CardTitle>
            <CardDescription>
              Tu aceptación de renuncia se ha firmado correctamente. Ya queda registrada en tu hoja
              de vida para descarga.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/30 p-4 sm:p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardHeader className="items-center text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <FileText className="h-5 w-5" />
            </div>
            <CardTitle className="text-lg">Aceptación de Renuncia</CardTitle>
            <CardDescription>
              Revisa los datos, selecciona tu decisión sobre los exámenes médicos de retiro, firma y
              toma o carga una foto.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="flex items-center gap-2 text-sm">
                <IdCard className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Nombre:</span>
                <span className="font-medium text-foreground">{data.employee_name}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <IdCard className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Cédula:</span>
                <span className="font-medium text-foreground">{data.employee_document}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Briefcase className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Cargo:</span>
                <span className="font-medium text-foreground">{data.job_position_name ?? "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Renuncia:</span>
                <span className="font-medium text-foreground">{data.resignation_date}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Último día:</span>
                <span className="font-medium text-foreground">{data.termination_date}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Manifestación sobre exámenes médicos de retiro</CardTitle>
              <CardDescription>Selecciona solo una opción.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 hover:bg-accent">
                <input
                  type="radio"
                  name="examDecision"
                  checked={examDecision === "si"}
                  onChange={() => setExamDecision("si")}
                  className="h-4 w-4"
                />
                <span className="text-sm font-medium">SÍ DESEO REALIZARME los exámenes médicos ocupacionales de retiro.</span>
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-border p-3 hover:bg-accent">
                <input
                  type="radio"
                  name="examDecision"
                  checked={examDecision === "no"}
                  onChange={() => setExamDecision("no")}
                  className="h-4 w-4"
                />
                <span className="text-sm font-medium">NO DESEO REALIZARME los exámenes médicos ocupacionales de retiro.</span>
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Firma digital</CardTitle>
              <CardDescription>Dibuja tu firma con el mouse o el dedo.</CardDescription>
            </CardHeader>
            <CardContent>
              <SignaturePad onChange={setSignature} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Foto</CardTitle>
              <CardDescription>Toma una foto con la cámara (puedes girarla) o sube una imagen.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <CameraCaptureButton onCapture={(f) => setPhotoFile(f)} label="Tomar foto" />
              {photoFile && (
                <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
                  <img src={URL.createObjectURL(photoFile)} alt="Foto" className="h-16 w-16 rounded object-cover" />
                  <span className="flex-1 truncate text-sm">{photoFile.name}</span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPhotoFile(null)}>
                    Quitar
                  </Button>
                </div>
              )}
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input p-3 text-sm text-muted-foreground hover:bg-accent">
                <Upload className="h-4 w-4" />
                Subir imagen desde el dispositivo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPhotoFile(f);
                  }}
                />
              </label>
            </CardContent>
          </Card>

          <Button type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            Firmar y enviar documento
          </Button>
        </form>
      </div>
    </div>
  );
};

export default PublicResignationSign;
