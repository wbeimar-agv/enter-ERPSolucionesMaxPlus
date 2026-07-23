import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Save, Trash2, Printer } from "lucide-react";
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
  type Activity,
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

export function WorkPlanEditorDialog({ open, onOpenChange, employee, onSaved }: WorkPlanEditorDialogProps) {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [matrix, setMatrix] = useState<Record<string, ScheduleMatrixValue>>({});
  const [recommendations, setRecommendations] = useState("");
  const [workPlan, setWorkPlan] = useState<WorkPlan | null>(null);
  const [jobPosition, setJobPosition] = useState<JobPosition | null>(null);

  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const hasAnyEntry = useMemo(
    () => Object.values(matrix).some((row) => row.days_of_week.length > 0 || row.start_time || row.end_time),
    [matrix]
  );

  useEffect(() => {
    if (!open || !employee) return;
    const load = async () => {
      setLoading(true);
      setWorkPlan(null);
      setRecommendations("");
      setMatrix({});
      setActivities([]);
      setJobPosition(null);

      if (!employee.job_position_id) {
        setLoading(false);
        return;
      }

      const [activitiesRes, positionRes] = await Promise.all([
        supabase
          .from("activities")
          .select("*")
          .eq("job_position_id", employee.job_position_id)
          .eq("status", "activo")
          .order("name"),
        supabase.from("job_positions").select("*").eq("id", employee.job_position_id).maybeSingle(),
      ]);
      setActivities(activitiesRes.data ?? []);
      setJobPosition(positionRes.data ?? null);

      const { data: existingPlan } = await supabase
        .from("work_plans")
        .select("*")
        .eq("employee_id", employee.id)
        .maybeSingle();

      if (existingPlan) {
        setWorkPlan(existingPlan);
        setRecommendations(existingPlan.recommendations ?? "");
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
      }
      setLoading(false);
    };
    load();
  }, [open, employee]);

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
    </Dialog>
  );
}
