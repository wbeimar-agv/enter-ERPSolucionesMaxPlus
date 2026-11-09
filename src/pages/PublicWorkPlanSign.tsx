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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SignaturePad } from "@/components/shared/signature-pad";
import { Loader2, ShieldCheck, CheckCircle2, Download, Building2, User, Clock } from "lucide-react";
import type { WorkPlanVersion } from "@/lib/types";

interface SnapshotMeta {
  employee?: { name?: string | null; document?: string | null; phone?: string | null; photo_url?: string | null } | null;
  client?: { name?: string | null; contact_name?: string | null; contact_phone?: string | null } | null;
  jobPosition?: string | null;
}

interface ActivitySnap {
  activityName?: string;
  daysOfWeek?: string[];
  startTime?: string | null;
  endTime?: string | null;
  instructions?: string | null;
}

const DAYS_ES: Record<string, string> = {
  lun: "Lun", mar: "Mar", mie: "Mié", jue: "Jue", vie: "Vie", sab: "Sáb", dom: "Dom",
};

const initialsOf = (name: string) =>
  name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

export function PublicWorkPlanSign({ mode }: { mode: "client" | "employee" }) {
  const { token = "" } = useParams();
  const tokenField = mode === "client" ? "client_token" : "employee_token";
  const [version, setVersion] = useState<WorkPlanVersion | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [signed, setSigned] = useState(false);
  const [name, setName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("work_plan_versions")
      .select("*")
      .eq(tokenField, token)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error || !data) {
          setVersion(null);
        } else {
          const v = data as WorkPlanVersion;
          setVersion(v);
          const alreadySigned = mode === "client" ? !!v.client_signed_at : !!v.employee_signed_at;
          setSigned(alreadySigned);
        }
        setLoading(false);
      });
  }, [token, tokenField, mode]);

  const meta: SnapshotMeta = (version?.snapshot_meta ?? {}) as SnapshotMeta;
  const activities: ActivitySnap[] = (version?.activities_snapshot ?? []) as unknown as ActivitySnap[];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!version) return;
    if (!signature) {
      toast.error("Debes dibujar tu firma antes de continuar");
      return;
    }
    if (!name.trim()) {
      toast.error("Ingresa tu nombre");
      return;
    }
    setSubmitting(true);
    const nowIso = new Date().toISOString();
    const patch =
      mode === "client"
        ? { client_signature_data: signature, client_signed_at: nowIso, client_signed_by_name: name.trim() }
        : { employee_signature_data: signature, employee_signed_at: nowIso, employee_signed_by_name: name.trim() };

    // Calcular nuevo estado combinando la firma existente de la otra parte.
    const clientSigned = mode === "client" ? true : !!version.client_signed_at;
    const employeeSigned = mode === "employee" ? true : !!version.employee_signed_at;
    const newStatus = clientSigned && employeeSigned ? "completada" : clientSigned ? "firmada_cliente" : "firmada_empleado";

    const { error } = await supabase
      .from("work_plan_versions")
      .update({ ...patch, status: newStatus })
      .eq("id", version.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }
    setSigned(true);
    toast.success(
      mode === "client" ? "Plan aceptado y firmado por el cliente" : "Plan firmado por el empleado (conocimiento)",
      { description: newStatus === "completada" ? "Ambas firmas completadas. El plan queda formalizado." : undefined }
    );
    setVersion({ ...version, ...patch, status: newStatus } as WorkPlanVersion);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!version) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6">
        <Card className="max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Enlace inválido
            </CardTitle>
            <CardDescription>
              Este enlace de firma no es válido o ya no está disponible. Solicita uno nuevo a la empresa.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const title = mode === "client" ? "Aceptación del plan de trabajo" : "Conocimiento del plan de trabajo";
  const roleLabel = mode === "client" ? "Firma del cliente (aceptación)" : "Firma del empleado (conocimiento)";

  return (
    <div className="min-h-screen bg-muted/30 p-4 md:p-8">
      <div className="mx-auto max-w-3xl space-y-4">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  {title}
                </CardTitle>
                <CardDescription>
                  Versión {version.version_number} · publicada el{" "}
                  {new Date(version.published_at).toLocaleDateString("es-CO")}
                </CardDescription>
              </div>
              <Badge variant={version.status === "completada" ? "success" : "warning"}>
                {version.status === "completada"
                  ? "Completado"
                  : version.status === "firmada_cliente"
                  ? "Firmó cliente"
                  : version.status === "firmada_empleado"
                  ? "Firmó empleado"
                  : "Pendiente"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Empleado y cliente */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Empleado</p>
                <div className="flex items-center gap-2">
                  <Avatar className="h-9 w-9">
                    {meta.employee?.photo_url && <AvatarImage src={meta.employee.photo_url} alt={meta.employee?.name ?? ""} />}
                    <AvatarFallback className="bg-muted text-xs text-muted-foreground">
                      {initialsOf(meta.employee?.name ?? "?")}
                    </AvatarFallback>
                  </Avatar>
                  <div className="text-sm">
                    <p className="font-medium text-foreground">{meta.employee?.name ?? "—"}</p>
                    <p className="text-muted-foreground">
                      {meta.employee?.document ? `C.C. ${meta.employee.document}` : ""}
                      {meta.employee?.phone ? ` · ${meta.employee.phone}` : ""}
                    </p>
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-border bg-background p-3">
                <p className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase text-muted-foreground">
                  <Building2 className="h-3 w-3" /> Cliente
                </p>
                <p className="text-sm font-medium text-foreground">{meta.client?.name ?? "—"}</p>
                <p className="text-sm text-muted-foreground">
                  {meta.client?.contact_name ?? ""}
                  {meta.client?.contact_phone ? ` · ${meta.client.contact_phone}` : ""}
                </p>
              </div>
            </div>

            {version.document_url && (
              <a
                href={version.document_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                <Download className="h-4 w-4" /> Ver / descargar documento del plan (PDF)
              </a>
            )}

            {/* Cronograma */}
            {activities.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Cronograma de actividades</p>
                <div className="space-y-1.5">
                  {activities.map((a, i) => (
                    <div key={i} className="rounded-md border border-border bg-background p-2 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-foreground">{a.activityName ?? "Actividad"}</span>
                        <span className="flex items-center gap-1 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          {a.startTime ? a.startTime.slice(0, 5) : "—"} - {a.endTime ? a.endTime.slice(0, 5) : "—"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {(a.daysOfWeek ?? []).map((d) => DAYS_ES[d] ?? d).join(", ") || "Sin días"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Instrucciones */}
            {version.instructions_text && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Instrucciones de las actividades</p>
                <div className="whitespace-pre-line rounded-md border border-border bg-background p-3 text-sm text-foreground">
                  {version.instructions_text}
                </div>
              </div>
            )}

            {version.recommendations && (
              <div>
                <p className="mb-1 text-xs font-semibold uppercase text-muted-foreground">Recomendaciones</p>
                <div className="whitespace-pre-line rounded-md border border-border bg-background p-3 text-sm text-foreground">
                  {version.recommendations}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Estado de firmas */}
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3 text-sm">
              <span className="flex items-center gap-1">
                <User className="h-4 w-4 text-muted-foreground" /> Empleado:{" "}
                {version.employee_signed_at ? (
                  <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" />Firmado</Badge>
                ) : <Badge variant="secondary">Pendiente</Badge>}
              </span>
              <span className="flex items-center gap-1">
                <Building2 className="h-4 w-4 text-muted-foreground" /> Cliente:{" "}
                {version.client_signed_at ? (
                  <Badge variant="success"><CheckCircle2 className="mr-1 h-3 w-3" />Firmado</Badge>
                ) : <Badge variant="secondary">Pendiente</Badge>}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Formulario de firma */}
        {signed ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
              <CheckCircle2 className="h-10 w-10 text-success" />
              <p className="font-medium text-foreground">
                {mode === "client" ? "Aceptación registrada correctamente" : "Conocimiento registrado correctamente"}
              </p>
              <p className="text-sm text-muted-foreground">
                {version.status === "completada"
                  ? "El plan cuenta con ambas firmas y queda formalizado."
                  : "Pendiente de la otra firma para completar el plan."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">{roleLabel}</CardTitle>
              <CardDescription>
                {mode === "client"
                  ? "Al firmar, el cliente manifiesta su aceptación del plan de trabajo."
                  : "Al firmar, el empleado manifiesta haber leído y conocido el plan de trabajo."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="signer-name">Nombre de quien firma</Label>
                  <Input id="signer-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre completo" />
                </div>
                <div className="space-y-2">
                  <Label>Firma</Label>
                  <SignaturePad onChange={setSignature} />
                </div>
                <Button type="submit" disabled={submitting} className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
                  {submitting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
                  {mode === "client" ? "Confirmar aceptación" : "Confirmar conocimiento"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
