import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Plus, Trash2, Loader2, Save, Paperclip, Image as ImageIcon, X } from "lucide-react";
import {
  SGSST_QUESTION_TYPE_LABELS,
  type SgsstQuestionType,
  type SgsstSurveyOption,
  type SgsstSurveyQuestion,
} from "@/lib/types";

interface OptionDraft {
  id?: string;
  option_label: string;
  option_value: string;
  _isNew?: boolean;
}
interface QuestionDraft {
  id?: string;
  question_text: string;
  question_type: SgsstQuestionType;
  required: boolean;
  attachment_url: string | null;
  attachment_name: string | null;
  sort_order: number;
  options: OptionDraft[];
  _isNew?: boolean;
}

interface SurveyQuestionEditorProps {
  surveyId: string;
  canManage: boolean;
}

const NONE = "none";

const isChoice = (t: SgsstQuestionType) => t === "opcion_unica" || t === "opcion_multiple";

export function SurveyQuestionEditor({ surveyId, canManage }: SurveyQuestionEditorProps) {
  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<QuestionDraft[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const qRes = await supabase
      .from("sgsst_survey_questions")
      .select("*")
      .eq("survey_id", surveyId)
      .order("sort_order");
    const qRows = (qRes.data ?? []) as SgsstSurveyQuestion[];
    let opts: SgsstSurveyOption[] = [];
    if (qRows.length > 0) {
      const oRes = await supabase
        .from("sgsst_survey_options")
        .select("*")
        .in("question_id", qRows.map((q) => q.id))
        .order("sort_order");
      opts = (oRes.data ?? []) as SgsstSurveyOption[];
    }
    const list: QuestionDraft[] = qRows.map((q) => ({
      id: q.id,
      question_text: q.question_text,
      question_type: q.question_type,
      required: q.required,
      attachment_url: q.attachment_url,
      attachment_name: q.attachment_name,
      sort_order: q.sort_order,
      options: opts
        .filter((o) => o.question_id === q.id)
        .map((o) => ({
          id: o.id,
          option_label: o.option_label,
          option_value: o.option_value != null ? String(o.option_value) : "",
        })),
    }));
    setQuestions(list);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surveyId]);

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      {
        question_text: "",
        question_type: "opcion_unica",
        required: false,
        attachment_url: null,
        attachment_name: null,
        sort_order: prev.length,
        options: [{ option_label: "", option_value: "1" }],
        _isNew: true,
      },
    ]);
  };

  const updateQuestion = (key: number, patch: Partial<QuestionDraft>) => {
    setQuestions((prev) => prev.map((q, i) => (i === key ? { ...q, ...patch } : q)));
  };

  const updateOption = (qKey: number, oKey: number, patch: Partial<OptionDraft>) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qKey
          ? { ...q, options: q.options.map((o, j) => (j === oKey ? { ...o, ...patch } : o)) }
          : q
      )
    );
  };

  const addOption = (qKey: number) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qKey ? { ...q, options: [...q.options, { option_label: "", option_value: String(q.options.length + 1) }] } : q
      )
    );
  };

  const removeOption = (qKey: number, oKey: number) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === qKey ? { ...q, options: q.options.filter((_, j) => j !== oKey) } : q))
    );
  };

  const removeQuestion = async (qKey: number) => {
    const q = questions[qKey];
    if (q.id) {
      const { error } = await supabase.from("sgsst_survey_questions").delete().eq("id", q.id);
      if (error) {
        toast.error("No se pudo eliminar la pregunta", { description: error.message });
        return;
      }
    }
    setQuestions((prev) => prev.filter((_, i) => i !== qKey));
    toast.success("Pregunta eliminada");
  };

  const uploadAttachment = async (qKey: number, file: File) => {
    const q = questions[qKey];
    setUploadingId(`${qKey}`);
    const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const path = `${surveyId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from("sgsst-attachments").upload(path, file, {
      upsert: true,
      contentType: file.type || "application/octet-stream",
    });
    setUploadingId(null);
    if (error) {
      toast.error("No se pudo subir el archivo", { description: error.message });
      return;
    }
    const url = supabase.storage.from("sgsst-attachments").getPublicUrl(path).data.publicUrl;
    updateQuestion(qKey, { attachment_url: url, attachment_name: file.name });
    toast.success("Archivo adjuntado (guarda la pregunta para confirmar)");
  };

  const saveQuestion = async (qKey: number) => {
    const q = questions[qKey];
    if (!q.question_text.trim()) {
      toast.error("Escribe el texto de la pregunta");
      return;
    }
    if (isChoice(q.question_type) && q.options.filter((o) => o.option_label.trim()).length === 0) {
      toast.error("Añade al menos una opción de respuesta");
      return;
    }
    setSavingId(`${qKey}`);
    const row = {
      survey_id: surveyId,
      question_text: q.question_text.trim(),
      question_type: q.question_type,
      required: q.required,
      attachment_url: q.attachment_url,
      attachment_name: q.attachment_name,
      sort_order: q.sort_order,
    };
    let questionId = q.id;
    try {
      if (q.id) {
        const { error } = await supabase.from("sgsst_survey_questions").update(row).eq("id", q.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("sgsst_survey_questions")
          .insert(row)
          .select()
          .single();
        if (error) throw error;
        questionId = data.id;
      }

      if (isChoice(q.question_type)) {
        // Snapshot existing option ids BEFORE any change, so we only delete
        // pre-existing options that were removed (not the ones we just inserted).
        const { data: existingOpts } = await supabase
          .from("sgsst_survey_options")
          .select("id")
          .eq("question_id", questionId);
        const existingIdsList = (existingOpts ?? []).map((o) => o.id);
        const keptIds = q.options.map((o) => o.id).filter(Boolean) as string[];

        for (const opt of q.options) {
          if (!opt.option_label.trim()) continue;
          const payload = {
            question_id: questionId,
            option_label: opt.option_label.trim(),
            option_value: opt.option_value ? Number(opt.option_value) : null,
            sort_order: q.options.indexOf(opt),
          };
          if (opt.id) {
            await supabase.from("sgsst_survey_options").update(payload).eq("id", opt.id);
          } else {
            await supabase.from("sgsst_survey_options").insert(payload);
          }
        }
        const toDelete = existingIdsList.filter((id) => !keptIds.includes(id));
        if (toDelete.length) {
          await supabase.from("sgsst_survey_options").delete().in("id", toDelete);
        }
      }
      toast.success("Pregunta guardada");
      await load();
    } catch (err) {
      toast.error("No se pudo guardar la pregunta", { description: String(err) });
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="flex justify-end">
          <Button size="sm" onClick={addQuestion}>
            <Plus className="h-4 w-4" />
            Añadir pregunta
          </Button>
        </div>
      )}
      {questions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No hay preguntas configuradas. {canManage ? "Añade la primera pregunta." : ""}
        </p>
      ) : (
        questions.map((q, qKey) => (
          <Card key={q.id ?? `new-${qKey}`}>
            <CardContent className="space-y-4 p-4">
              <div className="flex items-start gap-2">
                <Badge variant="secondary" className="mt-2 shrink-0">
                  {qKey + 1}
                </Badge>
                <Textarea
                  className="flex-1"
                  rows={2}
                  placeholder="Texto de la pregunta..."
                  value={q.question_text}
                  disabled={!canManage}
                  onChange={(e) => updateQuestion(qKey, { question_text: e.target.value })}
                />
              </div>

              <div className="flex flex-wrap items-end gap-4">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Tipo de respuesta</Label>
                  <Select
                    value={q.question_type}
                    disabled={!canManage}
                    onValueChange={(v) => {
                      const newType = v === NONE ? "opcion_unica" : (v as SgsstQuestionType);
                      updateQuestion(qKey, {
                        question_type: newType,
                        options: isChoice(newType) && q.options.length === 0 ? [{ option_label: "", option_value: "1" }] : q.options,
                      });
                    }}
                  >
                    <SelectTrigger className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sin definir</SelectItem>
                      {(Object.keys(SGSST_QUESTION_TYPE_LABELS) as SgsstQuestionType[]).map((t) => (
                        <SelectItem key={t} value={t}>
                          {SGSST_QUESTION_TYPE_LABELS[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={q.required}
                    disabled={!canManage}
                    onCheckedChange={(c) => updateQuestion(qKey, { required: !!c })}
                  />
                  Respuesta obligatoria
                </label>
              </div>

              {isChoice(q.question_type) && (
                <div className="space-y-2 rounded-md bg-muted/40 p-3">
                  <Label className="text-xs text-muted-foreground">Opciones de respuesta (con valor)</Label>
                  {q.options.map((opt, oKey) => (
                    <div key={opt.id ?? `new-opt-${oKey}`} className="flex items-center gap-2">
                      <Input
                        className="flex-1"
                        placeholder="Texto de la opción"
                        value={opt.option_label}
                        disabled={!canManage}
                        onChange={(e) => updateOption(qKey, oKey, { option_label: e.target.value })}
                      />
                      <div className="flex items-center gap-1">
                        <span className="text-xs text-muted-foreground">Valor</span>
                        <Input
                          className="h-8 w-24"
                          type="number"
                          step="any"
                          placeholder="0"
                          value={opt.option_value}
                          disabled={!canManage}
                          onChange={(e) => updateOption(qKey, oKey, { option_value: e.target.value })}
                        />
                      </div>
                      {canManage && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => removeOption(qKey, oKey)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                  {canManage && (
                    <Button type="button" size="sm" variant="outline" onClick={() => addOption(qKey)}>
                      <Plus className="h-3.5 w-3.5" />
                      Añadir opción
                    </Button>
                  )}
                </div>
              )}

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Imagen o documento adjunto</Label>
                {q.attachment_url ? (
                  <div className="flex items-center gap-2">
                    {q.attachment_url.match(/\.(png|jpe?g|gif|webp)$/i) ? (
                      <img
                        src={q.attachment_url}
                        alt="adjunto"
                        className="h-16 rounded-md border border-border object-cover"
                      />
                    ) : (
                      <a
                        href={q.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 text-sm text-primary hover:underline"
                      >
                        <Paperclip className="h-4 w-4" />
                        {q.attachment_name || "Ver documento"}
                      </a>
                    )}
                    {canManage && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => updateQuestion(qKey, { attachment_url: null, attachment_name: null })}
                      >
                        <X className="h-3.5 w-3.5" />
                        Quitar
                      </Button>
                    )}
                  </div>
                ) : canManage ? (
                  <label className="flex w-fit cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground hover:bg-accent">
                    {uploadingId === `${qKey}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                    Adjuntar imagen o documento
                    <input
                      type="file"
                      accept="image/*,.pdf,.doc,.docx"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadAttachment(qKey, f);
                      }}
                    />
                  </label>
                ) : null}
              </div>

              {canManage && (
                <div className="flex justify-end gap-2 border-t border-border/60 pt-2">
                  <Button type="button" size="sm" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => removeQuestion(qKey)}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar
                  </Button>
                  <Button type="button" size="sm" onClick={() => saveQuestion(qKey)} disabled={savingId === `${qKey}`}>
                    {savingId === `${qKey}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Guardar pregunta
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
