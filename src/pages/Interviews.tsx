import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InterviewFormDialog } from "@/components/interviews/interview-form-dialog";
import { exportToExcel } from "@/lib/excel";
import { generateInterviewsBatchPdf, runPdfAction } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_INTERVIEWS,
  INTERVIEW_STATUS_LABELS,
  EDUCATION_LEVEL_LABELS,
  type EducationLevel,
  type Interview,
  type InterviewAnswer,
  type InterviewQuestion,
  type InterviewQuestionOption,
  type JobPosition,
  type Department,
  type City,
  type Neighborhood,
  type Profile,
} from "@/lib/types";
import { Loader2, Plus, Download, Printer, ClipboardCheck, Trash2, Eye } from "lucide-react";

const Interviews = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const navigate = useNavigate();
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [interviewers, setInterviewers] = useState<Profile[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Interview | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_INTERVIEWS.includes(profile.role) : false);
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const interviewersMap = useMemo(() => new Map(interviewers.map((p) => [p.id, p.full_name])), [interviewers]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const departmentsMap = useMemo(() => new Map(departments.map((d) => [d.id, d.name])), [departments]);
  const citiesMap = useMemo(() => new Map(cities.map((c) => [c.id, c.name])), [cities]);
  const neighborhoodsMap = useMemo(() => new Map(neighborhoods.map((n) => [n.id, n.name])), [neighborhoods]);

  const fetchData = async () => {
    setLoading(true);
    const [interviewsRes, profilesRes, jobPositionsRes, departmentsRes, citiesRes, neighborhoodsRes] = await Promise.all([
      supabase.from("interviews").select("*").order("interview_date", { ascending: false }),
      supabase.from("profiles").select("*"),
      supabase.from("job_positions").select("*"),
      supabase.from("departments").select("*"),
      supabase.from("cities").select("*"),
      supabase.from("neighborhoods").select("*"),
    ]);
    if (interviewsRes.error) {
      toast.error("No se pudieron cargar las entrevistas", { description: interviewsRes.error.message });
    } else {
      setInterviews(interviewsRes.data ?? []);
    }
    setInterviewers(profilesRes.data ?? []);
    setJobPositions(jobPositionsRes.data ?? []);
    setDepartments(departmentsRes.data ?? []);
    setCities(citiesRes.data ?? []);
    setNeighborhoods(neighborhoodsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const positionLabel = (i: Interview) =>
    (i.job_position_id && jobPositionsMap.get(i.job_position_id)) || i.position_applied || "";

  const residenceLabel = (i: Interview) =>
    [
      i.residence_neighborhood_id ? neighborhoodsMap.get(i.residence_neighborhood_id) : null,
      i.residence_city_id ? citiesMap.get(i.residence_city_id) : null,
      i.residence_department_id ? departmentsMap.get(i.residence_department_id) : null,
    ]
      .filter(Boolean)
      .join(", ");

  const handleExport = () => {
    const rows = interviews.map((i) => ({
      candidato: i.candidate_name,
      documento: i.candidate_document ?? "",
      cargo_aspirado: positionLabel(i),
      fecha: i.interview_date,
      entrevistador: i.interviewer_id ? interviewersMap.get(i.interviewer_id) ?? "" : "",
      experiencia_anios: i.experience_years ?? "",
      nivel_educativo: i.education_level
        ? EDUCATION_LEVEL_LABELS[i.education_level as EducationLevel] ?? i.education_level
        : "",
      aspiracion_salarial: i.salary_expectation ?? "",
      departamento: i.residence_department_id ? departmentsMap.get(i.residence_department_id) ?? "" : "",
      ciudad: i.residence_city_id ? citiesMap.get(i.residence_city_id) ?? "" : "",
      barrio: i.residence_neighborhood_id ? neighborhoodsMap.get(i.residence_neighborhood_id) ?? "" : "",
      puntaje: i.total_score,
      puntaje_maximo: i.max_possible_score,
      porcentaje: i.max_possible_score > 0 ? `${Math.round((i.total_score / i.max_possible_score) * 100)}%` : "0%",
      estado: INTERVIEW_STATUS_LABELS[i.status],
    }));
    exportToExcel(
      "Entrevistas",
      [
        { header: "Candidato", key: "candidato", width: 26 },
        { header: "Documento", key: "documento", width: 16 },
        { header: "Cargo aspirado", key: "cargo_aspirado", width: 20 },
        { header: "Fecha", key: "fecha", width: 14 },
        { header: "Entrevistador", key: "entrevistador", width: 22 },
        { header: "Años de experiencia", key: "experiencia_anios", width: 16 },
        { header: "Nivel educativo", key: "nivel_educativo", width: 16 },
        { header: "Aspiración salarial", key: "aspiracion_salarial", width: 18 },
        { header: "Departamento", key: "departamento", width: 18 },
        { header: "Ciudad", key: "ciudad", width: 18 },
        { header: "Barrio", key: "barrio", width: 18 },
        { header: "Puntaje", key: "puntaje", width: 12 },
        { header: "Puntaje máximo", key: "puntaje_maximo", width: 14 },
        { header: "Porcentaje", key: "porcentaje", width: 12 },
        { header: "Estado", key: "estado", width: 14 },
      ],
      rows,
      "entrevistas",
      companyProfile
    );
  };

  const handlePrintAll = async (preview = false) => {
    if (interviews.length === 0) return;
    setGeneratingPdf(true);
    try {
      const ids = interviews.map((i) => i.id);
      const jobPositionIds = Array.from(new Set(interviews.map((i) => i.job_position_id).filter((x): x is string => !!x)));
      const [questionsRes, optionsRes, answersRes, jpServiceTypesRes] = await Promise.all([
        supabase.from("interview_questions").select("*").eq("status", "activo").order("sort_order"),
        supabase.from("interview_question_options").select("*").order("sort_order"),
        supabase.from("interview_answers").select("*").in("interview_id", ids),
        jobPositionIds.length > 0
          ? supabase.from("job_position_service_types").select("job_position_id, service_type_id").in("job_position_id", jobPositionIds)
          : Promise.resolve({ data: [], error: null }),
      ]);
      const allQuestions: InterviewQuestion[] = questionsRes.data ?? [];
      const optionsByQuestion: Record<string, InterviewQuestionOption[]> = {};
      for (const opt of optionsRes.data ?? []) {
        optionsByQuestion[opt.question_id] = optionsByQuestion[opt.question_id] || [];
        optionsByQuestion[opt.question_id].push(opt);
      }
      const answersByInterview = new Map<string, InterviewAnswer[]>();
      for (const a of answersRes.data ?? []) {
        const list = answersByInterview.get(a.interview_id) ?? [];
        list.push(a);
        answersByInterview.set(a.interview_id, list);
      }
      // Mapa: job_position_id -> [service_type_id] para filtrar preguntas por cargo.
      const jpServiceTypesMap = new Map<string, string[]>();
      for (const link of (jpServiceTypesRes.data ?? []) as { job_position_id: string; service_type_id: string }[]) {
        const list = jpServiceTypesMap.get(link.job_position_id) ?? [];
        list.push(link.service_type_id);
        jpServiceTypesMap.set(link.job_position_id, list);
      }
      const filterQuestions = (interview: { job_position_id: string | null; interview_type_id: string | null }): InterviewQuestion[] => {
        const jpId = interview.job_position_id;
        const serviceTypeIds = jpId ? jpServiceTypesMap.get(jpId) ?? [] : [];
        const typeId = interview.interview_type_id;
        return allQuestions.filter((q) => {
          const typeMatch = typeId ? q.interview_type_id === typeId : !q.interview_type_id;
          if (!typeMatch) return false;
          const serviceMatch = serviceTypeIds.length > 0
            ? (!q.service_type_id || serviceTypeIds.includes(q.service_type_id))
            : !q.service_type_id;
          return serviceMatch;
        });
      };

      await runPdfAction(() => generateInterviewsBatchPdf(
        interviews.map((interview) => ({
          interview,
          questions: filterQuestions(interview),
          optionsByQuestion,
          answers: answersByInterview.get(interview.id) ?? [],
          jobPositionsMap,
          departmentsMap,
          citiesMap,
          neighborhoodsMap,
          company: companyProfile,
        }))
      ), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("interviews").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la entrevista", { description: error.message });
    } else {
      toast.success("Entrevista eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <ClipboardCheck className="h-6 w-6 text-module" />
            Entrevistas y evaluaciones
          </h1>
          <p className="text-sm text-muted-foreground">
            Aplica entrevistas parametrizadas a aspirantes o empleados y consulta su resultado.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => handlePrintAll()} disabled={interviews.length === 0 || generatingPdf}>
              {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Imprimir PDF general
            </Button>
            <Button variant="outline" onClick={() => handlePrintAll(true)} disabled={interviews.length === 0 || generatingPdf}>
              {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
              Ver
            </Button>
            <Button variant="outline" onClick={handleExport} disabled={interviews.length === 0}>
              <Download className="h-4 w-4" />
              Exportar Excel
            </Button>
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              Nueva entrevista
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Entrevistas registradas</CardTitle>
          <CardDescription>{interviews.length} registradas</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : interviews.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay entrevistas registradas.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Candidato</TableHead>
                  <TableHead>Cargo aspirado</TableHead>
                  <TableHead>Residencia</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Puntaje</TableHead>
                  <TableHead>Estado</TableHead>
                  {canDelete && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {interviews.map((i) => {
                  const pct = i.max_possible_score > 0 ? (i.total_score / i.max_possible_score) * 100 : 0;
                  return (
                    <TableRow
                      key={i.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/entrevistas/${i.id}`)}
                    >
                      <TableCell className="font-medium">{i.candidate_name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{positionLabel(i) || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{residenceLabel(i) || "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{i.interview_date}</TableCell>
                      <TableCell className="w-48">
                        <div className="flex items-center gap-2">
                          <Progress value={pct} className="h-2 flex-1" />
                          <span className="text-xs text-muted-foreground">
                            {i.total_score}/{i.max_possible_score} ({Math.round(pct)}%)
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={i.status === "completada" ? "success" : "warning"}>
                          {INTERVIEW_STATUS_LABELS[i.status]}
                        </Badge>
                      </TableCell>
                      {canDelete && (
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(i);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <InterviewFormDialog open={formOpen} onOpenChange={setFormOpen} />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar entrevista?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la entrevista de "{deleteTarget?.candidate_name}" y todas sus respuestas. Esta acción
              no se puede deshacer.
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

export default Interviews;
