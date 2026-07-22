import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2, ShieldCheck, CheckCircle2 } from "lucide-react";

interface QuestionOption {
  id: string;
  option_label: string;
  score: number;
}

interface SurveyQuestion {
  id: string;
  question_text: string;
  category: string | null;
  question_type: "opcion_unica" | "abierta";
}

interface PublicSurveyData {
  plan: { id: string; survey_completed_at: string | null };
  client: { name: string } | null;
  company: { legal_name: string | null } | null;
  loyaltyTypeName: string | null;
  questions: SurveyQuestion[];
  optionsByQuestion: Record<string, QuestionOption[]>;
}

const PublicSurveyAnswer = () => {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PublicSurveyData | null>(null);
  const [answers, setAnswers] = useState<Record<string, { option_id?: string; answer_text?: string }>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!token) return;
    supabase.functions
      .invoke("get-public-survey", { body: { token } })
      .then(({ data: res, error: fnError }) => {
        const payload = res as PublicSurveyData & { error?: string };
        if (fnError || payload?.error) {
          setError(payload?.error ?? fnError?.message ?? "No se pudo cargar la encuesta");
        } else {
          setData(payload);
        }
        setLoading(false);
      });
  }, [token]);

  const handleOptionChange = (questionId: string, optionId: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { option_id: optionId } }));
  };

  const handleTextChange = (questionId: string, text: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { answer_text: text } }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !data) return;
    const payloadAnswers = data.questions
      .map((q) => ({ question_id: q.id, ...answers[q.id] }))
      .filter((a) => a.option_id || (a.answer_text && a.answer_text.trim()));

    if (payloadAnswers.length === 0) {
      toast.error("Responde al menos una pregunta antes de enviar");
      return;
    }

    setSubmitting(true);
    try {
      const { data: res, error: fnError } = await supabase.functions.invoke("submit-public-survey", {
        body: { token, answers: payloadAnswers },
      });
      const payload = res as { error?: string; success?: boolean };
      if (fnError || payload?.error) {
        toast.error("No se pudo enviar la encuesta", { description: payload?.error ?? fnError?.message });
        return;
      }
      setSubmitted(true);
      toast.success("¡Gracias por responder la encuesta!");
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
        <p className="text-sm text-muted-foreground">{error ?? "No se encontró la encuesta solicitada."}</p>
      </div>
    );
  }

  const alreadyAnswered = submitted || !!data.plan.survey_completed_at;

  return (
    <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">
              {data.company?.legal_name || "Encuesta de percepción del servicio"}
            </p>
            <p className="text-xs text-muted-foreground">{data.loyaltyTypeName ?? "Encuesta de percepción"}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Hola {data.client?.name ?? ""}</CardTitle>
            <CardDescription>
              Tu opinión nos ayuda a mejorar el servicio. Por favor responde estas breves preguntas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {alreadyAnswered ? (
              <div className="flex items-center gap-2 rounded-md bg-success/10 px-3 py-2 text-sm text-success">
                <CheckCircle2 className="h-4 w-4" />
                Ya respondiste esta encuesta. ¡Gracias por tu participación!
              </div>
            ) : data.questions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No hay preguntas configuradas para esta encuesta.
              </p>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {data.questions.map((q) => (
                  <div key={q.id} className="space-y-2 rounded-lg border border-border p-3">
                    <Label>{q.question_text}</Label>
                    {q.question_type === "opcion_unica" ? (
                      <RadioGroup
                        value={answers[q.id]?.option_id ?? ""}
                        onValueChange={(v) => handleOptionChange(q.id, v)}
                        className="grid grid-cols-2 gap-2 sm:grid-cols-4"
                      >
                        {(data.optionsByQuestion[q.id] ?? []).map((opt) => (
                          <label
                            key={opt.id}
                            className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm hover:bg-accent has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                          >
                            <RadioGroupItem value={opt.id} />
                            <span>{opt.option_label}</span>
                          </label>
                        ))}
                      </RadioGroup>
                    ) : (
                      <Textarea
                        rows={3}
                        placeholder="Escribe tu respuesta..."
                        value={answers[q.id]?.answer_text ?? ""}
                        onChange={(e) => handleTextChange(q.id, e.target.value)}
                      />
                    )}
                  </div>
                ))}
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Enviar respuestas
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default PublicSurveyAnswer;
