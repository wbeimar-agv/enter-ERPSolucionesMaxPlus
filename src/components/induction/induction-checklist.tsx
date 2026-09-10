import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  INDUCTION_ANSWER_LABELS,
  type Employee,
  type InductionAnswerValue,
  type InductionGroup,
  type InductionQuestion,
  type InductionType,
} from "@/lib/types";
import { Check, X, CheckCircle2, Minus, Loader2, Save } from "lucide-react";

interface InductionChecklistProps {
  session: { id: string; induction_type_id: string; employee_id: string };
  employee: Employee;
  inductionType: InductionType;
  onComplete?: () => void;
}

const ANSWER_OPTIONS: { value: InductionAnswerValue; icon: typeof Check; color: string }[] = [
  { value: "si", icon: Check, color: "text-success" },
  { value: "no", icon: X, color: "text-destructive" },
  { value: "check", icon: CheckCircle2, color: "text-primary" },
  { value: "na", icon: Minus, color: "text-muted-foreground" },
];

export function InductionChecklist({ session, employee, inductionType, onComplete }: InductionChecklistProps) {
  const { companyProfile } = useCompanyProfile();
  const [questions, setQuestions] = useState<InductionQuestion[]>([]);
  const [groups, setGroups] = useState<InductionGroup[]>([]);
  const [answers, setAnswers] = useState<Record<string, InductionAnswerValue | undefined>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [qRes, aRes, gRes] = await Promise.all([
        supabase.from("induction_questions").select("*")
          .eq("induction_type_id", session.induction_type_id).eq("status", "activo")
          .order("group_name").order("sort_order"),
        supabase.from("induction_answers").select("question_id, answer").eq("session_id", session.id),
        supabase.from("induction_groups").select("*")
          .eq("induction_type_id", session.induction_type_id).eq("status", "activo")
          .order("sort_order"),
      ]);
      setQuestions(qRes.data ?? []);
      setGroups(gRes.data ?? []);
      const aMap: Record<string, InductionAnswerValue | undefined> = {};
      for (const a of aRes.data ?? []) aMap[a.question_id] = a.answer as InductionAnswerValue;
      setAnswers(aMap);
      setLoading(false);
    };
    load();
  }, [session.id, session.induction_type_id]);

  const grouped = questions.reduce<Record<string, InductionQuestion[]>>((acc, q) => {
    const g = q.group_name || "General";
    if (!acc[g]) acc[g] = [];
    acc[g].push(q);
    return acc;
  }, {});

  const groupsMap = new Map(groups.map((g) => [g.group_name, g]));

  const handleAnswer = async (questionId: string, answer: InductionAnswerValue) => {
    const newAnswer = answers[questionId] === answer ? undefined : answer;
    setAnswers((prev) => ({ ...prev, [questionId]: newAnswer }));
    await supabase.from("induction_answers").upsert(
      { session_id: session.id, question_id: questionId, answer: newAnswer || null },
      { onConflict: "session_id,question_id" }
    );
  };

  const handleComplete = async () => {
    setSaving(true);
    await supabase.from("induction_sessions")
      .update({ status: "completada", completed_at: new Date().toISOString() }).eq("id", session.id);
    setSaving(false);
    onComplete?.();
  };

  const answeredCount = Object.values(answers).filter(Boolean).length;

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="bg-primary p-4 text-primary-foreground">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold">{companyProfile?.legal_name ?? "Empresa"}</h2>
              {companyProfile?.nit && <p className="text-sm opacity-90">NIT: {companyProfile.nit}</p>}
            </div>
            {companyProfile?.logo_url && <img src={companyProfile.logo_url} alt="Logo" className="h-12 w-12 rounded object-contain bg-white/10" />}
          </div>
        </div>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><span className="text-muted-foreground">Tipo:</span> <span className="font-medium">{inductionType.name}</span></div>
            <div><span className="text-muted-foreground">Fecha:</span> <span className="font-medium">{new Date().toLocaleDateString("es-CO")}</span></div>
            <div><span className="text-muted-foreground">Empleado:</span> <span className="font-medium">{employee.full_name}</span></div>
            <div><span className="text-muted-foreground">Documento:</span> <span className="font-medium">{employee.document_id}</span></div>
          </div>
          {inductionType.description && <p className="mt-3 text-sm text-muted-foreground">{inductionType.description}</p>}
        </CardContent>
      </Card>

      {Object.entries(grouped).map(([groupName, qs]) => {
        const groupDesc = groupsMap.get(groupName)?.description;
        return (
        <Card key={groupName}>
          <CardContent className="p-4">
            <h3 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{groupName}</h3>
            {groupDesc && <p className="mb-3 text-sm text-muted-foreground">{groupDesc}</p>}
            <div className="mt-2 space-y-1">
              {qs.map((q, idx) => (
                <div key={q.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/50 p-2 hover:bg-muted/30">
                  <span className="flex-1 text-sm"><span className="mr-2 text-muted-foreground">{idx + 1}.</span>{q.question_text}</span>
                  <div className="flex gap-1">
                    {ANSWER_OPTIONS.map((opt) => {
                      const Icon = opt.icon;
                      const isActive = answers[q.id] === opt.value;
                      return (
                        <button key={opt.value} type="button" onClick={() => handleAnswer(q.id, opt.value)}
                          className={`flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
                            isActive ? `border-primary bg-primary/10 ${opt.color}` : "border-border hover:bg-muted"
                          }`} title={INDUCTION_ANSWER_LABELS[opt.value]}>
                          <Icon className="h-4 w-4" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        );
      })}

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">{answeredCount} de {questions.length} preguntas respondidas</p>
        <Button onClick={handleComplete} disabled={saving || answeredCount < questions.length}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Completar inducción
        </Button>
      </div>
    </div>
  );
}
