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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { SignaturePad } from "@/components/shared/signature-pad";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { Loader2, ShieldCheck, Camera, X, CheckCircle2 } from "lucide-react";
import { DAYS_OF_WEEK } from "@/lib/types";

interface PublicQuoteData {
  quote: {
    id: string;
    quote_number: string | null;
    issue_date: string;
    valid_until: string | null;
    monthly_rate: number | null;
    staff_count: number | null;
    billing_terms: string | null;
    custom_clause_text: string | null;
    notes: string | null;
    status: string;
    client_signed_at: string | null;
    client_signed_by_name: string | null;
  };
  client: { name: string; nit: string | null; contact_name: string | null } | null;
  services: {
    id: string;
    service_type_id: string;
    staff_count: number;
    unit_rate: number;
    shift_start_time: string | null;
    shift_end_time: string | null;
    days_of_week: string[];
    flexible_schedule: boolean;
  }[];
  serviceTypeNames: Record<string, string>;
  addonOptions: { id: string; name: string; duration_id: string | null }[];
  durations: { id: string; name: string }[];
  company: { legal_name: string | null; logo_url: string | null } | null;
}

const dayLabel = (value: string) => DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;

const PublicQuoteSign = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicQuoteData | null>(null);

  const [signature, setSignature] = useState<string | null>(null);
  const [signedByName, setSignedByName] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);

  useEffect(() => {
    if (!token) return;
    supabase.functions
      .invoke("get-public-quote", { body: { token } })
      .then(({ data: res, error: fnError }) => {
        const payload = res as PublicQuoteData & { error?: string };
        if (fnError || payload?.error) {
          setError(payload?.error ?? fnError?.message ?? "No se pudo cargar la cotización");
        } else {
          setData(payload);
          setSignedByName(payload.client?.contact_name ?? "");
        }
        setLoading(false);
      });
  }, [token]);

  const setPhoto = (file: File) => {
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhoto(file);
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    if (!signature) {
      toast.error("Dibuja tu firma antes de continuar");
      return;
    }
    if (!signedByName.trim()) {
      toast.error("Ingresa el nombre de quien firma");
      return;
    }
    setSubmitting(true);
    try {
      let photoBase64: string | undefined;
      let photoExt: string | undefined;
      if (photoFile) {
        photoBase64 = await fileToBase64(photoFile);
        photoExt = (photoFile.name.split(".").pop() || "jpg").toLowerCase();
      }
      const { data: res, error: fnError } = await supabase.functions.invoke("sign-public-quote", {
        body: {
          token,
          signature_data: signature,
          signed_by_name: signedByName,
          photo_base64: photoBase64,
          photo_ext: photoExt,
        },
      });
      const payload = res as { error?: string; success?: boolean };
      if (fnError || payload?.error) {
        toast.error("No se pudo registrar la firma", { description: payload?.error ?? fnError?.message });
        return;
      }
      setSigned(true);
      toast.success("Cotización aceptada y firmada correctamente");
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

  if (error || !data) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 text-center">
        <p className="text-sm text-muted-foreground">{error ?? "No se encontró la cotización solicitada."}</p>
      </div>
    );
  }

  const { quote, client, services, serviceTypeNames, addonOptions, durations, company } = data;
  const durationsMap = new Map(durations.map((d) => [d.id, d.name]));
  const alreadySigned = signed || !!quote.client_signed_at;

  return (
    <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">
              {company?.legal_name || "Cotización de servicios"}
            </p>
            <p className="text-xs text-muted-foreground">Cotización {quote.quote_number || ""}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Datos del cliente</CardTitle>
            <CardDescription>{client?.name ?? "—"}</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
            <div>NIT: {client?.nit ?? "—"}</div>
            <div>Emisión: {quote.issue_date}</div>
            <div>Válida hasta: {quote.valid_until ?? "—"}</div>
            <div>Personal cotizado: {quote.staff_count ?? "—"}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Servicios cotizados</CardTitle>
          </CardHeader>
          <CardContent>
            {services.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">Sin servicios registrados.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Servicio</TableHead>
                    <TableHead>Cantidad</TableHead>
                    <TableHead>Horario</TableHead>
                    <TableHead>Días</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{serviceTypeNames[s.service_type_id] ?? "—"}</TableCell>
                      <TableCell>{s.staff_count}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {s.flexible_schedule
                          ? "Horario flexible"
                          : s.shift_start_time && s.shift_end_time
                          ? `${s.shift_start_time.slice(0, 5)} - ${s.shift_end_time.slice(0, 5)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {s.days_of_week.length ? s.days_of_week.map(dayLabel).join(", ") : "—"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="mt-3 flex items-center justify-between rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
              <span>Tarifa mensual total (COP)</span>
              <span>$ {(quote.monthly_rate ?? 0).toLocaleString("es-CO")}</span>
            </div>
          </CardContent>
        </Card>

        {addonOptions.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Valores agregados incluidos</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {addonOptions.map((a) => (
                <Badge key={a.id} variant="secondary">
                  {a.name}
                  {a.duration_id ? ` (${durationsMap.get(a.duration_id) ?? "—"})` : ""}
                </Badge>
              ))}
            </CardContent>
          </Card>
        )}

        {(quote.billing_terms || quote.custom_clause_text || quote.notes) && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Condiciones</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              {quote.billing_terms && (
                <div>
                  <p className="font-medium text-foreground">Condiciones de facturación</p>
                  <p className="whitespace-pre-wrap">{quote.billing_terms}</p>
                </div>
              )}
              {quote.custom_clause_text && (
                <div>
                  <p className="font-medium text-foreground">Cláusulas particulares</p>
                  <p className="whitespace-pre-wrap">{quote.custom_clause_text}</p>
                </div>
              )}
              {quote.notes && (
                <div>
                  <p className="font-medium text-foreground">Notas</p>
                  <p className="whitespace-pre-wrap">{quote.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Aceptación de la cotización</CardTitle>
            <CardDescription>
              Firma y adjunta una foto para confirmar la aceptación de esta cotización.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {alreadySigned ? (
              <div className="flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success">
                <CheckCircle2 className="h-4 w-4" />
                Esta cotización ya fue firmada y aceptada. ¡Gracias!
              </div>
            ) : (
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
                  <Label>Foto (opcional)</Label>
                  {photoPreview ? (
                    <div className="relative w-fit">
                      <img
                        src={photoPreview}
                        alt="Foto del cliente"
                        className="h-32 rounded-lg border border-border object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoFile(null);
                          setPhotoPreview(null);
                        }}
                        className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border p-3 text-sm text-muted-foreground hover:bg-accent">
                        <Camera className="h-4 w-4" />
                        Subir foto
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handlePhotoChange}
                        />
                      </label>
                      <CameraCaptureButton onCapture={setPhoto} />
                    </div>
                  )}
                </div>
                <div className="space-y-2">
                  <Label>Firma</Label>
                  <SignaturePad onChange={setSignature} />
                </div>
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Firmar y aceptar cotización
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default PublicQuoteSign;
