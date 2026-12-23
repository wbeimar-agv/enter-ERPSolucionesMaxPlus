import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { EmployeeAvatar } from "@/components/employees/employee-avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CAN_MANAGE_ATTENDANCE_CHECKPOINTS,
  CAN_VIEW_ATTENDANCE_REPORT,
  type Area,
  type AttendanceRecord,
  type AttendanceRecordType,
  type CompanyProfile,
  type Employee,
  type JobPosition,
  type ShiftType,
} from "@/lib/types";
import { getColombianHolidaySet } from "@/lib/colombian-holidays";
import {
  generateAttendanceAlertsPdf,
  generateAttendanceReportPdf,
  runPdfAction,
} from "@/lib/pdf";
import { exportToExcel } from "@/lib/excel";
import { QrScanButton } from "@/components/shared/qr-scan-button";
import { AttendanceCheckpointFormDialog } from "@/components/attendance/attendance-checkpoint-form-dialog";
import { ScheduleComparisonTab } from "@/components/attendance/schedule-comparison-tab";
import { AttendanceAlerts } from "@/components/attendance/attendance-alerts";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import {
  ScanLine,
  Loader2,
  ChevronLeft,
  ChevronRight,
  FileDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MapPin,
  Eye,
} from "lucide-react";

type TabKey = "escanear" | "mias" | "reporte" | "alertas" | "puntos";

function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftHours(st: ShiftType | undefined | null): number {
  if (!st || !st.counts_as_work || !st.start_time || !st.end_time) return 0;
  return timeRangeHours(st.start_time, st.end_time);
}

/** Diferencia de horas entre dos horas (soporta rangos que cruzan medianoche). */
function timeRangeHours(start: string | null, end: string | null): number {
  if (!start || !end) return 0;
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}

function isoDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type RecordRow = AttendanceRecord & {
  attendance_checkpoints: { name: string } | null;
  clients: { name: string } | null;
};

interface WeeklyRow {
  is_working_day: boolean;
  start_time: string | null;
  end_time: string | null;
  breakfast_duration_minutes: number;
  lunch_duration_minutes: number;
}

/** Empareja cronológicamente cada ingreso con la siguiente salida y asigna la
 * sesión al día del ingreso (soporta turnos que cruzan medianoche). */
function computeWorked(
  records: { type: string; marked_at: string; marked_date: string }[],
  monthStart: string,
  monthEnd: string
): Record<string, number> {
  const sorted = [...records].sort((a, b) => a.marked_at.localeCompare(b.marked_at));
  const out: Record<string, number> = {};
  let pending: { marked_at: string; marked_date: string } | null = null;
  for (const r of sorted) {
    if (r.type === "ingreso") {
      pending = { marked_at: r.marked_at, marked_date: r.marked_date };
    } else {
      if (pending) {
        const dur = (new Date(r.marked_at).getTime() - new Date(pending.marked_at).getTime()) / 3600000;
        if (dur > 0 && pending.marked_date >= monthStart && pending.marked_date <= monthEnd) {
          out[pending.marked_date] = (out[pending.marked_date] ?? 0) + dur;
        }
        pending = null;
      }
    }
  }
  return out;
}

