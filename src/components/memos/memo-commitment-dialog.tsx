import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SignaturePad } from "@/components/shared/signature-pad";
import { generateMemoCommitmentPdf, runPdfAction } from "@/lib/pdf";
import { Camera, Download, FileSignature, Loader2, X, Eye } from "lucide-react";
import type { Employee, JobPosition, Memo, MemoCommitment } from "@/lib/types";

const DEFAULT_LEGAL_CLAUSE =
  "El trabajador declara que ha sido informado y comprende el contenido del presente llamado de atención, y reconoce haber incumplido la normatividad que rige la prestación del servicio, así como el reglamento interno de trabajo y las políticas de la empresa. En consecuencia, el trabajador se compromete de manera libre y voluntaria a cumplir cabalmente los acuerdos y compromisos aquí suscritos a partir de la fecha de firma del presente documento, entendiendo que su incumplimiento podrá dar lugar a las acciones disciplinarias contempladas en el Código Sustantivo del Trabajo, el Reglamento Interno de Trabajo y demás normas concordantes vigentes en Colombia.";

const NONE = "none";

interface MemoCommitmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memo: Memo | null;
  employee: Employee | null;
  jobPositions: JobPosition[];
  existing: MemoCommitment | null;
  onSaved: () => void;
}

/** Splits the raw commitments text into clean, numbered items for preview/PDF. */
function parseCommitments(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\d+[.)]\s*/, "").trim())
    .filter((line) => line.length > 0);
}

