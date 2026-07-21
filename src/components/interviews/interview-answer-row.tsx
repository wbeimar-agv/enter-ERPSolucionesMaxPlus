import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Camera, X, CheckCircle2 } from "lucide-react";
import type { InterviewAnswer, InterviewQuestion, InterviewQuestionOption } from "@/lib/types";

interface InterviewAnswerRowProps {
  interviewId: string;
  question: InterviewQuestion;
  options: InterviewQuestionOption[];
  existingAnswer?: InterviewAnswer;
  onSaved: () => void;
}

export function InterviewAnswerRow({
  interviewId,
  question,
  options,
  existingAnswer,
  onSaved,
}: InterviewAnswerRowProps) {
  const [selectedOptionId, setSelectedOptionId] = useState(existingAnswer?.option_id ?? "");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(existingAnswer?.evidence_url ?? null);
  const [saving, setSaving] = useState(false);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    if (selectedOptionId) {
      // Re-save immediately so the evidence is attached to the already-chosen answer.
      handleSave(selectedOptionId, file);
    }
  };

  const handleSave = async (optionId: string, fileOverride?: File) => {
    setSelectedOptionId(optionId);
    setSaving(true);

    const fileToUpload = fileOverride ?? photoFile;
    let evidenceUrl = existingAnswer?.evidence_url ?? null;
    if (fileToUpload) {
      const ext = (fileToUpload.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `${interviewId}-${question.id}-${Date.now()}.${ext || "jpg"}`;
      const { error: uploadError } = await supabase.storage
        .from("interview-evidence")
        .upload(path, fileToUpload, { upsert: true });
      if (uploadError) {
        setSaving(false);
        toast.error("No se pudo subir la imagen de evidencia", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("interview-evidence").getPublicUrl(path);
      evidenceUrl = publicUrlData.publicUrl;
    }

    const { error } = await supabase.from("interview_answers").upsert(
      {
        interview_id: interviewId,
        question_id: question.id,
        option_id: optionId,
        evidence_url: evidenceUrl,
      },
      { onConflict: "interview_id,question_id" }
    );

    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar la respuesta", { description: error.message });
      return;
    }
    onSaved();
  };

  const answered = !!existingAnswer;

  return (
    <Card className={answered ? "border-success/40" : undefined}>
      <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
        <CardTitle className="text-sm font-medium">
          {question.question_text}
          {question.category && (
            <span className="ml-2 text-xs font-normal text-muted-foreground">({question.category})</span>
          )}
        </CardTitle>
        {answered && (
          <Badge variant="success">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Respondida
          </Badge>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        <RadioGroup
          value={selectedOptionId}
          onValueChange={handleSave}
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
        >
          {options.map((opt) => (
            <label
              key={opt.id}
              className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm hover:bg-accent has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
            >
              <RadioGroupItem value={opt.id} disabled={saving} />
              <span className="flex-1">{opt.option_label}</span>
              <span className="text-xs text-muted-foreground">({opt.score})</span>
            </label>
          ))}
        </RadioGroup>

        <div className="flex items-center gap-3">
          {photoPreview ? (
            <div className="relative w-fit">
              <img src={photoPreview} alt="Evidencia" className="h-16 w-16 rounded-md border border-border object-cover" />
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
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 py-1.5 text-xs text-muted-foreground hover:bg-accent">
              <Camera className="h-3.5 w-3.5" />
              Adjuntar imagen de evidencia
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
            </label>
          )}
          {saving && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
      </CardContent>
    </Card>
  );
}
