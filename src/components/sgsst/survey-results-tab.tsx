import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, Download, FileDown, BarChart3, FileText, Eye } from "lucide-react";
import { exportSgsstSurveyExcel } from "@/lib/excel";
import { generateSgsstSurveyReportPdf, runPdfAction } from "@/lib/pdf";
import {
  SGSST_QUESTION_TYPE_LABELS,
  type SgsstSurvey,
  type SgsstSurveyAnswer,
  type SgsstSurveyOption,
  type SgsstSurveyQuestion,
} from "@/lib/types";

interface SurveyResultsTabProps {
  survey: SgsstSurvey;
}

export function SurveyResultsTab({ survey }: SurveyResultsTabProps) {
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [questions, setQuestions] = useState<SgsstSurveyQuestion[]>([]);
  const [optionsByQuestion, setOptionsByQuestion] = useState<Record<string, SgsstSurveyOption[]>>({});
  const [answers, setAnswers] = useState<SgsstSurveyAnswer[]>([]);
  const [respondentCount, setRespondentCount] = useState(0);
  const [respondents, setRespondents] = useState<{ id: string; respondent_name: string; identifier: string; submitted_at: string | null }[]>([]);
  const [busy, setBusy] = useState<"excel" | "pdf" | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [qRes, aRes, rRes] = await Promise.all([
        supabase.from("sgsst_survey_questions").select("*").eq("survey_id", survey.id).order("sort_order"),
        supabase.from("sgsst_survey_answers").select("*").eq("survey_id", survey.id),
        supabase.from("sgsst_survey_respondents").select("id, link_disabled, respondent_name, identifier, submitted_at").eq("survey_id", survey.id),
      ]);
      const qRows = (qRes.data ?? []) as SgsstSurveyQuestion[];
      setQuestions(qRows);
      setAnswers((aRes.data ?? []) as SgsstSurveyAnswer[]);
      const rRows = (rRes.data ?? []) as { id: string; link_disabled: boolean; respondent_name: string; identifier: string; submitted_at: string | null }[];
      setRespondentCount(rRows.filter((r) => r.link_disabled).length);
      setRespondents(rRows.map((r) => ({ id: r.id, respondent_name: r.respondent_name, identifier: r.identifier, submitted_at: r.submitted_at })));
      if (qRows.length > 0) {
        const oRes = await supabase
          .from("sgsst_survey_options")
          .select("*")
          .in("question_id", qRows.map((q) => q.id))
          .order("sort_order");
        const grouped: Record<string, SgsstSurveyOption[]> = {};
        for (const o of (oRes.data ?? []) as SgsstSurveyOption[]) {
          (grouped[o.question_id] = grouped[o.question_id] || []).push(o);
        }
        setOptionsByQuestion(grouped);
      }
      setLoading(false);
    })();
  }, [survey.id]);

  const handleExcel = async () => {
    setBusy("excel");
    try {
      await exportSgsstSurveyExcel(survey, questions, optionsByQuestion, answers, respondentCount, companyProfile, respondents);
    } catch (err) {
      toast.error("No se pudo exportar el Excel", { description: String(err) });
    } finally {
      setBusy(null);
    }
  };

  const handlePdf = async (preview = false) => {
    setBusy("pdf");
    try {
      await runPdfAction(() => generateSgsstSurveyReportPdf(survey, questions, optionsByQuestion, answers, respondentCount, companyProfile), preview);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: String(err) });
    } finally {
      setBusy(null);
    }
  };

  const answersForQuestion = useMemo(() => {
    const map = new Map<string, SgsstSurveyAnswer[]>();
    for (const a of answers) {
      const list = map.get(a.question_id) ?? [];
      list.push(a);
      map.set(a.question_id, list);
    }
    return map;
  }, [answers]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
        <div className="flex items-center gap-2 text-sm">
          <BarChart3 className="h-4 w-4 text-muted-foreground" />
          <span>Destinatarios respondidos: {respondentCount}</span>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={handleExcel} disabled={busy !== null || questions.length === 0}>
            {busy === "excel" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Exportar Excel
          </Button>
          <Button size="sm" variant="outline" onClick={() => handlePdf()} disabled={busy !== null || questions.length === 0}>
            {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
            Generar PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => handlePdf(true)} disabled={busy !== null || questions.length === 0}>
            {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
        </div>
      </div>

      {questions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Esta encuesta no tiene preguntas configuradas.
        </p>
      ) : (
        questions.map((q, idx) => {
          const qAnswers = answersForQuestion.get(q.id) ?? [];
          const opts = optionsByQuestion[q.id] ?? [];
          const total = qAnswers.length;
          return (
            <Card key={q.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm font-medium">
                    {idx + 1}. {q.question_text}
                  </CardTitle>
                  <Badge variant="secondary">
                    {SGSST_QUESTION_TYPE_LABELS[q.question_type]} · {total} respuesta(s)
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                {q.attachment_url && (
                  <div className="mb-3">
                    {q.attachment_url.match(/\.(png|jpe?g|gif|webp)$/i) ? (
                      <img
                        src={q.attachment_url}
                        alt="adjunto"
                        className="max-h-40 rounded-md border border-border object-contain"
                      />
                    ) : (
                      <a
                        href={q.attachment_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                      >
                        <FileText className="h-4 w-4" />
                        {q.attachment_name || "Ver documento adjunto"}
                      </a>
                    )}
                  </div>
                )}
                {q.question_type === "abierta" ? (
                  qAnswers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Sin respuestas.</p>
                  ) : (
                    <ul className="space-y-1 text-sm text-muted-foreground">
                      {qAnswers.map((a) => (
                        <li key={a.id} className="rounded-md bg-muted/40 px-2 py-1">
                          {a.answer_text || "—"}
                        </li>
                      ))}
                    </ul>
                  )
                ) : opts.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin opciones configuradas.</p>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Opción</TableHead>
                        <TableHead className="w-24">Valor</TableHead>
                        <TableHead className="w-28">Respuestas</TableHead>
                        <TableHead className="w-40">%</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {opts.map((opt) => {
                        const count = qAnswers.filter((a) => a.option_id === opt.id).length;
                        const pct = total ? Math.round((count / total) * 100) : 0;
                        return (
                          <TableRow key={opt.id}>
                            <TableCell className="font-medium">{opt.option_label}</TableCell>
                            <TableCell className="text-sm text-muted-foreground">
                              {opt.option_value != null ? opt.option_value : "—"}
                            </TableCell>
                            <TableCell className="text-sm">{count}</TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className="h-2 flex-1 rounded-full bg-muted">
                                  <div
                                    className="h-2 rounded-full bg-primary"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span className="w-10 text-right text-xs text-muted-foreground">{pct}%</span>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}
