import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Loader2, ShieldCheck, CheckCircle2, FileText, ArrowRight } from "lucide-react";

interface QuestionOption {
  id: string;
  option_label: string;
  option_value: number | null;
  question_id: string;
}
interface SurveyQuestion {
  id: string;
  question_text: string;
  question_type: "opcion_unica" | "opcion_multiple" | "abierta";
  attachment_url: string | null;
  attachment_name: string | null;
  required: boolean;
}

interface SurveyData {
  alreadyAnswered?: boolean;
  needsIdentifier?: boolean;
  surveyTitle?: string;
  surveyDescription?: string | null;
  audience?: "empleado" | "cliente";
  respondentName?: string;
  submittedAt?: string | null;
  questions?: SurveyQuestion[];
  optionsByQuestion?: Record<string, QuestionOption[]>;
}

interface AnswerPayload {
  question_id: string;
  option_id?: string;
  answer_text?: string;
}

const PublicSGSTSurveyAnswer = () => {
  const { token, shareToken } = useParams<{ token: string; shareToken: string }>();
  const linkToken = shareToken ?? token;
  const [loading, setLoading] = useState(true);
  const [gate, setGate] = useState<{ audience: "empleado" | "cliente"; title: string; shared?: boolean } | null>(null);
  const [identifier, setIdentifier] = useState("");
  const [survey, setSurvey] = useState<SurveyData | null>(null);
  const [answers, setAnswers] = useState<Record<string, AnswerPayload[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!linkToken) return;
    const body = shareToken ? { shareToken } : { token: linkToken };
    supabase.functions
      .invoke("get-public-sgsst-survey", { body })
      .then(({ data: res, error: fnError }) => {
        const payload = res as SurveyData & { error?: string };
        if (fnError || payload?.error) {
          toast.error(payload?.error ?? fnError?.message ?? "No se pudo cargar la encuesta");
          setLoading(false);
          return;
        }
        if (payload.alreadyAnswered) {
          setSurvey(payload);
          setDone(true);
          setLoading(false);
          return;
        }
        if (payload.needsIdentifier) {
          setGate({ audience: payload.audience ?? "empleado", title: payload.surveyTitle ?? "Encuesta", shared: !!(payload as { shared?: boolean }).shared });
          setLoading(false);
          return;
        }
        setSurvey(payload);
        setLoading(false);
      });
  }, [linkToken, shareToken]);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkToken || !identifier.trim()) return;
    setLoading(true);
    const body = shareToken
      ? { shareToken, identifier: identifier.trim() }
      : { token: linkToken, identifier: identifier.trim() };
    const { data: res, error: fnError } = await supabase.functions.invoke("get-public-sgsst-survey", {
      body,
    });
    const payload = res as SurveyData & { error?: string };
    if (fnError || payload?.error) {
      toast.error(payload?.error ?? fnError?.message ?? "No se pudo validar la identificación");
      setLoading(false);
      return;
    }
    setSurvey(payload);
    setGate(null);
    setLoading(false);
  };

  const toggleSingle = (qId: string, optId: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: [{ question_id: qId, option_id: optId }] }));
  };
  const toggleMulti = (qId: string, optId: string, checked: boolean) => {
    setAnswers((prev) => {
      const cur = prev[qId] ?? [];
      const exists = cur.some((a) => a.option_id === optId);
      const next = checked
        ? [...cur, { question_id: qId, option_id: optId }]
        : cur.filter((a) => a.option_id !== optId);
      return { ...prev, [qId]: next };
    });
  };
  const setText = (qId: string, text: string) => {
    setAnswers((prev) => ({ ...prev, [qId]: [{ question_id: qId, answer_text: text }] }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkToken || !survey?.questions) return;
    const rows: AnswerPayload[] = [];
    for (const q of survey.questions) {
      const a = answers[q.id] ?? [];
      if (q.required && a.length === 0) {
        toast.error(`La pregunta "${q.question_text.slice(0, 40)}..." es obligatoria`);
        return;
      }
      rows.push(...a);
    }
    if (rows.length === 0) {
      toast.error("Responde al menos una pregunta antes de enviar");
      return;
    }
    setSubmitting(true);
    try {
      const body = shareToken
        ? { shareToken, identifier: identifier.trim(), answers: rows }
        : { token: linkToken, identifier: identifier.trim(), answers: rows };
      const { data: res, error: fnError } = await supabase.functions.invoke("submit-public-sgsst-survey", {
        body,
      });
      const payload = res as { error?: string; success?: boolean };
      if (fnError || payload?.error) {
        toast.error("No se pudo enviar la encuesta", { description: payload?.error ?? fnError?.message });
        return;
      }
      setDone(true);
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

  if (done || survey?.alreadyAnswered) {
    return (
      <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
        <div className="mx-auto max-w-2xl">
          <Card>
            <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
              <CheckCircle2 className="h-12 w-12 text-primary" />
              <div>
                <p className="font-display text-lg font-semibold text-foreground">Encuesta respondida</p>
                <p className="text-sm text-muted-foreground">
                  {survey?.respondentName ? `${survey.respondentName} · ` : ""}
                  {survey?.submittedAt ? new Date(survey.submittedAt).toLocaleString("es-CO") : ""}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Ya registraste tus respuestas. Si crees que es un error, contacta a la empresa.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (gate) {
    const label = gate.audience === "cliente" ? "NIT" : "Número de documento";
    return (
      <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
        <div className="mx-auto max-w-2xl space-y-6">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="font-display text-sm font-semibold text-foreground">{gate.title}</p>
              <p className="text-xs text-muted-foreground">Encuesta SGSST</p>
            </div>
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Validación de identidad</CardTitle>
              <CardDescription>
                {gate.shared
                  ? `Ingresa tu ${label.toLowerCase()} para validar tu identidad y responder la encuesta.`
                  : `Ingresa tu ${label.toLowerCase()} para confirmar que eres el destinatario de este enlace.`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleContinue} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="identifier">{label}</Label>
                  <Input
                    id="identifier"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={`Ingresa tu ${label.toLowerCase()}`}
                  />
                </div>
                <Button type="submit" className="w-full">
                  Continuar
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!survey) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-background px-4 text-center">
        <p className="text-sm text-muted-foreground">No se encontró la encuesta solicitada.</p>
      </div>
    );
  }

  const questions = survey.questions ?? [];

  return (
    <div className="min-h-screen w-full bg-muted/30 px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-display text-sm font-semibold text-foreground">
              {survey.surveyTitle ?? "Encuesta SGSST"}
            </p>
            <p className="text-xs text-muted-foreground">Hola, {survey.respondentName ?? ""}</p>
          </div>
        </div>

        {survey.surveyDescription && (
          <Card>
            <CardContent className="text-sm text-muted-foreground p-4">{survey.surveyDescription}</CardContent>
          </Card>
        )}

        {questions.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Esta encuesta no tiene preguntas configuradas.
            </CardContent>
          </Card>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {questions.map((q, idx) => {
              const opts = survey.optionsByQuestion?.[q.id] ?? [];
              return (
                <Card key={q.id}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <Label className="text-sm font-medium">
                        {idx + 1}. {q.question_text}
                        {q.required && <span className="text-destructive"> *</span>}
                      </Label>
                      {q.attachment_url && (
                        <a
                          href={q.attachment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex shrink-0 items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Ver adjunto
                        </a>
                      )}
                    </div>
                    {q.attachment_url && q.attachment_url.match(/\.(png|jpe?g|gif|webp)$/i) && (
                      <img
                        src={q.attachment_url}
                        alt="adjunto"
                        className="max-h-48 rounded-md border border-border object-contain"
                      />
                    )}
                    {q.question_type === "opcion_unica" && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {opts.map((opt) => {
                          const checked = answers[q.id]?.some((a) => a.option_id === opt.id);
                          return (
                            <label
                              key={opt.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm hover:bg-accent has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                            >
                              <Checkbox checked={!!checked} onCheckedChange={(c) => c && toggleSingle(q.id, opt.id)} />
                              <span className="flex-1">{opt.option_label}</span>
                              {opt.option_value != null && (
                                <Badge variant="secondary" className="text-[10px]">
                                  {opt.option_value}
                                </Badge>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {q.question_type === "opcion_multiple" && (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {opts.map((opt) => {
                          const checked = answers[q.id]?.some((a) => a.option_id === opt.id);
                          return (
                            <label
                              key={opt.id}
                              className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm hover:bg-accent has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
                            >
                              <Checkbox
                                checked={!!checked}
                                onCheckedChange={(c) => toggleMulti(q.id, opt.id, !!c)}
                              />
                              <span className="flex-1">{opt.option_label}</span>
                              {opt.option_value != null && (
                                <Badge variant="secondary" className="text-[10px]">
                                  {opt.option_value}
                                </Badge>
                              )}
                            </label>
                          );
                        })}
                      </div>
                    )}
                    {q.question_type === "abierta" && (
                      <Textarea
                        rows={3}
                        placeholder="Escribe tu respuesta..."
                        value={answers[q.id]?.[0]?.answer_text ?? ""}
                        onChange={(e) => setText(q.id, e.target.value)}
                      />
                    )}
                  </CardContent>
                </Card>
              );
            })}
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Enviar respuestas
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};

export default PublicSGSTSurveyAnswer;