const Attendance = () => {
  const { profile } = useAuth();
  // Filtra empleados/clientes por modo especial (Empresas especial vs normal).
  const isSpecial: boolean = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const canManageCheckpoints = profile ? CAN_MANAGE_ATTENDANCE_CHECKPOINTS.includes(profile.role) : false;
  const canViewReport = profile ? CAN_VIEW_ATTENDANCE_REPORT.includes(profile.role) : false;
  const isStaff = profile ? ["admin", "director_operativo", "coordinador_rrhh", "supervisor"].includes(profile.role) : false;

  const defaultTab: TabKey = canViewReport ? "reporte" : "escanear";
  const [tab, setTab] = useState<TabKey>(defaultTab);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Marcaciones</h1>
        <p className="text-sm text-muted-foreground">
          Control de asistencia con QR: el empleado escanea el QR fijo del punto de marcación para
          registrar ingreso/salida; el sistema calcula horas trabajadas y compara con lo programado.
        </p>
      </div>
      {isStaff && <AttendanceAlerts />}
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)}>
        <TabsList className="flex-wrap">
          <TabsTrigger value="escanear">
            <ScanLine className="h-4 w-4" />
            Escanear
          </TabsTrigger>
          <TabsTrigger value="mias">Mis marcaciones</TabsTrigger>
          {canViewReport && <TabsTrigger value="reporte">Reporte</TabsTrigger>}
          {canViewReport && <TabsTrigger value="alertas">Alertas</TabsTrigger>}
          {canViewReport && <TabsTrigger value="comparacion">Horario vs. marcaciones</TabsTrigger>}
          {canManageCheckpoints && <TabsTrigger value="puntos">Puntos de marcación</TabsTrigger>}
        </TabsList>
        <TabsContent value="escanear">
          <ScanTab profile={profile} onMarked={() => setTab("mias")} />
        </TabsContent>
        <TabsContent value="mias">
          <MyRecordsTab profile={profile} />
        </TabsContent>
        {canViewReport && (
          <TabsContent value="reporte">
            <ReportTab company={companyProfile} />
          </TabsContent>
        )}
        {canViewReport && (
          <TabsContent value="alertas">
            <AlertsTab company={companyProfile} />
          </TabsContent>
        )}
        {canViewReport && (
          <TabsContent value="comparacion">
            <ScheduleComparisonTab />
          </TabsContent>
        )}
        {canManageCheckpoints && (
          <TabsContent value="puntos">
            <AttendanceCheckpointFormDialog />
          </TabsContent>
        )}
      </Tabs>
      {!isStaff && !canViewReport && (
        <p className="text-xs text-muted-foreground">
          Como empleado puedes escanear y consultar tus propias marcaciones.
        </p>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Pestaña: Escanear                                                  */
/* ------------------------------------------------------------------ */

type ScanResult = {
  type: AttendanceRecordType;
  pointName: string;
  clientName: string;
  time: string;
  workedHours?: number | null;
  ingresoTime?: string | null;
};

function ScanTab({
  profile,
  onMarked,
}: {
  profile: { id: string; employee_id: string | null; full_name: string } | null | undefined;
  onMarked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const employeeId = profile?.employee_id ?? null;

  const handleScan = useCallback(
    async (token: string) => {
      if (!profile) return;
      if (!employeeId) {
        toast.error("Tu usuario no tiene un empleado asociado. Contacta al administrador.");
        return;
      }
      setBusy(true);
      try {
        // 1) Resolver el punto de marcación por su qr_token.
        const { data: cp, error: cpErr } = await supabase
          .from("attendance_checkpoints")
          .select("id, client_id, name, status, clients(name)")
          .eq("qr_token", token)
          .maybeSingle();
        if (cpErr) throw cpErr;
        if (!cp || cp.status !== "activo") {
          toast.error("QR no reconocido o punto inactivo. Verifica con tu supervisor.");
          return;
        }

        // 2) Determinar ingreso/salida: si el último evento es un ingreso abierto
        //    (sin salida posterior, dentro de 24h), el próximo escaneo cierra la sesión.
        const { data: lastRows } = await supabase
          .from("attendance_records")
          .select("type, marked_at")
          .eq("employee_id", employeeId)
          .order("marked_at", { ascending: false })
          .limit(1);
        const last = lastRows?.[0];
        let nextType: AttendanceRecordType = "ingreso";
        if (
          last &&
          last.type === "ingreso" &&
          Date.now() - new Date(last.marked_at).getTime() < 24 * 3600 * 1000
        ) {
          nextType = "salida";
        }

        const markedDate = localDateStr(new Date());
        const { data: inserted, error: insErr } = await supabase
          .from("attendance_records")
          .insert({
            employee_id: employeeId,
            checkpoint_id: cp.id,
            client_id: cp.client_id,
            type: nextType,
            marked_date: markedDate,
            created_by: profile.id,
          })
          .select("marked_at")
          .single();

        if (insErr) {
          const msg = insErr.message ?? "";
          if (/row-level security|policy/i.test(msg)) {
            toast.error(
              "Marcación rechazada: no tienes una asignación activa con el cliente de este punto. Acércate a tu supervisor.",
              { description: msg }
            );
          } else {
            toast.error("No se pudo registrar la marcación", { description: msg });
          }
          return;
        }

        const clientName =
          (cp as unknown as { clients: { name: string } | null }).clients?.name ?? "—";
        const time = new Date(inserted?.marked_at ?? new Date()).toLocaleTimeString("es-CO", {
          hour: "2-digit",
          minute: "2-digit",
        });

        // Si fue salida, buscar el ingreso correspondiente y calcular horas trabajadas
        let workedHours: number | null = null;
        let ingresoTime: string | null = null;
        if (nextType === "salida" && inserted?.marked_at) {
          const salidaAt = new Date(inserted.marked_at).getTime();
          // Buscar el último ingreso antes de esta salida
          const { data: ingresoRows } = await supabase
            .from("attendance_records")
            .select("type, marked_at")
            .eq("employee_id", employeeId)
            .eq("type", "ingreso")
            .lt("marked_at", inserted.marked_at)
            .order("marked_at", { ascending: false })
            .limit(1);
          const ingreso = ingresoRows?.[0];
          if (ingreso) {
            const ingresoAt = new Date(ingreso.marked_at).getTime();
            workedHours = (salidaAt - ingresoAt) / 3600000;
            ingresoTime = new Date(ingreso.marked_at).toLocaleTimeString("es-CO", {
              hour: "2-digit",
              minute: "2-digit",
            });
          }
        }

        setResult({ type: nextType, pointName: cp.name, clientName, time, workedHours, ingresoTime });
        if (nextType === "salida" && workedHours != null) {
          const hours = Math.floor(workedHours);
          const mins = Math.round((workedHours - hours) * 60);
          toast.success(`Salida registrada · Trabajaste ${hours}h ${mins}m`);
        } else {
          toast.success(`${nextType === "ingreso" ? "Ingreso" : "Salida"} registrado`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Error inesperado";
        toast.error("No se pudo registrar la marcación", { description: msg });
      } finally {
        setBusy(false);
      }
    },
    [profile, employeeId]
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ScanLine className="h-4 w-4" />
          Escanear punto de marcación
        </CardTitle>
        <CardDescription>
          Escanea el QR pegado en la entrada del sitio. El sistema registra ingreso o salida
          automáticamente (si tienes un ingreso abierto, el próximo escaneo cierra la sesión).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {busy ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-6">
            <QrScanButton onScan={handleScan} label="Escanear QR" disabled={!profile} />
            {result && (
              <div className="w-full max-w-md rounded-lg border border-border bg-muted/30 p-4">
                <div className="mb-2 flex items-center gap-2">
                  {result.type === "ingreso" ? (
                    <CheckCircle2 className="h-5 w-5 text-primary" />
                  ) : (
                    <Clock className="h-5 w-5 text-primary" />
                  )}
                  <span className="font-medium">
                    {result.type === "ingreso" ? "Ingreso registrado" : "Salida registrada"}
                  </span>
                  <Badge variant="success" className="ml-auto">
                    {result.time}
                  </Badge>
                </div>
                <p className="text-sm text-muted-foreground">
                  Punto: <span className="text-foreground">{result.pointName}</span>
                </p>
                <p className="text-sm text-muted-foreground">
                  Cliente: <span className="text-foreground">{result.clientName}</span>
                </p>
                {result.type === "salida" && result.ingresoTime && (
                  <div className="mt-3 rounded-md border border-border bg-card p-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Ingreso:</span>
                      <span className="font-medium text-foreground">{result.ingresoTime}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Salida:</span>
                      <span className="font-medium text-foreground">{result.time}</span>
                    </div>
                    {result.workedHours != null && (
                      <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
                        <span className="text-sm font-medium text-foreground">Tiempo trabajado:</span>
                        <Badge variant="default" className="text-sm">
                          {Math.floor(result.workedHours)}h {Math.round((result.workedHours % 1) * 60)}m
                        </Badge>
                      </div>
                    )}
                  </div>
                )}
                {result.type === "ingreso" && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Próximo escaneo: se registrará como salida automáticamente.
                  </p>
                )}
              </div>
            )}
            {result && (
              <Button variant="outline" size="sm" onClick={onMarked}>
                Ver mis marcaciones
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Pestaña: Mis marcaciones                                            */
/* ------------------------------------------------------------------ */

function MyRecordsTab({
  profile,
}: {
  profile: { employee_id: string | null } | null | undefined;
}) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [rows, setRows] = useState<RecordRow[]>([]);
  const [loading, setLoading] = useState(true);

  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", {
    month: "long",
    year: "numeric",
  });

  const fetchRows = useCallback(async () => {
    if (!profile?.employee_id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const first = isoDay(year, month, 1);
    const last = isoDay(year, month, new Date(year, month, 0).getDate());
    const { data, error } = await supabase
      .from("attendance_records")
      .select("*, attendance_checkpoints(name), clients(name)")
      .eq("employee_id", profile.employee_id)
      .gte("marked_date", first)
      .lte("marked_date", last)
      .order("marked_at", { ascending: false });
    if (error) {
      toast.error("No se pudieron cargar tus marcaciones", { description: error.message });
    } else {
      setRows((data ?? []) as unknown as RecordRow[]);
    }
    setLoading(false);
  }, [profile, year, month]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  const move = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  };

  if (!profile?.employee_id) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Tu usuario no tiene un empleado asociado.
      </p>
    );
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-4">
        <div>
          <CardTitle className="text-base">Mis marcaciones</CardTitle>
          <CardDescription>{monthLabel}</CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => move(-1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" onClick={() => move(1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No tienes marcaciones en este mes.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Hora</TableHead>
                <TableHead>Punto</TableHead>
                <TableHead>Cliente</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium">{r.marked_date}</TableCell>
                  <TableCell>
                    <Badge variant={r.type === "ingreso" ? "success" : "secondary"}>
                      {r.type === "ingreso" ? "Ingreso" : "Salida"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {new Date(r.marked_at).toLocaleTimeString("es-CO", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {r.attendance_checkpoints?.name ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {r.clients?.name ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Pestaña: Reporte (matriz Marcado / Programado / Diferencia)        */
/* ------------------------------------------------------------------ */

function ReportTab({ company }: { company: CompanyProfile | null }) {
  const isSpecial = useSpecialMode();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [employeeClientNames, setEmployeeClientNames] = useState<Record<string, string>>({});
  const [clientEmployeeIds, setClientEmployeeIds] = useState<Set<string> | null>(null);

  const [areaId, setAreaId] = useState("");
  const [positionId, setPositionId] = useState("");
  const [clientId, setClientId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [search, setSearch] = useState("");

  // empId -> dayIso -> shiftTypeId
  const [entries, setEntries] = useState<Record<string, Record<string, string>>>({});
  // empId -> dayIso -> worked hours
  const [worked, setWorked] = useState<Record<string, Record<string, number>>>({});
  // Horario semanal (calendario del cargo / del empleado): descuentos de desayuno y almuerzo.
  const [empWeekly, setEmpWeekly] = useState<Record<string, Record<number, WeeklyRow>>>({});
  const [jobWeekly, setJobWeekly] = useState<Record<string, Record<number, WeeklyRow>>>({});

  const holidays = useMemo(() => getColombianHolidaySet(year), [year]);
  const daysInMonth = new Date(year, month, 0).getDate();
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", {
    month: "long",
    year: "numeric",
  });

  const fetchData = async () => {
    setLoading(true);
    const [empRes, posRes, areaRes, shiftRes, cliRes, schedRes, assignRes, empWeeklyRes, jobWeeklyRes] = await Promise.all([
      supabase.from("employees").select("*").eq("is_special", isSpecial).order("full_name"),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("areas").select("*").order("name"),
      supabase.from("shift_types").select("*").eq("status", "activo").order("name"),
      supabase.from("clients").select("id, name").eq("status", "activo").eq("is_special", isSpecial).order("name"),
      supabase
        .from("monthly_shift_schedules")
        .select("id, employee_id, status")
        .eq("year", year)
        .eq("month", month),
      supabase
        .from("assignments")
        .select("employee_id, client_id, clients(name)")
        .eq("status", "activa"),
      supabase
        .from("employee_weekly_schedules")
        .select("employee_id, day_of_week, is_working_day, start_time, end_time, breakfast_duration_minutes, lunch_duration_minutes"),
      supabase
        .from("job_position_weekly_schedules")
        .select("job_position_id, day_of_week, is_working_day, start_time, end_time, breakfast_duration_minutes, lunch_duration_minutes"),
    ]);
    setEmployees(empRes.data ?? []);
    setJobPositions(posRes.data ?? []);
    setAreas(areaRes.data ?? []);
    setShiftTypes(shiftRes.data ?? []);
    setClients(cliRes.data ?? []);

    // Horarios semanales por empleado y por cargo (calendario del cargo).
    const empWeeklyMap: Record<string, Record<number, WeeklyRow>> = {};
    for (const w of (empWeeklyRes.data ?? []) as (WeeklyRow & { employee_id: string; day_of_week: number })[]) {
      if (!empWeeklyMap[w.employee_id]) empWeeklyMap[w.employee_id] = {};
      empWeeklyMap[w.employee_id][w.day_of_week] = {
        is_working_day: w.is_working_day,
        start_time: w.start_time,
        end_time: w.end_time,
        breakfast_duration_minutes: w.breakfast_duration_minutes ?? 0,
        lunch_duration_minutes: w.lunch_duration_minutes ?? 0,
      };
    }
    setEmpWeekly(empWeeklyMap);
    const jobWeeklyMap: Record<string, Record<number, WeeklyRow>> = {};
    for (const w of (jobWeeklyRes.data ?? []) as (WeeklyRow & { job_position_id: string; day_of_week: number })[]) {
      if (!jobWeeklyMap[w.job_position_id]) jobWeeklyMap[w.job_position_id] = {};
      jobWeeklyMap[w.job_position_id][w.day_of_week] = {
        is_working_day: w.is_working_day,
        start_time: w.start_time,
        end_time: w.end_time,
        breakfast_duration_minutes: w.breakfast_duration_minutes ?? 0,
        lunch_duration_minutes: w.lunch_duration_minutes ?? 0,
      };
    }
    setJobWeekly(jobWeeklyMap);

    // Nombres de cliente por empleado.
    const cMap: Record<string, Set<string>> = {};
    for (const a of assignRes.data ?? []) {
      const cn = (a as unknown as { clients: { name: string } | null }).clients?.name;
      if (!cn) continue;
      if (!cMap[a.employee_id]) cMap[a.employee_id] = new Set();
      cMap[a.employee_id].add(cn);
    }
    const flat: Record<string, string> = {};
    for (const [eid, names] of Object.entries(cMap)) flat[eid] = Array.from(names).join(", ");
    setEmployeeClientNames(flat);

    // Entradas de turnos del mes.
    const schedMap: Record<string, string> = {};
    for (const s of schedRes.data ?? []) schedMap[s.employee_id] = s.id;
    const schedIds = Object.values(schedMap);
    const entryMap: Record<string, Record<string, string>> = {};
    if (schedIds.length > 0) {
      const { data: entryRows } = await supabase
        .from("monthly_shift_entries")
        .select("schedule_id, day, shift_type_id")
        .in("schedule_id", schedIds);
      const empBySchedule = new Map<string, string>();
      for (const [eid, sid] of Object.entries(schedMap)) empBySchedule.set(sid, eid);
      for (const e of entryRows ?? []) {
        const eid = empBySchedule.get(e.schedule_id);
        if (!eid) continue;
        if (!entryMap[eid]) entryMap[eid] = {};
        if (e.shift_type_id) entryMap[eid][e.day] = e.shift_type_id;
      }
    }
    setEntries(entryMap);

    // Marcaciones del mes + buffer hasta el final del mes siguiente para cerrar sesiones que cruzan fin de mes.
    const first = isoDay(year, month, 1);
    const bufferEnd = localDateStr(new Date(year, month + 1, 0)); // último día del mes siguiente
    const { data: recRows } = await supabase
      .from("attendance_records")
      .select("employee_id, type, marked_at, marked_date")
      .gte("marked_date", first)
      .lte("marked_date", bufferEnd);
    const byEmp: Record<string, { type: string; marked_at: string; marked_date: string }[]> = {};
    for (const r of recRows ?? []) {
      if (!byEmp[r.employee_id]) byEmp[r.employee_id] = [];
      byEmp[r.employee_id].push(r);
    }
    const last = isoDay(year, month, daysInMonth);
    const workedMap: Record<string, Record<string, number>> = {};
    for (const [eid, recs] of Object.entries(byEmp)) {
      workedMap[eid] = computeWorked(recs, first, last);
    }
    setWorked(workedMap);

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  useEffect(() => {
    if (!clientId) {
      setClientEmployeeIds(null);
      return;
    }
    supabase
      .from("assignments")
      .select("employee_id")
      .eq("client_id", clientId)
      .eq("status", "activa")
      .then(({ data }) => {
        setClientEmployeeIds(new Set((data ?? []).map((a) => a.employee_id)));
      });
  }, [clientId]);

  const shiftById = useMemo(() => new Map(shiftTypes.map((s) => [s.id, s])), [shiftTypes]);

  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      // Solo empleados activos en el reporte; los inactivos se consultan por el informe de inactivos.
      if (e.status !== "activo") return false;
      if (areaId && e.area_id !== areaId) return false;
      if (positionId && e.job_position_id !== positionId) return false;
      if (clientEmployeeIds && !clientEmployeeIds.has(e.id)) return false;
      if (employeeId && e.id !== employeeId) return false;
      if (search) {
        const q = search.toLowerCase();
        if (!(e.full_name?.toLowerCase().includes(q) || e.document_id?.toLowerCase().includes(q)))
          return false;
      }
      return true;
    });
  }, [employees, areaId, positionId, clientEmployeeIds, employeeId, search]);

  // Matriz: por empleado, día -> {worked, scheduled}.
  const scheduledByEmp = useMemo(() => {
    const m: Record<string, Record<string, number>> = {};
    for (const emp of filteredEmployees) {
      const row = entries[emp.id] ?? {};
      const empWeek = empWeekly[emp.id] ?? {};
      const jobWeek = (emp.job_position_id ? jobWeekly[emp.job_position_id] : undefined) ?? {};
      m[emp.id] = {};
      for (let d = 1; d <= daysInMonth; d++) {
        const dayIso = isoDay(year, month, d);
        const jsDay = new Date(dayIso + "T12:00:00").getDay();
        const isoDow = jsDay === 0 ? 7 : jsDay;
        const st = row[dayIso] ? shiftById.get(row[dayIso]) : undefined;
        const week = empWeek[isoDow] ?? jobWeek[isoDow];
        let hours = 0;
        if (st && st.counts_as_work && st.start_time && st.end_time) {
          // Turno programado en Turnos, descontando desayuno y almuerzo del calendario del cargo/empleado.
          hours = shiftHours(st);
          const breakfastMin = week?.breakfast_duration_minutes ?? 0;
          const lunchMin = week?.lunch_duration_minutes ?? 0;
          if (breakfastMin + lunchMin > 0) {
            hours -= (breakfastMin + lunchMin) / 60;
          } else if (st.lunch_deducts_hours && (st.lunch_break_minutes ?? 0) > 0) {
            hours -= st.lunch_break_minutes / 60;
          }
        } else if (week?.is_working_day && week.start_time && week.end_time) {
          // Sin turno programado: programación según el calendario del cargo (horario semanal).
          hours =
            timeRangeHours(week.start_time, week.end_time) -
            ((week.breakfast_duration_minutes ?? 0) + (week.lunch_duration_minutes ?? 0)) / 60;
        }
        m[emp.id][dayIso] = Math.max(0, Math.round(hours * 100) / 100);
      }
    }
    return m;
  }, [filteredEmployees, entries, shiftById, daysInMonth, year, month, empWeekly, jobWeekly]);

  const totals = useMemo(() => {
    const byEmp: Record<string, { w: number; s: number }> = {};
    for (const emp of filteredEmployees) {
      let w = 0;
      let s = 0;
      for (let d = 1; d <= daysInMonth; d++) {
        const dayIso = isoDay(year, month, d);
        w += worked[emp.id]?.[dayIso] ?? 0;
        s += scheduledByEmp[emp.id]?.[dayIso] ?? 0;
      }
      byEmp[emp.id] = { w, s };
    }
    return byEmp;
  }, [filteredEmployees, worked, scheduledByEmp, daysInMonth, year, month]);

  const scopeLabel = employeeId
    ? `Empleado: ${filteredEmployees[0]?.full_name ?? ""}`
    : clientId
      ? `Cliente: ${clients.find((c) => c.id === clientId)?.name ?? ""}`
      : "Todos los empleados";

  const exportPdf = async (preview = false) => {
    setPrinting(true);
    await runPdfAction(() => generateAttendanceReportPdf({
      employees: filteredEmployees.map((e) => ({
        id: e.id,
        full_name: e.full_name,
        document_id: e.document_id,
      })),
      worked,
      scheduled: scheduledByEmp,
      year,
      month,
      company,
      holidayDates: Array.from(holidays),
      employeeClientNames,
      scopeLabel,
    }), preview);
    setPrinting(false);
  };

  const exportExcel = async () => {
    setExporting(true);
    const dayCols = Array.from({ length: daysInMonth }, (_, i) => ({
      header: String(i + 1),
      key: `d${i + 1}`,
      width: 6,
    }));
    const cols = [
      { header: "Empleado", key: "empleado", width: 28 },
      { header: "Cliente", key: "cliente", width: 22 },
      { header: "Concepto", key: "concepto", width: 14 },
      ...dayCols,
      { header: "Total mes", key: "total", width: 10 },
    ];
    const rows: Record<string, unknown>[] = [];
    for (const emp of filteredEmployees) {
      for (const concepto of ["Marcado", "Programado", "Diferencia"] as const) {
        const row: Record<string, unknown> = {
          empleado: concepto === "Marcado" ? emp.full_name : "",
          cliente: concepto === "Marcado" ? (employeeClientNames[emp.id] ?? "—") : "",
          concepto,
          total: "",
        };
        for (let d = 1; d <= daysInMonth; d++) {
          const dayIso = isoDay(year, month, d);
          const w = worked[emp.id]?.[dayIso] ?? 0;
          const s = scheduledByEmp[emp.id]?.[dayIso] ?? 0;
          const val = concepto === "Marcado" ? w : concepto === "Programado" ? s : w - s;
          row[`d${d}`] = val ? Math.round(val * 100) / 100 : "";
        }
        const tw = totals[emp.id]?.w ?? 0;
        const ts = totals[emp.id]?.s ?? 0;
        row.total = concepto === "Marcado" ? tw : concepto === "Programado" ? ts : tw - ts;
        row.total = row.total ? Math.round((row.total as number) * 100) / 100 : "";
        rows.push(row);
      }
    }
    await exportToExcel("Reporte de marcaciones", cols, rows, `reporte-marcaciones-${year}-${String(month).padStart(2, "0")}`, company);
    setExporting(false);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="text-base">Reporte mensual de marcaciones</CardTitle>
            <CardDescription>{monthLabel}</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" disabled={printing || loading} onClick={() => exportPdf()}>
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              PDF
            </Button>
            <Button variant="outline" size="sm" disabled={printing || loading} onClick={() => exportPdf(true)}>
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
              Ver
            </Button>
            <Button variant="outline" size="sm" disabled={exporting || loading} onClick={exportExcel}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              Excel
            </Button>
            <InactiveEmployeesReportButton company={company} scopeLabel="asistencia" className="h-9" />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Mes</Label>
            <MonthPicker year={year} month={month} onYear={setYear} onMonth={setMonth} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Área</Label>
            <Select value={areaId} onValueChange={(v) => setAreaId(v === "__all" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Todas</SelectItem>
                {areas.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Cargo</Label>
            <Select value={positionId} onValueChange={(v) => setPositionId(v === "__all" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Todos</SelectItem>
                {jobPositions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Cliente</Label>
            <Select value={clientId} onValueChange={(v) => setClientId(v === "__all" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Todos</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Empleado</Label>
            <Select value={employeeId} onValueChange={(v) => setEmployeeId(v === "__all" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Todos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Todos</SelectItem>
                {filteredEmployees.map((e) => (
                  <SelectItem key={e.id} value={e.id}>
                    {e.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-1">
            <Label className="text-xs text-muted-foreground">Buscar</Label>
            <Input
              placeholder="Nombre o documento"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : filteredEmployees.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No hay empleados para los filtros seleccionados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table className="border-collapse">
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-10 min-w-[160px] bg-card">Empleado</TableHead>
                  <TableHead className="min-w-[120px]">Cliente</TableHead>
                  <TableHead className="min-w-[90px]">Concepto</TableHead>
                  {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                    const dayIso = isoDay(year, month, d);
                    const isSun = new Date(dayIso + "T00:00:00").getDay() === 0;
                    const isHol = holidays.has(dayIso);
                    return (
                      <TableHead
                        key={d}
                        className={`h-8 w-9 text-center text-xs ${
                          isHol ? "text-warning" : isSun ? "text-destructive" : ""
                        }`}
                      >
                        {d}
                      </TableHead>
                    );
                  })}
                  <TableHead className="text-center">Total mes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((emp) => {
                  const wRow = worked[emp.id] ?? {};
                  const sRow = scheduledByEmp[emp.id] ?? {};
                  const t = totals[emp.id] ?? { w: 0, s: 0 };
                  return (
                    <ReportEmployeeRows
                      key={emp.id}
                      name={emp.full_name}
                      photoUrl={emp.photo_url}
                      clientName={employeeClientNames[emp.id] ?? "—"}
                      wRow={wRow}
                      sRow={sRow}
                      year={year}
                      month={month}
                      daysInMonth={daysInMonth}
                      totals={t}
                    />
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ReportEmployeeRows({
  name,
  photoUrl,
  clientName,
  wRow,
  sRow,
  year,
  month,
  daysInMonth,
  totals,
}: {
  name: string;
  photoUrl?: string | null;
  clientName: string;
  wRow: Record<string, number>;
  sRow: Record<string, number>;
  year: number;
  month: number;
  daysInMonth: number;
  totals: { w: number; s: number };
}) {
  const fmt = (n: number) => (n ? String(Math.round(n * 100) / 100) : "");
  const rows: { concepto: string; get: (d: number) => number; total: number; rowClass: string }[] = [
    { concepto: "Marcado", get: (d) => wRow[isoDay(year, month, d)] ?? 0, total: totals.w, rowClass: "bg-muted/20" },
    { concepto: "Programado", get: (d) => sRow[isoDay(year, month, d)] ?? 0, total: totals.s, rowClass: "" },
    {
      concepto: "Diferencia",
      // Diferencia = Marcado − Programado (negativo si programado > marcado; positivo si marcado > programado)
      get: (d) => (wRow[isoDay(year, month, d)] ?? 0) - (sRow[isoDay(year, month, d)] ?? 0),
      total: totals.w - totals.s,
      rowClass: "font-medium",
    },
  ];
  return (
    <>
      {rows.map((r, idx) => (
        <TableRow key={`${name}-${r.concepto}`} className={r.rowClass}>
          <TableCell className="sticky left-0 z-10 bg-card text-sm">
            {idx === 0 ? <EmployeeAvatar name={name} photoUrl={photoUrl} /> : ""}
          </TableCell>
          <TableCell className="text-sm text-muted-foreground">{idx === 0 ? clientName : ""}</TableCell>
          <TableCell className="text-xs text-muted-foreground">{r.concepto}</TableCell>
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
            const v = r.get(d);
            const cls =
              r.concepto === "Diferencia" && v < 0
                ? "text-destructive"
                : r.concepto === "Diferencia" && v > 0
                  ? "text-primary"
                  : "";
            return (
              <TableCell key={d} className={`p-1 text-center text-[10px] ${cls}`}>
                {fmt(v)}
              </TableCell>
            );
          })}
          <TableCell className="text-center text-xs font-medium">{fmt(r.total)}</TableCell>
        </TableRow>
      ))}
    </>
  );
}

function MonthPicker({
  year,
  month,
  onYear,
  onMonth,
}: {
  year: number;
  month: number;
  onYear: (y: number) => void;
  onMonth: (m: number) => void;
}) {
  const label = new Date(year, month - 1, 1).toLocaleDateString("es-CO", { month: "long", year: "numeric" });
  const move = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    onMonth(m);
    onYear(y);
  };
  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="icon" className="h-9 w-9" onClick={() => move(-1)}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="flex-1 text-center text-sm font-medium">{label}</span>
      <Button type="button" variant="outline" size="icon" className="h-9 w-9" onClick={() => move(1)}>
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pestaña: Alertas (marcaciones faltantes: ingreso y/o salida)        */
/* ------------------------------------------------------------------ */

type Alert = {
  employeeId: string;
  employeeName: string;
  photoUrl: string | null;
  documentId: string | null;
  jobPositionName: string | null;
  clientSite: string;
  scheduledStart: string;
  scheduledEnd: string;
  delayMinutes: number;
  missingType: "ingreso" | "salida";
};

function AlertsTab({ company }: { company: CompanyProfile | null }) {
  const isSpecial = useSpecialMode();
  const today = localDateStr(new Date());
  const [date, setDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [tolerancia, setTolerancia] = useState(15);

  useEffect(() => {
    supabase
      .from("wage_rate_parameters")
      .select("value")
      .eq("code", "tolerancia_marcacion_minutos")
      .eq("vigencia_year", new Date().getFullYear())
      .maybeSingle()
      .then(({ data }) => {
        if (data && typeof data.value === "number") setTolerancia(Number(data.value));
      });
  }, []);

  const fetchAlerts = useCallback(async () => {
    setLoading(true);
    const [empRes, posRes, schedRes, assignRes, recRes] = await Promise.all([
      supabase.from("employees").select("id, full_name, document_id, job_position_id, photo_url").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
      supabase.from("job_positions").select("id, name"),
      supabase
        .from("monthly_shift_schedules")
        .select("id, employee_id")
        .eq("year", new Date(date + "T00:00:00").getFullYear())
        .eq("month", new Date(date + "T00:00:00").getMonth() + 1),
      supabase
        .from("assignments")
        .select("employee_id, client_id, clients(name)")
        .eq("status", "activa"),
      supabase
        .from("attendance_records")
        .select("employee_id, type")
        .in("type", ["ingreso", "salida"])
        .eq("marked_date", date),
    ]);
    const positionById = new Map((posRes.data ?? []).map((p) => [p.id, p.name]));
    // Empleados que marcaron ingreso / salida ese día.
    const ingresoSet = new Set<string>();
    const salidaSet = new Set<string>();
    for (const r of (recRes.data ?? []) as { employee_id: string; type: string }[]) {
      if (r.type === "ingreso") ingresoSet.add(r.employee_id);
      else if (r.type === "salida") salidaSet.add(r.employee_id);
    }
    // Cliente(s) por empleado.
    const clientByEmp: Record<string, Set<string>> = {};
    for (const a of assignRes.data ?? []) {
      const cn = (a as unknown as { clients: { name: string } | null }).clients?.name;
      if (!cn) continue;
      if (!clientByEmp[a.employee_id]) clientByEmp[a.employee_id] = new Set();
      clientByEmp[a.employee_id].add(cn);
    }

    // Schedule -> employee + entradas de ese día.
    const schedByEmp = new Map<string, string>();
    for (const s of schedRes.data ?? []) schedByEmp.set(s.employee_id, s.id);
    const schedIds = Array.from(new Set(schedByEmp.values()));
    let entries: { schedule_id: string; day: string; shift_type_id: string | null }[] = [];
    if (schedIds.length > 0) {
      const { data: entryRows } = await supabase
        .from("monthly_shift_entries")
        .select("schedule_id, day, shift_type_id")
        .in("schedule_id", schedIds)
        .eq("day", date);
      entries = entryRows ?? [];
    }
    const empBySchedule = new Map<string, string>();
    for (const [eid, sid] of schedByEmp) empBySchedule.set(sid, eid);
    const shiftByEmp = new Map<string, string | null>();
    for (const e of entries) {
      const eid = empBySchedule.get(e.schedule_id);
      if (eid) shiftByEmp.set(eid, e.shift_type_id);
    }

    // Cargar los shift_types de los turnos del día.
    const shiftIds = Array.from(new Set([...shiftByEmp.values()].filter(Boolean) as string[]));
    let shiftTypes: ShiftType[] = [];
    if (shiftIds.length > 0) {
      const { data: stRows } = await supabase.from("shift_types").select("*").in("id", shiftIds);
      shiftTypes = stRows ?? [];
    }
    const shiftById = new Map(shiftTypes.map((s) => [s.id, s]));

    const now = Date.now();
    const list: Alert[] = [];
    for (const emp of empRes.data ?? []) {
      const stId = shiftByEmp.get(emp.id);
      if (!stId) continue;
      const st = shiftById.get(stId);
      if (!st || !st.counts_as_work || !st.start_time) continue;
      const clientSite = clientByEmp[emp.id] ? Array.from(clientByEmp[emp.id]).join(", ") : "—";
      const scheduledStart = st.start_time.slice(0, 5);
      const scheduledEnd = st.end_time?.slice(0, 5) ?? "—";
      const hasIngreso = ingresoSet.has(emp.id);
      const hasSalida = salidaSet.has(emp.id);

      if (!hasIngreso) {
        // Falta ingreso: alertar tras superar la tolerancia sobre la hora de inicio.
        const startDateTime = new Date(`${date}T${st.start_time.slice(0, 5)}:00`).getTime();
        if (Number.isNaN(startDateTime)) continue;
        if (now < startDateTime + tolerancia * 60000) continue; // aún dentro de tolerancia o turno futuro
        const delay = Math.max(0, Math.floor((now - startDateTime) / 60000));
        list.push({
          employeeId: emp.id,
          employeeName: emp.full_name,
          photoUrl: emp.photo_url ?? null,
          documentId: emp.document_id ?? null,
          jobPositionName: emp.job_position_id ? positionById.get(emp.job_position_id) ?? null : null,
          clientSite,
          scheduledStart,
          scheduledEnd,
          delayMinutes: delay,
          missingType: "ingreso",
        });
      } else if (!hasSalida && st.end_time) {
        // Tiene ingreso pero falta salida: alertar tras la ventana de salida.
        let endDateTime = new Date(`${date}T${st.end_time.slice(0, 5)}:00`).getTime();
        if (Number.isNaN(endDateTime)) continue;
        // Turno que cruza medianoche: la salida cae al día siguiente.
        if (st.crosses_midnight || (st.end_time && st.start_time && st.end_time <= st.start_time)) {
          endDateTime += 24 * 3600000;
        }
        const exitWindow = st.exit_window_minutes ?? 15;
        if (now < endDateTime + exitWindow * 60000) continue; // aún dentro de ventana de salida
        const delay = Math.max(0, Math.floor((now - endDateTime) / 60000));
        list.push({
          employeeId: emp.id,
          employeeName: emp.full_name,
          photoUrl: emp.photo_url ?? null,
          documentId: emp.document_id ?? null,
          jobPositionName: emp.job_position_id ? positionById.get(emp.job_position_id) ?? null : null,
          clientSite,
          scheduledStart,
          scheduledEnd,
          delayMinutes: delay,
          missingType: "salida",
        });
      }
      // Si marcó ingreso y salida, no hay alerta.
    }
    list.sort((a, b) => {
      if (a.missingType !== b.missingType) return a.missingType === "ingreso" ? -1 : 1;
      return b.delayMinutes - a.delayMinutes;
    });
    setAlerts(list);
    setLoading(false);
  }, [date, tolerancia]);

  useEffect(() => {
    fetchAlerts();
  }, [fetchAlerts]);

  const dateLabel = new Date(date + "T00:00:00").toLocaleDateString("es-CO", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

  const exportPdf = async (preview = false) => {
    setPrinting(true);
    await runPdfAction(() => generateAttendanceAlertsPdf({
      alerts,
      dateLabel,
      company,
    }), preview);
    setPrinting(false);
  };

  const exportExcel = async () => {
    setExporting(true);
    await exportToExcel(
      "Alertas de marcación",
      [
        { header: "Empleado", key: "empleado", width: 28 },
        { header: "Documento", key: "documento", width: 16 },
        { header: "Cargo", key: "cargo", width: 22 },
        { header: "Cliente / Sede esperado", key: "cliente", width: 28 },
        { header: "Falta", key: "falta", width: 12 },
        { header: "Ingreso prog.", key: "ingreso", width: 14 },
        { header: "Salida prog.", key: "salida", width: 14 },
        { header: "Retraso (min)", key: "retraso", width: 14 },
      ],
      alerts.map((a) => ({
        empleado: a.employeeName,
        documento: a.documentId ?? "",
        cargo: a.jobPositionName ?? "",
        cliente: a.clientSite,
        falta: a.missingType === "ingreso" ? "Ingreso" : "Salida",
        ingreso: a.scheduledStart,
        salida: a.scheduledEnd,
        retraso: a.delayMinutes,
      })),
      `alertas-marcacion-${date}`,
      company
    );
    setExporting(false);
  };

  const sinIngresoCount = alerts.filter((a) => a.missingType === "ingreso").length;
  const sinSalidaCount = alerts.filter((a) => a.missingType === "salida").length;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4" />
              Alertas: marcaciones faltantes
              {sinIngresoCount > 0 && <Badge variant="destructive">Sin ingreso: {sinIngresoCount}</Badge>}
              {sinSalidaCount > 0 && <Badge variant="warning">Sin salida: {sinSalidaCount}</Badge>}
            </CardTitle>
            <CardDescription>
              Empleados con turno programado el día seleccionado que no marcaron ingreso (tras{" "}
              {tolerancia} min de tolerancia) o que marcaron ingreso pero no registraron salida tras
              la ventana de salida de su turno.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Día</Label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
            </div>
            <Button variant="outline" size="sm" disabled={printing || loading} onClick={() => exportPdf()}>
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              PDF
            </Button>
            <Button variant="outline" size="sm" disabled={printing || loading} onClick={() => exportPdf(true)}>
              {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
              Ver
            </Button>
            <Button variant="outline" size="sm" disabled={exporting || loading} onClick={exportExcel}>
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              Excel
            </Button>
            <InactiveEmployeesReportButton company={company} scopeLabel="alertas-asistencia" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : alerts.length === 0 ? (
          <div className="flex items-center gap-2 py-8 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="h-5 w-5 text-primary" />
            Sin alertas: todos los empleados con turno marcaron su ingreso y salida.
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empleado</TableHead>
                <TableHead>Documento</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>Cliente / Sede esperado</TableHead>
                <TableHead>Falta</TableHead>
                <TableHead>Ingreso prog.</TableHead>
                <TableHead>Salida prog.</TableHead>
                <TableHead className="text-right">Retraso (min)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {alerts.map((a) => (
                <TableRow key={a.employeeId + "-" + a.missingType}>
                  <TableCell>
                    <EmployeeAvatar name={a.employeeName} photoUrl={a.photoUrl} />
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{a.documentId ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{a.jobPositionName ?? "—"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {a.clientSite}
                    </span>
                  </TableCell>
                  <TableCell>
                    {a.missingType === "ingreso" ? (
                      <Badge variant="destructive">Ingreso</Badge>
                    ) : (
                      <Badge variant="warning">Salida</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-sm">{a.scheduledStart}</TableCell>
                  <TableCell className="text-sm">{a.scheduledEnd}</TableCell>
                  <TableCell className="text-right font-medium text-destructive">{a.delayMinutes}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default Attendance;
