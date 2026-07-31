import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { ActivityScheduleMatrix, type ScheduleMatrixValue } from "@/components/schedule/activity-schedule-matrix";
import { WeeklyScheduleView } from "@/components/schedule/weekly-schedule-view";
import {
  CAN_MANAGE_ACTIVITIES,
  type Activity,
  type JobPosition,
  type ModuleKey,
  type ScheduleEntry,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Save, Trash2 } from "lucide-react";

interface SchedulePanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function SchedulePanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "empleados",
}: SchedulePanelProps = {}) {
  const { profile } = useAuth();
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [jobPositionId, setJobPositionId] = useState("");
  const [activities, setActivities] = useState<Activity[]>([]);
  const [matrix, setMatrix] = useState<Record<string, ScheduleMatrixValue>>({});
  const [loading, setLoading] = useState(true);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_ACTIVITIES
  );

  const hasAnyEntry = useMemo(
    () => Object.values(matrix).some((row) => row.days_of_week.length > 0 || row.start_time || row.end_time),
    [matrix]
  );

  useEffect(() => {
    supabase
      .from("job_positions")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data, error }) => {
        if (error) toast.error("No se pudieron cargar los cargos", { description: error.message });
        setPositions(data ?? []);
        setLoading(false);
      });
  }, []);

  const loadSchedule = async (positionId: string) => {
    setLoadingSchedule(true);
    const [activitiesRes, entriesRes] = await Promise.all([
      supabase
        .from("activities")
        .select("*")
        .eq("job_position_id", positionId)
        .eq("status", "activo")
        .order("name"),
      supabase.from("schedule_entries").select("*").eq("job_position_id", positionId),
    ]);
    if (activitiesRes.error) {
      toast.error("No se pudieron cargar las actividades", { description: activitiesRes.error.message });
    }
    setActivities(activitiesRes.data ?? []);
    const entries = (entriesRes.data ?? []) as ScheduleEntry[];
    const nextMatrix: Record<string, ScheduleMatrixValue> = {};
    for (const entry of entries) {
      nextMatrix[entry.activity_id] = {
        days_of_week: entry.days_of_week ?? [],
        start_time: entry.start_time ?? "",
        end_time: entry.end_time ?? "",
      };
    }
    setMatrix(nextMatrix);
    setLoadingSchedule(false);
  };

  useEffect(() => {
    if (jobPositionId) {
      loadSchedule(jobPositionId);
    } else {
      setActivities([]);
      setMatrix({});
    }
  }, [jobPositionId]);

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
    if (!jobPositionId) return;
    setSubmitting(true);
    await supabase.from("schedule_entries").delete().eq("job_position_id", jobPositionId);
    const rows = activities
      .filter((a) => {
        const row = matrix[a.id];
        return row && (row.days_of_week.length > 0 || row.start_time || row.end_time);
      })
      .map((a) => ({
        job_position_id: jobPositionId,
        activity_id: a.id,
        days_of_week: matrix[a.id].days_of_week,
        start_time: matrix[a.id].start_time || null,
        end_time: matrix[a.id].end_time || null,
      }));
    const { error } = rows.length > 0 ? await supabase.from("schedule_entries").insert(rows) : { error: null };
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el cronograma", { description: error.message });
      return;
    }
    toast.success("Cronograma guardado");
  };

  const handleDeleteSchedule = async () => {
    if (!jobPositionId) return;
    setDeleting(true);
    const { error } = await supabase.from("schedule_entries").delete().eq("job_position_id", jobPositionId);
    setDeleting(false);
    setConfirmDeleteOpen(false);
    if (error) {
      toast.error("No se pudo eliminar el cronograma", { description: error.message });
      return;
    }
    setMatrix({});
    toast.success("Cronograma eliminado");
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Cronograma maestro por cargo: define los días y horarios de cada actividad. Al crear el plan de trabajo de
        un empleado, este cronograma se autocarga como base editable.
      </p>

      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-2">
            <Label>Cargo</Label>
            <Select value={jobPositionId} onValueChange={setJobPositionId} disabled={loading}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un cargo" />
              </SelectTrigger>
              <SelectContent>
                {positions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {(canManage || canDelete) && jobPositionId && (
            <div className="flex gap-2">
              {hasAnyEntry && canDelete && (
                <Button
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={loadingSchedule}
                >
                  <Trash2 className="h-4 w-4" />
                  Eliminar cronograma
                </Button>
              )}
              {canManage && (
                <Button onClick={handleSave} disabled={submitting || loadingSchedule}>
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Guardar cronograma
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {!jobPositionId ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Selecciona un cargo para ver y editar su cronograma.
        </p>
      ) : loadingSchedule ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : (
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
              onClearRow={canManage ? clearRow : undefined}
              enableBulkActions
            />
          </TabsContent>
          <TabsContent value="semana" className="pt-4">
            <WeeklyScheduleView activities={activities} value={matrix} />
          </TabsContent>
        </Tabs>
      )}

      <AlertDialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar el cronograma completo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán todas las actividades programadas para este cargo. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSchedule} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