export function MemoCommitmentDialog({
  open,
  onOpenChange,
  memo,
  employee,
  jobPositions,
  existing,
  onSaved,
}: MemoCommitmentDialogProps) {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const isViewMode = !!existing;

  const [issuerName, setIssuerName] = useState("");
  const [issuerJobPositionId, setIssuerJobPositionId] = useState<string>("");
  const [commitmentsText, setCommitmentsText] = useState("");
  const [legalClause, setLegalClause] = useState(DEFAULT_LEGAL_CLAUSE);
  const [witnessName, setWitnessName] = useState("");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const [employeeSignature, setEmployeeSignature] = useState<string | null>(null);
  const [employerSignature, setEmployerSignature] = useState<string | null>(null);
  const [witnessSignature, setWitnessSignature] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const employeeName = employee?.full_name ?? "";
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);

  useEffect(() => {
    if (!open) return;
    if (existing) {
      setIssuerName(existing.issuer_name);
      setIssuerJobPositionId(existing.issuer_job_position_id ?? "");
      setCommitmentsText(existing.commitments_text);
      setLegalClause(existing.legal_clause);
      setWitnessName(existing.witness_name ?? "");
      setPhotoPreview(existing.attendees_photo_url ?? null);
    } else {
      setIssuerName(profile?.full_name ?? "");
      setIssuerJobPositionId("");
      setCommitmentsText("");
      setLegalClause(DEFAULT_LEGAL_CLAUSE);
      setWitnessName("");
    }
    setPhotoFile(null);
    setEmployeeSignature(null);
    setEmployerSignature(null);
    setWitnessSignature(null);
  }, [open, existing, profile?.full_name]);

  if (!memo || !employee) return null;

  const commitmentPreview = parseCommitments(commitmentsText);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleDownload = async (commitment: MemoCommitment, preview = false) => {
    setDownloading(true);
    try {
      await runPdfAction(() => generateMemoCommitmentPdf(
        commitment,
        memo,
        employee,
        companyProfile,
        commitment.issuer_job_position_id ? jobPositionsMap.get(commitment.issuer_job_position_id) ?? null : null,
        employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? null : null
      ), preview);
    } finally {
      setDownloading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeSignature) {
      toast.error("La firma del trabajador es obligatoria");
      return;
    }
    if (!employerSignature) {
      toast.error("La firma de quien hace el llamado es obligatoria");
      return;
    }
    if (witnessName.trim() && !witnessSignature) {
      toast.error("Indicaste un testigo; debes registrar también su firma");
      return;
    }
    if (commitmentPreview.length === 0) {
      toast.error("Escribe al menos un compromiso");
      return;
    }

    setSubmitting(true);

    let attendeesPhotoUrl: string | null = existing?.attendees_photo_url ?? null;
    if (photoFile) {
      const fileExt = photoFile.name.split(".").pop() || "jpg";
      const filePath = `${memo.id}-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("memo-commitment-evidence")
        .upload(filePath, photoFile, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir la foto de asistentes", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage
        .from("memo-commitment-evidence")
        .getPublicUrl(filePath);
      attendeesPhotoUrl = publicUrlData.publicUrl;
    }

    const nowIso = new Date().toISOString();
    const payload = {
      memo_id: memo.id,
      employee_id: employee.id,
      commitments_text: commitmentsText,
      legal_clause: legalClause,
      issuer_job_position_id: issuerJobPositionId || null,
      issuer_name: issuerName,
      attendees_photo_url: attendeesPhotoUrl,
      employee_signature_data: employeeSignature,
      employee_signed_at: nowIso,
      employer_signature_data: employerSignature,
      employer_signed_at: nowIso,
      witness_name: witnessName.trim() || null,
      witness_signature_data: witnessName.trim() ? witnessSignature : null,
      witness_signed_at: witnessName.trim() ? nowIso : null,
      created_by: profile?.id ?? null,
    };

    let saved: MemoCommitment | null = null;
    if (existing) {
      const { data, error } = await supabase
        .from("memo_commitments")
        .update(payload)
        .eq("id", existing.id)
        .select()
        .maybeSingle();
      setSubmitting(false);
      if (error) {
        toast.error("No se pudo actualizar el acta de compromiso", { description: error.message });
        return;
      }
      saved = data as MemoCommitment | null;
      toast.success("Acta de compromiso actualizada");
    } else {
      const { data, error } = await supabase
        .from("memo_commitments")
        .insert(payload)
        .select()
        .maybeSingle();
      setSubmitting(false);
      if (error) {
        if (error.code === "23505") {
          toast.error("Ya existe un acta de compromiso para este memorando");
        } else {
          toast.error("No se pudo guardar el acta de compromiso", { description: error.message });
        }
        return;
      }
      saved = data as MemoCommitment | null;
      toast.success("Acta de compromiso generada");
    }

    onOpenChange(false);
    onSaved();

    if (saved) {
      await handleDownload(saved);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSignature className="h-4 w-4 text-module" />
            {isViewMode ? "Acta de compromiso" : "Generar acta de compromiso"}
          </DialogTitle>
          <DialogDescription>
            Compromiso por escrito del trabajador frente al memorando:{" "}
            <span className="font-medium text-foreground">{memo.subject}</span>
          </DialogDescription>
        </DialogHeader>

        {/* Read-only header: employee data already linked to the memo */}
        <div className="grid grid-cols-1 gap-3 rounded-lg border border-module-border bg-module-soft p-3 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Empleado</p>
            <p className="font-medium">{employeeName || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Documento</p>
            <p className="font-medium">{employee.document_id || "—"}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Cargo del empleado</p>
            <p className="font-medium">
              {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
            </p>
          </div>
        </div>

        {isViewMode ? (
          <ViewModeBody
            existing={existing!}
            employeeName={employeeName}
            jobPositionsMap={jobPositionsMap}
            onDownload={(preview) => handleDownload(existing!, preview)}
            downloading={downloading}
            onClose={() => onOpenChange(false)}
          />
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Cargo de quien hace el llamado</Label>
                <Select
                  value={issuerJobPositionId || NONE}
                  onValueChange={(v) => setIssuerJobPositionId(v === NONE ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona un cargo" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin cargo específico</SelectItem>
                    {jobPositions.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="commitment-issuer-name">Nombre de quien hace el llamado</Label>
                <Input
                  id="commitment-issuer-name"
                  required
                  value={issuerName}
                  onChange={(e) => setIssuerName(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="commitment-text">
                Compromisos del trabajador (uno por línea — se numeran automáticamente)
              </Label>
              <Textarea
                id="commitment-text"
                rows={5}
                required
                value={commitmentsText}
                onChange={(e) => setCommitmentsText(e.target.value)}
                placeholder={"Ejemplo:\nCumplir el horario de trabajo establecido\nUsar correctamente los elementos de protección personal"}
              />
              {commitmentPreview.length > 0 && (
                <div className="rounded-md border border-module-border bg-module-soft p-3 text-sm">
                  <p className="mb-1 text-xs text-muted-foreground">Vista previa numerada:</p>
                  <ol className="list-inside list-decimal space-y-1">
                    {commitmentPreview.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="commitment-legal">Leyenda legal (editable)</Label>
              <Textarea
                id="commitment-legal"
                rows={5}
                required
                value={legalClause}
                onChange={(e) => setLegalClause(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Foto de los asistentes a la reunión (opcional)</Label>
              {photoPreview ? (
                <div className="relative w-fit">
                  <img
                    src={photoPreview}
                    alt="Foto de asistentes"
                    className="h-32 rounded-lg border border-module-border object-cover"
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
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-3 text-sm text-muted-foreground hover:bg-module-soft">
                  <Camera className="h-4 w-4 text-module" />
                  Tomar o subir foto
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={handlePhotoChange}
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Firma del trabajador</Label>
                <p className="text-xs text-muted-foreground">{employeeName}</p>
                <SignaturePad onChange={setEmployeeSignature} />
              </div>
              <div className="space-y-2">
                <Label>Firma de quien hace el llamado (empleador)</Label>
                <p className="text-xs text-muted-foreground">{issuerName || "—"}</p>
                <SignaturePad onChange={setEmployerSignature} />
              </div>
            </div>

            <div className="space-y-2 rounded-lg border border-module-border bg-module-soft p-3">
              <Label htmlFor="witness-name">Testigo (opcional)</Label>
              <Input
                id="witness-name"
                value={witnessName}
                onChange={(e) => setWitnessName(e.target.value)}
                placeholder="Nombre completo del testigo — déjalo vacío si no aplica"
              />
              {witnessName.trim() && (
                <div className="space-y-2">
                  <Label>Firma del testigo</Label>
                  <SignaturePad onChange={setWitnessSignature} />
                </div>
              )}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting} className="bg-module text-module-foreground hover:bg-module/90">
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <FileSignature className="h-4 w-4" />
                Guardar y descargar PDF
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface ViewModeBodyProps {
  existing: MemoCommitment;
  employeeName: string;
  jobPositionsMap: Map<string, string>;
  onDownload: (preview?: boolean) => void;
  downloading: boolean;
  onClose: () => void;
}

function ViewModeBody({ existing, employeeName, jobPositionsMap, onDownload, downloading, onClose }: ViewModeBodyProps) {
  const items = parseCommitments(existing.commitments_text);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Quien hace el llamado</p>
          <p className="font-medium">{existing.issuer_name}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Cargo del llamante</p>
          <p className="font-medium">
            {existing.issuer_job_position_id
              ? jobPositionsMap.get(existing.issuer_job_position_id) ?? "—"
              : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Fecha del compromiso</p>
          <p className="font-medium">
            {existing.created_at ? new Date(existing.created_at).toLocaleString("es-CO") : "—"}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Testigo</p>
          <p className="font-medium">{existing.witness_name ?? "—"}</p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Compromisos</p>
        <ol className="list-inside list-decimal space-y-1 rounded-md border border-module-border bg-module-soft p-3 text-sm">
          {items.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ol>
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Leyenda legal</p>
        <p className="whitespace-pre-wrap rounded-md border border-module-border bg-module-soft p-3 text-sm">
          {existing.legal_clause}
        </p>
      </div>

      {existing.attendees_photo_url && (
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Foto de asistentes</p>
          <img
            src={existing.attendees_photo_url}
            alt="Foto de asistentes"
            className="h-40 rounded-lg border border-module-border object-cover"
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SignatureBadge label="Trabajador" name={employeeName} signedAt={existing.employee_signed_at} hasSig={!!existing.employee_signature_data} />
        <SignatureBadge label="Empleador" name={existing.issuer_name} signedAt={existing.employer_signed_at} hasSig={!!existing.employer_signature_data} />
        {existing.witness_name && (
          <SignatureBadge label="Testigo" name={existing.witness_name} signedAt={existing.witness_signed_at} hasSig={!!existing.witness_signature_data} />
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onClose()}>
          Cerrar
        </Button>
        <Button
          type="button"
          onClick={() => onDownload()}
          disabled={downloading}
          className="bg-module text-module-foreground hover:bg-module/90"
        >
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Descargar / Imprimir PDF
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => onDownload(true)}
          disabled={downloading}
        >
          {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
          Ver
        </Button>
      </DialogFooter>
    </div>
  );
}

function SignatureBadge({
  label,
  name,
  signedAt,
  hasSig,
}: {
  label: string;
  name: string;
  signedAt: string | null;
  hasSig: boolean;
}) {
  return (
    <div className="rounded-md border border-module-border bg-module-soft p-2 text-xs">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-medium">{name}</p>
      {hasSig ? (
        <Badge variant="success" className="mt-1">
          Firmado
        </Badge>
      ) : (
        <Badge variant="secondary" className="mt-1">
          Sin firma
        </Badge>
      )}
      {signedAt && <p className="mt-1 text-muted-foreground">{new Date(signedAt).toLocaleString("es-CO")}</p>}
    </div>
  );
}
