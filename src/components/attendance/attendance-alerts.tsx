import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bell, AlertTriangle, Clock } from "lucide-react";

interface AttendanceAlert {
  id: string;
  employeeName: string;
  employeeId: string;
  date: string;
  plannedStart: string | null;
  actualIngreso: string | null;
  lateMinutes: number;
  severity: "alta" | "media";
}

function timeToMinutes(t: string | null): number | null {
  if (!t) return null;
  const parts = t.split("T");
  const timePart = parts[parts.length - 1];
  const [h, m] = timePart.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("es-CO", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
      timeZone: "America/Bogota",
    });
  } catch {
    return iso;
  }
}

/**
 * Componente que muestra alertas de llegada tarde de marcaciones.
 * Se usa tanto en el portal del empleado (sus propias alertas) como
 * en el panel de dirección (alertas de todos los empleados a su cargo).
 */
interface AttendanceAlertsProps {
  /** Si es true, muestra las alertas del empleado autenticado. Si es false, muestra todas (para dirección). */
  ownAlertsOnly?: boolean;
  employeeId?: string | null;
}

export function AttendanceAlerts({ ownAlertsOnly = false, employeeId }: AttendanceAlertsProps) {
  const [alerts, setAlerts] = useState<AttendanceAlert[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const today = new Date().toISOString().slice(0, 10);
      const startDate = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

      // Cargar marcaciones de los últimos 7 días
      let recQuery = supabase
        .from("attendance_records")
        .select("id, employee_id, type, marked_at, marked_date")
        .gte("marked_date", startDate)
        .eq("type", "ingreso")
        .order("marked_at", { ascending: false });

      if (ownAlertsOnly && employeeId) {
        recQuery = recQuery.eq("employee_id", employeeId);
      }

      const [recRes, empRes, schedRes] = await Promise.all([
        recQuery,
        supabase.from("employees").select("id, full_name").eq("status", "activo"),
        supabase.from("employee_weekly_schedules").select("*"),
      ]);

      const records = (recRes.data as { id: string; employee_id: string; type: string; marked_at: string; marked_date: string }[]) ?? [];
      const employees = (empRes.data as { id: string; full_name: string }[]) ?? [];
      const empMap = new Map(employees.map((e) => [e.id, e.full_name]));

      // Indexar horarios por empleado
      const schedByEmp: Record<string, Map<number, { is_working_day: boolean; start_time: string | null }>> = {};
      for (const s of (schedRes.data as { employee_id: string; day_of_week: number; is_working_day: boolean; start_time: string | null }[]) ?? []) {
        if (!schedByEmp[s.employee_id]) schedByEmp[s.employee_id] = new Map();
        schedByEmp[s.employee_id].set(s.day_of_week, { is_working_day: s.is_working_day, start_time: s.start_time });
      }

      const alertList: AttendanceAlert[] = [];
      for (const rec of records) {
        // Solo empleados activos en las alertas de marcación.
        if (!empMap.has(rec.employee_id)) continue;
        const date = new Date(rec.marked_at);
        const jsDay = date.getDay();
        const isoDay = jsDay === 0 ? 7 : jsDay;
        const empSched = schedByEmp[rec.employee_id]?.get(isoDay);
        if (!empSched?.is_working_day || !empSched.start_time) continue;

        const plannedStartMin = timeToMinutes(empSched.start_time);
        const actualStartMin = timeToMinutes(rec.marked_at.slice(11, 16));
        if (plannedStartMin == null || actualStartMin == null) continue;

        const lateMin = actualStartMin - plannedStartMin;
        if (lateMin > 5) {
          alertList.push({
            id: rec.id,
            employeeName: empMap.get(rec.employee_id) ?? "Empleado",
            employeeId: rec.employee_id,
            date: rec.marked_date,
            plannedStart: empSched.start_time,
            actualIngreso: rec.marked_at,
            lateMinutes: lateMin,
            severity: lateMin > 15 ? "alta" : "media",
          });
        }
      }

      setAlerts(alertList);
      setLoading(false);
    };
    load();
  }, [ownAlertsOnly, employeeId]);

  if (loading) {
    return null;
  }

  if (alerts.length === 0) {
    return null;
  }

  return (
    <Card className="border-destructive/30 bg-destructive/5">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Bell className="h-4 w-4 text-destructive" />
          {ownAlertsOnly ? "Tus alertas de marcación" : "Alertas de llegada tarde"}
          <Badge variant="destructive">{alerts.length}</Badge>
        </CardTitle>
        <CardDescription>
          {ownAlertsOnly
            ? "Llegadas tarde registradas en tus marcaciones recientes."
            : "Empleados que llegaron tarde según su horario parametrizado."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {alerts.slice(0, 10).map((a) => (
          <div
            key={a.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className={`h-4 w-4 ${a.severity === "alta" ? "text-destructive" : "text-warning"}`} />
              <div>
                <p className="text-sm font-medium text-foreground">
                  {ownAlertsOnly ? "Llegada tarde" : a.employeeName}
                </p>
                <p className="text-xs text-muted-foreground">{a.date}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <div className="text-right">
                <p className="text-muted-foreground">Prog: {a.plannedStart?.slice(0, 5) ?? "—"}</p>
                <p className="text-foreground">Marcó: {formatTime(a.actualIngreso)}</p>
              </div>
              <Badge variant={a.severity === "alta" ? "destructive" : "warning"}>
                <Clock className="mr-1 h-3 w-3" />
                +{a.lateMinutes}m
              </Badge>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
