import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Save, Trash2, Printer, CalendarClock, Info, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { ActivityScheduleMatrix, type ScheduleMatrixValue } from "@/components/schedule/activity-schedule-matrix";
import { WeeklyScheduleView } from "@/components/schedule/weekly-schedule-view";
import { generateWorkPlanPdf } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_ASSIGNMENTS,
  DAYS_OF_WEEK,
  type Activity,
  type Client,
  type ClientContractService,
  type Employee,
  type JobPosition,
  type ScheduleEntry,
  type WorkPlan,
  type WorkPlanActivity,
} from "@/lib/types";

interface WorkPlanEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  onSaved: () => void;
}

const NONE = "none";
const dayLabel = (value: string) => DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;

interface ContractInfo {
  days_of_week: string[];
  shift_start_time: string | null;
  shift_end_time: string | null;
}

export function WorkPlanEditorDialog({ open, onOpenChange, employee, onSaved }: WorkPlanEditorDialogProps) {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [matrix, setMatrix] = useState<Record<string, ScheduleMatrixValue>>({});
  const [recommendations, setRecommendations] = useState("");
  const [workPlan, setWorkPlan] = useState<WorkPlan | null>(null);
  const [jobPosition, setJobPosition] = useState<JobPosition | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState<string>("");
  const [contractInfo, setContractInfo] = useState<ContractInfo | null>(null);
  const [contractLoading, setContractLoading] = useState(false);
  const [newActivityOpen, setNewActivityOpen] = useState(false);
  const [newActivityName, setNewActivityName] = useState("");
  const [newActivityDesc, setNewActivityDesc] = useState("");
  const [creatingActivity, setCreatingActivity] = useState(false);

  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const canManageAssignments = (!!profile?.access_profile) || (profile ? CAN_MANAGE_ASSIGNMENTS.includes(profile.role) : false);

  const hasAnyEntry = useMemo(
    () => Object.values(matrix).some((row) => row.days_of_week.length > 0 || row.start_time || row.end_time),
    [matrix]
  );

  const selectedClient = useMemo(() => clients.find((c) => c.id === clientId) ?? null, [clients, clientId]);

  useEffect(() => {
    if (!open || !employee) return;
    const load = async () => {
      setLoading(true);
      setWorkPlan(null);
      setRecommendations("");
      setMatrix({});
      setActivities([]);
      setJobPosition(null);
      setClientId("");
      setContractInfo(null);

      const [activitiesRes, positionRes, clientsRes] = await Promise.all([
        supabase
          .from("activities")
          .select("*")
          .eq("job_position_id", employee.job_position_id)
          .eq("status", "activo")
          .order("name"),
        supabase.from("job_positions").select("*").eq("id", employee.job_position_id).maybeSingle(),
        supabase.from("clients").select("*").eq("status", "activo").order("name"),
      ]);
      setActivities(activitiesRes.data ?? []);
      setJobPosition(positionRes.data ?? null);
      setClients(clientsRes.data ?? []);

      const { data: existingPlan } = await supabase
        .from("work_plans")
        .select("*")
        .eq("employee_id", employee.id)
        .maybeSingle();

      if (existingPlan) {
        setWorkPlan(existingPlan);
        setRecommendations(existingPlan.recommendations ?? "");
        setClientId(existingPlan.client_id ?? "");
        const { data: lines } = await supabase
          .from("work_plan_activities")
          .select("*")
          .eq("work_plan_id", existingPlan.id);
        const nextMatrix: Record<string, ScheduleMatrixValue> = {};
        for (const line of (lines ?? []) as WorkPlanActivity[]) {
          nextMatrix[line.activity_id] = {
            days_of_week: line.days_of_week ?? [],
            start_time: line.start_time ?? "",
            end_time: line.end_time ?? "",
          };
        }
        setMatrix(nextMatrix);
      } else {
        // Autocarga desde el cronograma maestro del cargo, editable libremente para este plan.
        const { data: scheduleEntries } = await supabase
          .from("schedule_entries")
          .select("*")
          .eq("job_position_id", employee.job_position_id);
        const nextMatrix: Record<string, ScheduleMatrixValue> = {};
        for (const entry of (scheduleEntries ?? []) as ScheduleEntry[]) {
          nextMatrix[entry.activity_id] = {
            days_of_week: entry.days_of_week ?? [],
            start_time: entry.start_time ?? "",
            end_time: entry.end_time ?? "",
          };
        }
        setMatrix(nextMatrix);
        // Autocargar el cliente desde la asignación activa del empleado (la misma
        // que se asigna desde la tabla de Turnos en Nómina).
        const { data: activeAssignments } = await supabase
          .from("assignments")
          .select("client_id")
          .eq("employee_id", employee.id)
          .eq("status", "activa")
          .order("created_at", { ascending: false })
          .limit(1);
        if (activeAssignments && activeAssignments.length > 0 && activeAssignments[0].client_id) {
          setClientId(activeAssignments[0].client_id);
        }
      }
      setLoading(false);
    };
    load();
  }, [open, employee]);

  // Recarga actividades al cambiar el cliente: incluye las estándar (client_id IS NULL)
  // más las específicas del cliente seleccionado.
  useEffect(() => {
    if (!open || !employee?.job_position_id) return;
    let query = supabase
      .from("activities")
      .select("*")
      .eq("job_position_id", employee.job_position_id)
      .eq("status", "activo");
    if (clientId) {
      query = query.or(`client_id.is.null,client_id.eq.${clientId}`);
    } else {
      query = query.is("client_id", null);
    }
    query.order("name").then(({ data }) => {
      setActivities(data ?? []);
    });
  }, [clientId, open, employee?.job_position_id]);

  // Carga informativa de lo que exige el contrato del cliente para el empleado: se usa
  // el service_type_id elegido para el empleado (un cargo puede tener varios) y se busca
  // la línea de servicio coincidente en un contrato vigente del cliente.
  useEffect(() => {
    const employeeServiceTypeId = employee?.service_type_id ?? null;
    if (!clientId || !employeeServiceTypeId) {
      setContractInfo(null);
      return;
    }
    const loadContractInfo = async () => {
      setContractLoading(true);
      const { data: contracts } = await supabase
        .from("client_contracts")
        .select("id")
        .eq("client_id", clientId)
        .eq("status", "vigente");
      const contractIds = (contracts ?? []).map((c) => (c as { id: string }).id);
      if (contractIds.length === 0) {
        setContractInfo(null);
        setContractLoading(false);
        return;
      }
      const { data: services } = await supabase
        .from("client_contract_services")
        .select("*")
        .in("contract_id", contractIds)
        .eq("service_type_id", employeeServiceTypeId)
        .limit(1);
      const line = ((services ?? [])[0] as ClientContractService | undefined) ?? null;
      if (line) {
        setContractInfo({
          days_of_week: line.days_of_week ?? [],
          shift_start_time: line.shift_start_time,
          shift_end_time: line.shift_end_time,
        });
      } else {
        setContractInfo(null);
      }
      setContractLoading(false);
    };
    loadContractInfo();
  }, [clientId, employee?.service_type_id]);

  const updateMatrix = (activityId: string, patch: Partial<ScheduleMatrixValue>) => {
    setMatrix((prev) => ({
      ...prev,
      [activityId]: {
        days_of_week: prev[activityId]?.days_of_week ?? [],
        start_time: prev[activityId]?.start_time ?? "",
        end_time: prev[activityId]?.end_time ?? "",
        ...patch,
      },
    }));
  };

  const clearRow = (activityId: string) => {
    setMatrix((prev) => ({ ...prev, [activityId]: { days_of_week: [], start_time: "", end_time: "" } }));
  };

  const handleSave = async () => {
    if (!employee) return;
    setSubmitting(true);
    const payload = {
      employee_id: employee.id,
      job_position_id: employee.job_position_id,
      recommendations: recommendations || null,
      client_id: clientId || null,
    };
    const { data: savedPlan, error } = workPlan
      ? await supabase.from("work_plans").update(payload).eq("id", workPlan.id).select().single()
      : await supabase.from("work_plans").insert(payload).select().single();

    if (error || !savedPlan) {
      setSubmitting(false);
      toast.error("No se pudo guardar el plan de trabajo", { description: error?.message });
      return;
    }

    await supabase.from("work_plan_activities").delete().eq("work_plan_id", savedPlan.id);
    const rows = activities
      .filter((a) => {
        const row = matrix[a.id];
        return row && (row.days_of_week.length > 0 || row.start_time || row.end_time);
      })
      .map((a) => ({
        work_plan_id: savedPlan.id,
        activity_id: a.id,
        days_of_week: matrix[a.id].days_of_week,
        start_time: matrix[a.id].start_time || null,
        end_time: matrix[a.id].end_time || null,
      }));
    if (rows.length > 0) {
      await supabase.from("work_plan_activities").insert(rows);
    }

    setSubmitting(false);
    setWorkPlan(savedPlan);
    toast.success(workPlan ? "Plan de trabajo actualizado" : "Plan de trabajo creado");
    onSaved();
    onOpenChange(false);
  };

  const handleCreateActivity = async () => {
    if (!employee?.job_position_id || !newActivityName.trim() || !clientId) return;
    setCreatingActivity(true);
    const { data: newActivity, error } = await supabase
      .from("activities")
      .insert({
        name: newActivityName.trim(),
        description: newActivityDesc.trim() || null,
        job_position_id: employee.job_position_id,
        client_id: clientId,
        status: "activo",
      })
      .select()
      .single();
    setCreatingActivity(false);
    if (error || !newActivity) {
      toast.error("No se pudo crear la actividad", { description: error?.message });
      return;
    }
    setActivities((prev) => [...prev, newActivity].sort((a, b) => a.name.localeCompare(b.name)));
    setNewActivityName("");
    setNewActivityDesc("");
    setNewActivityOpen(false);
    toast.success("Actividad específica creada", {
      description: "Se agregó al plan sin modificar la plantilla estándar.",
    });
  };

  const handleDeletePlan = async () => {
    if (!workPlan) return;
    setDeleting(true);
    const { error } = await supabase.from("work_plans").delete().eq("id", workPlan.id);
    setDeleting(false);
    setConfirmDeleteOpen(false);
    if (error) {
      toast.error("No se pudo eliminar el plan de trabajo", { description: error.message });
      return;
    }
    toast.success("Plan de trabajo eliminado");
    onSaved();
    onOpenChange(false);
  };

  // Genera (o regenera) la programación en nómina a partir de las actividades guardadas del plan.
  // Es idempotente: borra las asignaciones previas generadas por las actividades de este plan y
  // vuelve a insertar las vigentes, sin duplicar ni dejar huérfanas.
  const handleGeneratePayroll = async () => {
    if (!workPlan || !clientId || !employee) return;
    setGenerating(true);
    const { data: planActivities, error: loadErr } = await supabase
      .from("work_plan_activities")
      .select("*")
      .eq("work_plan_id", workPlan.id);
    if (loadErr) {
      setGenerating(false);
      toast.error("No se pudieron leer las actividades del plan", { description: loadErr.message });
      return;
    }
    const allRows = (planActivities ?? []) as WorkPlanActivity[];
    const activeRows = allRows.filter(
      (r) => (r.days_of_week?.length ?? 0) > 0 || r.start_time || r.end_time
    );

    // Borra las asignaciones generadas previamente desde cualquier actividad de este plan.
    if (allRows.length > 0) {
      await supabase
        .from("assignments")
        .delete()
        .in(
          "source_work_plan_activity_id",
          allRows.map((r) => r.id)
        );
    }

    if (activeRows.length === 0) {
      setGenerating(false);
      toast.success("Programación en nómina actualizada", {
        description: "No hay actividades con días u horarios definidos para generar.",
      });
      return;
    }

    const startDate = new Date().toISOString().slice(0, 10);
    const activityNameById = new Map(activities.map((a) => [a.id, a.name]));
    const inserts = activeRows.map((r) => ({
      employee_id: employee.id,
      client_id: clientId,
      service_type: "otro" as const,
      shift_start_time: r.start_time || null,
      shift_end_time: r.end_time || null,
      days_of_week: r.days_of_week ?? [],
      start_date: startDate,
      status: "activa" as const,
      notes: `Generado desde plan de trabajo — ${activityNameById.get(r.activity_id) ?? "Actividad"}`,
      source_work_plan_activity_id: r.id,
      created_by: profile?.id ?? null,
    }));

    const { error: insErr } = await supabase.from("assignments").insert(inserts);
    setGenerating(false);
    if (insErr) {
      toast.error("No se pudo generar la programación en nómina", { description: insErr.message });
      return;
    }
    toast.success("Programación en nómina generada", {
      description: `${inserts.length} asignación(es) creadas para ${selectedClient?.name ?? "el cliente"}.`,
    });
    onSaved();
  };

  const handlePrint = () => {
    if (!employee) return;
    const lines = activities
      .filter((a) => {
        const row = matrix[a.id];
        return row && (row.days_of_week.length > 0 || row.start_time || row.end_time);
      })
      .map((a) => ({
        activityName: a.name,
        daysOfWeek: matrix[a.id].days_of_week,
        startTime: matrix[a.id].start_time || null,
        endTime: matrix[a.id].end_time || null,
      }));
    generateWorkPlanPdf(employee, jobPosition?.name ?? null, recommendations || null, lines, companyProfile);
  };

  const canGenerate = !!workPlan && !!clientId && canManageAssignments;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Plan de trabajo{employee ? ` — ${employee.full_name}` : ""}</DialogTitle>
          <DialogDescription>
            Se autocarga desde el cronograma del cargo y se puede editar libremente para este empleado.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : !employee?.job_position_id ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            Este empleado no tiene un cargo asignado. Asigna un cargo desde su ficha antes de crear el plan de
            trabajo.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Cliente asignado (opcional)</Label>
                <Select value={clientId || NONE} onValueChange={(v) => setClientId(v === NONE ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sin cliente asignado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin cliente asignado</SelectItem>
                    {clients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Cargo del empleado</Label>
                <div className="flex h-9 items-center rounded-md border border-input bg-muted px-3 text-sm text-muted-foreground">
                  {jobPosition?.name ?? "—"}
                </div>
              </div>
            </div>

            {clientId && (
              <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="text-muted-foreground">
                  {contractLoading ? (
                    <span className="flex items-center gap-1">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Consultando contrato…
                    </span>
                  ) : contractInfo ? (
                    <span>
                      Según el contrato con <span className="font-medium text-foreground">{selectedClient?.name}</span>:
                      {" "}días requeridos{" "}
                      <span className="font-medium text-foreground">
                        {contractInfo.days_of_week.length
                          ? contractInfo.days_of_week.map(dayLabel).join(", ")
                          : "no definidos"}
                      </span>
                      , horario{" "}
                      <span className="font-medium text-foreground">
                        {contractInfo.shift_start_time || contractInfo.shift_end_time
                          ? `${contractInfo.shift_start_time?.slice(0, 5) ?? "—"} – ${
                              contractInfo.shift_end_time?.slice(0, 5) ?? "—"
                            }`
                          : "no definido"}
                      </span>
                      . Informativo según el contrato vigente; no reemplaza la edición del plan.
                    </span>
                  ) : (
                    <span>
                      Sin información de contrato para este cargo con{" "}
                      <span className="font-medium text-foreground">{selectedClient?.name}</span>.
                    </span>
                  )}
                </div>
              </div>
            )}

            {clientId && (
              <div className="flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNewActivityOpen(true)}
                >
                  <Plus className="h-4 w-4" />
                  Nueva actividad específica
                </Button>
              </div>
            )}

            <Tabs defaultValue="editar">
              <TabsList>
                <TabsTrigger value="editar">Editar</TabsTrigger>
                <TabsTrigger value="semana">Vista semanal</TabsTrigger>
              </TabsList>
              <TabsContent value="editar" className="pt-4">
                <ActivityScheduleMatrix
                  activities={activities}
                  value={matrix}
                  onChange={updateMatrix}
                  onClearRow={clearRow}
                  enableBulkActions
                />
              </TabsContent>
              <TabsContent value="semana" className="pt-4">
                <WeeklyScheduleView activities={activities} value={matrix} />
              </TabsContent>
            </Tabs>
            <div className="space-y-2">
              <Label htmlFor="work-plan-recommendations">Recomendaciones</Label>
              <Textarea
                id="work-plan-recommendations"
                rows={4}
                placeholder="Recomendaciones que el cliente tendrá en cuenta cuando desee aplicarlas..."
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
              />
            </div>

            {canGenerate && (
              <div className="flex flex-col gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-sm">
                  <p className="font-medium text-foreground">Generar programación en nómina</p>
                  <p className="text-muted-foreground">
                    Crea o actualiza las asignaciones de este empleado con el cliente según las actividades
                    guardadas del plan. Se puede repetir sin duplicar.
                  </p>
                </div>
                <Button type="button" variant="outline" onClick={handleGeneratePayroll} disabled={generating}>
                  {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
                  Generar programación
                </Button>
              </div>
            )}
          </div>
        )}

        <DialogFooter className="flex-wrap gap-2 sm:justify-between">
          <div className="flex gap-2">
            {workPlan && canDelete && (
              <Button
                type="button"
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Trash2 className="h-4 w-4" />
                Eliminar plan
              </Button>
            )}
            {employee?.job_position_id && hasAnyEntry && (
              <Button type="button" variant="outline" onClick={handlePrint}>
                <Printer className="h-4 w-4" />
                Imprimir / PDF
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cerrar
            </Button>
            {employee?.job_position_id && (
              <Button onClick={handleSave} disabled={submitting || loading}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                Guardar plan
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plan de trabajo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará por completo el plan de trabajo de {employee?.full_name}. Esta acción no se puede
              deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeletePlan} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={newActivityOpen} onOpenChange={setNewActivityOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Nueva actividad específica</DialogTitle>
            <DialogDescription>
              Se crea como actividad específica de{" "}
              <span className="font-medium text-foreground">{selectedClient?.name}</span>{" "}
              sin modificar la plantilla estándar del cargo.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-act-name">Nombre</Label>
              <Input
                id="new-act-name"
                value={newActivityName}
                onChange={(e) => setNewActivityName(e.target.value)}
                placeholder="Ej. Limpieza de ventanas especiales"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="new-act-desc">Descripción (opcional)</Label>
              <Textarea
                id="new-act-desc"
                rows={2}
                value={newActivityDesc}
                onChange={(e) => setNewActivityDesc(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setNewActivityOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateActivity} disabled={creatingActivity || !newActivityName.trim()}>
              {creatingActivity && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear actividad
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}
