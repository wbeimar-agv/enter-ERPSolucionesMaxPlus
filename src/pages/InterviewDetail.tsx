import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { InterviewAnswerRow } from "@/components/interviews/interview-answer-row";
import { EmployeeContractFormDialog } from "@/components/employees/employee-contract-form-dialog";
import { generateInterviewReportPdf, runPdfAction } from "@/lib/pdf";
import {
  ArrowLeft,
  Loader2,
  CheckCircle2,
  Download,
  IdCard,
  Phone,
  Briefcase,
  CalendarDays,
  GraduationCap,
  Clock,
  Wallet,
  MapPin,
  UserCheck,
  Trash2,
  Eye,
} from "lucide-react";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_INTERVIEWS,
  INTERVIEW_STATUS_LABELS,
  EDUCATION_LEVEL_LABELS,
  type Interview,
  type InterviewAnswer,
  type InterviewQuestion,
  type InterviewQuestionOption,
  type EducationLevel,
  type Employee,
  type JobPosition,
  type Department,
  type City,
  type Neighborhood,
  type Profile,
} from "@/lib/types";

const InterviewDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [interview, setInterview] = useState<Interview | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [optionsByQuestion, setOptionsByQuestion] = useState<Record<string, InterviewQuestionOption[]>>({});
  const [answers, setAnswers] = useState<InterviewAnswer[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [completing, setCompleting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [createdEmployee, setCreatedEmployee] = useState<Employee | null>(null);
  const [contractFormOpen, setContractFormOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const canManage = profile ? CAN_MANAGE_INTERVIEWS.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const answersByQuestion = useMemo(() => new Map(answers.map((a) => [a.question_id, a])), [answers]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const departmentsMap = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  const citiesMap = useMemo(() => new Map(cities.map((c) => [c.id, c.name])), [cities]);
  const neighborhoodsMap = useMemo(() => new Map(neighborhoods.map((n) => [n.id, n.name])), [neighborhoods]);
  const profilesMap = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name])), [profiles]);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const [interviewRes, questionsRes, optionsRes, answersRes, jobPositionsRes, departmentsRes, citiesRes, neighborhoodsRes, profilesRes, jpServiceTypesRes] = await Promise.all([
      supabase.from("interviews").select("*").eq("id", id).maybeSingle(),
      supabase.from("interview_questions").select("*").eq("status", "activo").order("sort_order"),
      supabase.from("interview_question_options").select("*").order("sort_order"),
      supabase.from("interview_answers").select("*").eq("interview_id", id),
      supabase.from("job_positions").select("*"),
      supabase.from("departments").select("*"),
      supabase.from("cities").select("*"),
      supabase.from("neighborhoods").select("*"),
      supabase.from("profiles").select("*"),
      supabase.from("job_position_service_types").select("job_position_id, service_type_id"),
    ]);
    if (interviewRes.error || !interviewRes.data) {
      toast.error("No se pudo cargar la entrevista", { description: interviewRes.error?.message });
    } else {
      setInterview(interviewRes.data);
      setNotes(interviewRes.data.notes ?? "");
    }
    // Filtrar preguntas: solo las del tipo de entrevista seleccionado Y que
    // apliquen al tipo de servicio del cargo (service_type_id null = general).
    const jpId = (interviewRes.data as Interview | null)?.job_position_id ?? null;
    const interviewTypeId = (interviewRes.data as Interview | null)?.interview_type_id ?? null;
    const jpServiceTypeIds = jpId
      ? (jpServiceTypesRes.data ?? [])
          .filter((l: { job_position_id: string; service_type_id: string }) => l.job_position_id === jpId)
          .map((l: { job_position_id: string; service_type_id: string }) => l.service_type_id)
      : [];
    const allQuestions: InterviewQuestion[] = questionsRes.data ?? [];
    const filteredQuestions = allQuestions.filter((q) => {
      const typeMatch = interviewTypeId
        ? q.interview_type_id === interviewTypeId
        : !q.interview_type_id;
      if (!typeMatch) return false;
      const serviceMatch = jpServiceTypeIds.length > 0
        ? (!q.service_type_id || jpServiceTypeIds.includes(q.service_type_id))
        : !q.service_type_id;
      return serviceMatch;
    });
    setQuestions(filteredQuestions);
    const grouped: Record<string, InterviewQuestionOption[]> = {};
    for (const opt of optionsRes.data ?? []) {
      grouped[opt.question_id] = grouped[opt.question_id] || [];
      grouped[opt.question_id].push(opt);
    }
    setOptionsByQuestion(grouped);
    setAnswers(answersRes.data ?? []);
    setJobPositions(jobPositionsRes.data ?? []);
    setDepartments(departmentsRes.data ?? []);
    setCities(citiesRes.data ?? []);
    setNeighborhoods(neighborhoodsRes.data ?? []);
    setProfiles(profilesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const chartData = useMemo(
    () =>
      questions.map((q) => {
        const answer = answersByQuestion.get(q.id);
        const options = optionsByQuestion[q.id] ?? [];
        const maxScore = options.reduce((max, o) => Math.max(max, o.score), 0);
        const obtained = answer ? options.find((o) => o.id === answer.option_id)?.score ?? 0 : 0;
        return {
          question: q.question_text.length > 30 ? `${q.question_text.slice(0, 30)}…` : q.question_text,
          obtenido: obtained,
          maximo: maxScore,
        };
      }),
    [questions, answersByQuestion, optionsByQuestion]
  );

  const handleMarkCompleted = async () => {
    if (!interview) return;
    setCompleting(true);
    const { error } = await supabase.from("interviews").update({ status: "completada" }).eq("id", interview.id);
    setCompleting(false);
    if (error) {
      toast.error("No se pudo marcar como completada", { description: error.message });
      return;
    }
    toast.success("Entrevista marcada como completada");
    load();
  };

  const handleSaveNotes = async () => {
    if (!interview) return;
    setSavingNotes(true);
    const { error } = await supabase.from("interviews").update({ notes: notes || null }).eq("id", interview.id);
    setSavingNotes(false);
    if (error) {
      toast.error("No se pudieron guardar los comentarios", { description: error.message });
      return;
    }
    toast.success("Comentarios guardados");
    load();
  };

  const handleApprove = async () => {
    if (!interview || !profile) return;
    setApproving(true);
    try {
      let employeeId = interview.employee_id;
      const wasNewEmployee = !employeeId;

      if (!employeeId) {
        if (!interview.candidate_document) {
          toast.error("Completa el número de documento del candidato antes de aprobar");
          return;
        }
        const { data: newEmployee, error: employeeError } = await supabase
          .from("employees")
          .insert({
            full_name: interview.candidate_name,
            document_id: interview.candidate_document,
            phone: interview.candidate_phone,
            job_position_id: interview.job_position_id,
            base_salary: interview.salary_expectation,
            status: "activo",
          })
          .select()
          .single();

        if (employeeError || !newEmployee) {
          toast.error("No se pudo crear el empleado", { description: employeeError?.message });
          return;
        }
        employeeId = newEmployee.id;
        setCreatedEmployee(newEmployee);
      }

      const { error: approveError } = await supabase
        .from("interviews")
        .update({ employee_id: employeeId, approved_by: profile.id, approved_at: new Date().toISOString() })
        .eq("id", interview.id);

      if (approveError) {
        toast.error("No se pudo registrar la aprobación", { description: approveError.message });
        return;
      }

      toast.success("Entrevista aprobada");
      if (wasNewEmployee) {
        setContractFormOpen(true);
      } else {
        load();
      }
    } finally {
      setApproving(false);
    }
  };

  const handleDownloadPdf = async (preview = false) => {
    if (!interview) return;
    setGeneratingPdf(true);
    try {
      await runPdfAction(() => generateInterviewReportPdf({
        interview,
        questions,
        optionsByQuestion,
        answers,
        jobPositionsMap,
        departmentsMap,
        citiesMap,
        neighborhoodsMap,
        company: companyProfile,
      }), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDelete = async () => {
    if (!interview) return;
    setDeleting(true);
    const { error } = await supabase.from("interviews").delete().eq("id", interview.id);
    setDeleting(false);
    setDeleteConfirmOpen(false);
    if (error) {
      toast.error("No se pudo eliminar la entrevista", { description: error.message });
      return;
    }
    toast.success("Entrevista eliminada");
    navigate("/entrevistas");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!interview) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">No se encontró la entrevista solicitada.</div>
    );
  }

  const pct = interview.max_possible_score > 0 ? (interview.total_score / interview.max_possible_score) * 100 : 0;
  const answeredCount = answers.length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/entrevistas")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a entrevistas
        </Button>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf()} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Descargar PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(true)} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
          {canManage && interview.status === "en_progreso" && (
            <Button
              size="sm"
              onClick={handleMarkCompleted}
              disabled={completing || answeredCount < questions.length}
            >
              {completing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
              Marcar como completada
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteConfirmOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Eliminar
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="font-display text-2xl">{interview.candidate_name}</CardTitle>
            <CardDescription>Entrevista / evaluación</CardDescription>
          </div>
          <Badge variant={interview.status === "completada" ? "success" : "warning"} className="w-fit">
            {INTERVIEW_STATUS_LABELS[interview.status]}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IdCard className="h-4 w-4" /> {interview.candidate_document || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> {interview.candidate_phone || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Briefcase className="h-4 w-4" />{" "}
            {(interview.job_position_id && jobPositionsMap.get(interview.job_position_id)) ||
              interview.position_applied ||
              "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4" /> {interview.interview_date}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <GraduationCap className="h-4 w-4" />{" "}
            {interview.education_level
              ? EDUCATION_LEVEL_LABELS[interview.education_level as EducationLevel] ?? interview.education_level
              : "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4" />{" "}
            {interview.experience_years != null ? `${interview.experience_years} años de experiencia` : "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Wallet className="h-4 w-4" />{" "}
            {interview.salary_expectation != null
              ? `$ ${interview.salary_expectation.toLocaleString("es-CO")} COP`
              : "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" />{" "}
            {[
              interview.residence_neighborhood_id ? neighborhoodsMap.get(interview.residence_neighborhood_id) : null,
              interview.residence_city_id ? citiesMap.get(interview.residence_city_id) : null,
              interview.residence_department_id ? departmentsMap.get(interview.residence_department_id) : null,
            ]
              .filter(Boolean)
              .join(", ") || "—"}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resultado</CardTitle>
          <CardDescription>
            {answeredCount} de {questions.length} preguntas respondidas
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <Progress value={pct} className="h-3 flex-1" />
            <span className="whitespace-nowrap text-sm font-medium text-foreground">
              {interview.total_score} / {interview.max_possible_score} ({Math.round(pct)}%)
            </span>
          </div>
          {chartData.length > 0 && (
            <ChartContainer
              config={{
                obtenido: { label: "Puntaje obtenido", color: "hsl(var(--primary))" },
                maximo: { label: "Puntaje máximo", color: "hsl(var(--muted-foreground))" },
              }}
              className="h-72 w-full"
            >
              <BarChart data={chartData} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                <XAxis type="number" allowDecimals={false} />
                <YAxis type="category" dataKey="question" width={160} tick={{ fontSize: 11 }} />
                <Tooltip content={<ChartTooltipContent />} />
                <Bar dataKey="maximo" fill="var(--color-maximo)" radius={4} opacity={0.3} />
                <Bar dataKey="obtenido" fill="var(--color-obtenido)" radius={4} />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Comentarios del entrevistador</CardTitle>
          <CardDescription>Observaciones y recomendación general sobre el candidato.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            rows={4}
            placeholder="Escribe aquí tus comentarios o recomendación..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={!canManage}
          />
          {canManage && (
            <div className="flex justify-end">
              <Button size="sm" variant="outline" onClick={handleSaveNotes} disabled={savingNotes}>
                {savingNotes && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar comentarios
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Aprobación</CardTitle>
          <CardDescription>
            Al aprobar, el candidato queda registrado como empleado para continuar con el proceso contractual.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {interview.approved_at ? (
            <div className="flex items-center gap-2">
              <Badge variant="success">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Aprobada
              </Badge>
              <span className="text-sm text-muted-foreground">
                por {interview.approved_by ? profilesMap.get(interview.approved_by) ?? "—" : "—"} el{" "}
                {new Date(interview.approved_at).toLocaleString("es-CO")}
              </span>
            </div>
          ) : canManage && interview.status === "completada" ? (
            <Button onClick={handleApprove} disabled={approving}>
              {approving ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserCheck className="h-4 w-4" />}
              Aprobar entrevista
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              Completa todas las preguntas para poder aprobar esta entrevista.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-foreground">Preguntas</h2>
        {questions.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No hay preguntas activas configuradas. Ve a Tablas Maestras → Preguntas de entrevista.
          </p>
        ) : (
          questions.map((q) => (
            <InterviewAnswerRow
              key={q.id}
              interviewId={interview.id}
              question={q}
              options={optionsByQuestion[q.id] ?? []}
              existingAnswer={answersByQuestion.get(q.id)}
              onSaved={load}
            />
          ))
        )}
      </div>

      <EmployeeContractFormDialog
        open={contractFormOpen}
        onOpenChange={(open) => {
          setContractFormOpen(open);
          if (!open && createdEmployee) {
            navigate(`/empleados/${createdEmployee.id}`);
          }
        }}
        employee={createdEmployee}
        defaultPositionTitle={
          createdEmployee?.job_position_id ? jobPositionsMap.get(createdEmployee.job_position_id) : undefined
        }
        onSaved={load}
      />

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar entrevista?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la entrevista de "{interview.candidate_name}" junto con todas sus respuestas. Esta
              acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default InterviewDetail;
