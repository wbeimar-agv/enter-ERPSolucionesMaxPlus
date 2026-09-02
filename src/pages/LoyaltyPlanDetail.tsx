import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { copyToClipboard } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { LoyaltyTimeline } from "@/components/loyalty/loyalty-timeline";
import {
  ArrowLeft,
  Loader2,
  Building2,
  CalendarDays,
  Briefcase,
  Mail,
  Copy,
  Trash2,
} from "lucide-react";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_LOYALTY,
  LOYALTY_PLAN_STATUS_LABELS,
  type Client,
  type ClientLoyaltyPlan,
  type ClientLoyaltyEvent,
  type ClientSurveyResponse,
  type InterviewQuestion,
  type JobPosition,
  type LoyaltyPlanStatus,
  type LoyaltyType,
  type Profile,
} from "@/lib/types";

const LoyaltyPlanDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [plan, setPlan] = useState<ClientLoyaltyPlan | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [loyaltyType, setLoyaltyType] = useState<LoyaltyType | null>(null);
  const [events, setEvents] = useState<ClientLoyaltyEvent[]>([]);
  const [responses, setResponses] = useState<ClientSurveyResponse[]>([]);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [responsibleJobPosition, setResponsibleJobPosition] = useState<JobPosition | null>(null);
  const [sendingSurvey, setSendingSurvey] = useState(false);
  const [savingStatus, setSavingStatus] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_LOYALTY.includes(profile.role) : false);
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const profilesMap = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name])), [profiles]);
  const questionsMap = useMemo(() => new Map(questions.map((q) => [q.id, q.question_text])), [questions]);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const planRes = await supabase.from("client_loyalty_plans").select("*").eq("id", id).maybeSingle();
    if (planRes.error || !planRes.data) {
      toast.error("No se pudo cargar el plan de fidelización", { description: planRes.error?.message });
      setLoading(false);
      return;
    }
    const loadedPlan = planRes.data;
    setPlan(loadedPlan);

    const [clientRes, typeRes, eventsRes, responsesRes, profilesRes, jobPositionRes] = await Promise.all([
      supabase.from("clients").select("*").eq("id", loadedPlan.client_id).maybeSingle(),
      supabase.from("loyalty_types").select("*").eq("id", loadedPlan.loyalty_type_id).maybeSingle(),
      supabase
        .from("client_loyalty_events")
        .select("*")
        .eq("loyalty_plan_id", loadedPlan.id)
        .order("created_at", { ascending: false }),
      supabase.from("client_survey_responses").select("*").eq("loyalty_plan_id", loadedPlan.id),
      supabase.from("profiles").select("*"),
      loadedPlan.responsible_job_position_id
        ? supabase.from("job_positions").select("*").eq("id", loadedPlan.responsible_job_position_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    setClient(clientRes.data);
    setLoyaltyType(typeRes.data);
    setEvents(eventsRes.data ?? []);
    setResponses(responsesRes.data ?? []);
    setProfiles(profilesRes.data ?? []);
    setResponsibleJobPosition(jobPositionRes.data ?? null);

    const questionIds = (responsesRes.data ?? []).map((r) => r.question_id);
    if (questionIds.length > 0) {
      const { data: questionRows } = await supabase.from("interview_questions").select("*").in("id", questionIds);
      setQuestions(questionRows ?? []);
    } else {
      setQuestions([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const chartData = useMemo(
    () =>
      responses
        .filter((r) => r.score != null)
        .map((r) => ({
          question:
            (questionsMap.get(r.question_id) ?? "").length > 30
              ? `${(questionsMap.get(r.question_id) ?? "").slice(0, 30)}…`
              : questionsMap.get(r.question_id) ?? "—",
          calificacion: r.score ?? 0,
        })),
    [responses, questionsMap]
  );

  const handleStatusChange = async (status: LoyaltyPlanStatus) => {
    if (!plan) return;
    setSavingStatus(true);
    const { error } = await supabase
      .from("client_loyalty_plans")
      .update({
        status,
        completed_at: status === "completado" ? new Date().toISOString() : null,
      })
      .eq("id", plan.id);
    if (!error) {
      await supabase.from("client_loyalty_events").insert({
        loyalty_plan_id: plan.id,
        event_type: "cambio_estado",
        description: `El plan cambió de estado a "${LOYALTY_PLAN_STATUS_LABELS[status]}".`,
      });
    }
    setSavingStatus(false);
    if (error) {
      toast.error("No se pudo actualizar el estado", { description: error.message });
      return;
    }
    toast.success("Estado actualizado");
    load();
  };

  const handleSendSurvey = async () => {
    if (!plan) return;
    setSendingSurvey(true);
    try {
      const { data, error } = await supabase.functions.invoke("send-loyalty-survey-email", {
        body: { loyalty_plan_id: plan.id },
      });
      const payload = data as { error?: string; success?: boolean };
      if (error || payload?.error) {
        toast.error("No se pudo enviar la encuesta", { description: payload?.error ?? error?.message });
        return;
      }
      toast.success("Encuesta enviada al cliente");
      load();
    } finally {
      setSendingSurvey(false);
    }
  };

  const handleCopyLink = async () => {
    if (!plan) return;
    const url = `${window.location.origin}/encuesta/${plan.survey_token}`;
    const ok = await copyToClipboard(url);
    if (ok) toast.success("Enlace de la encuesta copiado");
    else toast.error("No se pudo copiar el enlace", { description: url });
  };

  const handleDelete = async () => {
    if (!plan) return;
    setDeleting(true);
    const { error } = await supabase.from("client_loyalty_plans").delete().eq("id", plan.id);
    setDeleting(false);
    setDeleteConfirmOpen(false);
    if (error) {
      toast.error("No se pudo eliminar el plan", { description: error.message });
      return;
    }
    toast.success("Plan de fidelización eliminado");
    navigate("/fidelizacion");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">
        No se encontró el plan de fidelización solicitado.
      </div>
    );
  }

  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = plan.status !== "completado" && plan.due_date < today;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/fidelizacion")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a fidelización
        </Button>
        {canDelete && (
          <Button
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            onClick={() => setDeleteConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Eliminar plan
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="font-display text-2xl">{client?.name ?? "Cliente"}</CardTitle>
            <CardDescription>{loyaltyType?.name ?? "Plan de fidelización"}</CardDescription>
          </div>
          <Badge variant={plan.status === "completado" ? "success" : isOverdue ? "destructive" : "warning"}>
            {isOverdue ? "Vencido" : LOYALTY_PLAN_STATUS_LABELS[plan.status]}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Building2 className="h-4 w-4" /> {client?.name ?? "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4" /> Inicio: {plan.start_date}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4" /> Vencimiento: {plan.due_date}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Briefcase className="h-4 w-4" /> Cargo responsable: {responsibleJobPosition?.name ?? "—"}
          </div>
        </CardContent>
        {canManage && (
          <CardContent className="flex flex-wrap items-center gap-2 pt-0">
            <Select
              value={plan.status}
              onValueChange={(v) => handleStatusChange(v as LoyaltyPlanStatus)}
              disabled={savingStatus}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pendiente">{LOYALTY_PLAN_STATUS_LABELS.pendiente}</SelectItem>
                <SelectItem value="en_progreso">{LOYALTY_PLAN_STATUS_LABELS.en_progreso}</SelectItem>
                <SelectItem value="completado">{LOYALTY_PLAN_STATUS_LABELS.completado}</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        )}
      </Card>

      {loyaltyType?.send_survey && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Encuesta de percepción del servicio</CardTitle>
            <CardDescription>
              {plan.survey_completed_at
                ? `Respondida el ${new Date(plan.survey_completed_at).toLocaleString("es-CO")}`
                : plan.survey_sent_at
                  ? `Enviada el ${new Date(plan.survey_sent_at).toLocaleString("es-CO")}, pendiente de respuesta`
                  : "Aún no se ha enviado la encuesta al cliente"}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {canManage && !plan.survey_completed_at && (
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={handleSendSurvey} disabled={sendingSurvey}>
                  {sendingSurvey ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  Enviar encuesta por correo
                </Button>
                <Button size="sm" variant="outline" onClick={handleCopyLink}>
                  <Copy className="h-4 w-4" />
                  Copiar enlace
                </Button>
              </div>
            )}

            {responses.length > 0 && (
              <>
                {chartData.length > 0 && (
                  <ChartContainer
                    config={{ calificacion: { label: "Calificación", color: "hsl(var(--primary))" } }}
                    className="h-72 w-full"
                  >
                    <BarChart data={chartData} layout="vertical" margin={{ left: 16 }}>
                      <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                      <XAxis type="number" allowDecimals={false} />
                      <YAxis type="category" dataKey="question" width={160} tick={{ fontSize: 11 }} />
                      <Tooltip content={<ChartTooltipContent />} />
                      <Bar dataKey="calificacion" fill="var(--color-calificacion)" radius={4} />
                    </BarChart>
                  </ChartContainer>
                )}
                <div className="space-y-2">
                  {responses.map((r) => (
                    <div key={r.id} className="rounded-md border border-border p-3 text-sm">
                      <p className="font-medium text-foreground">{questionsMap.get(r.question_id) ?? "—"}</p>
                      <p className="text-muted-foreground">
                        {r.answer_text ?? (r.score != null ? `Calificación: ${r.score}` : "—")}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cronología del seguimiento</CardTitle>
          <CardDescription>Trazabilidad de las gestiones realizadas con este cliente.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoyaltyTimeline
            loyaltyPlanId={plan.id}
            events={events}
            profilesMap={profilesMap}
            canManage={canManage}
            onSaved={load}
          />
        </CardContent>
      </Card>

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plan de fidelización?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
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

export default LoyaltyPlanDetail;
