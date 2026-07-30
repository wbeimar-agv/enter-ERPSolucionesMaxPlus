import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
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
import { EvidenceCaptureField, type EvidenceValue } from "@/components/logbook/evidence-capture-field";
import { Loader2, BadgeCheck, RotateCcw } from "lucide-react";
import type { LogbookEntry, LogbookType } from "@/lib/types";

interface ValidateLogbookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: LogbookEntry | null;
  logbookType: LogbookType | null;
  onReviewed: () => void;
}

export function ValidateLogbookDialog({
  open,
  onOpenChange,
  entry,
  logbookType,
  onReviewed,
}: ValidateLogbookDialogProps) {
  const { profile } = useAuth();
  const [comments, setComments] = useState("");
  const [evidence, setEvidence] = useState<EvidenceValue | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setComments(entry?.supervisor_comments ?? "");
      setEvidence(null);
    }
  }, [open, entry?.id]);

  if (!entry || !logbookType) return null;

  const decide = async (status: "validada" | "pendiente") => {
    if (status === "pendiente" && !comments.trim()) {
      toast.error("Indica los ajustes que el responsable debe corregir");
      return;
    }
    setSubmitting(true);

    // Subir la evidencia de validación (foto/video) sólo al dar visto bueno.
    let validationEvidenceUrl: string | null = null;
    let validationEvidenceType: "foto" | "video" | null = null;
    if (status === "validada" && evidence) {
      const ext = evidence.file.name.split(".").pop() || (evidence.type === "video" ? "webm" : "jpg");
      const filePath = `${entry.id}-validation-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("logbook-evidence")
        .upload(filePath, evidence.file, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir la evidencia de validación", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("logbook-evidence").getPublicUrl(filePath);
      validationEvidenceUrl = publicUrlData.publicUrl;
      validationEvidenceType = evidence.type;
    }

    const now = new Date().toISOString();
    const payload =
      status === "validada"
        ? {
            status: "validada" as const,
            supervisor_comments: comments.trim() || null,
            validated_by: profile?.id ?? null,
            validated_at: now,
            ...(validationEvidenceUrl
              ? {
                  validation_evidence_url: validationEvidenceUrl,
                  validation_evidence_type: validationEvidenceType,
                }
              : {}),
          }
        : {
            status: "pendiente" as const,
            supervisor_comments: comments.trim(),
            validated_by: null as null,
            validated_at: null as null,
          };
    const { error } = await supabase.from("logbook_entries").update(payload).eq("id", entry.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la revisión", { description: error.message });
      return;
    }
    toast.success(status === "validada" ? "Bitácora validada" : "Se solicitó el ajuste al responsable");
    onOpenChange(false);
    onReviewed();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <BadgeCheck className="h-4 w-4 text-module" />
            Validar bitácora
          </DialogTitle>
          <DialogDescription>{entry.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {entry.resolution_description && (
            <div className="space-y-1 rounded-lg border border-module-border bg-module-soft p-3">
              <p className="text-xs font-medium uppercase text-muted-foreground">Solución reportada</p>
              <p className="whitespace-pre-wrap text-sm">{entry.resolution_description}</p>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="supervisor-comments">Comentarios del supervisor</Label>
            <Textarea
              id="supervisor-comments"
              rows={4}
              placeholder="Observaciones, ajustes solicitados o visto bueno..."
              value={comments}
              onChange={(e) => setComments(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Con "Dar visto bueno" la bitácora queda validada. Con "Solicitar ajuste" vuelve al
              responsable con tus comentarios visibles.
            </p>
          </div>
          <EvidenceCaptureField
            label="Evidencia de validación (opcional)"
            value={evidence}
            onChange={setEvidence}
          />
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            disabled={submitting}
            onClick={() => decide("pendiente")}
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
            Solicitar ajuste
          </Button>
          <Button type="button" disabled={submitting} onClick={() => decide("validada")}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
            Dar visto bueno
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
