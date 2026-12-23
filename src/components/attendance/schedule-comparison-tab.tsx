import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, CalendarClock, Clock, LogIn, LogOut, AlertTriangle } from "lucide-react";
import type { Employee } from "@/lib/types";

interface ScheduleComparisonRow {
  employeeId: string;
  employeeName: string;
  dayOfWeek: number;
  dayLabel: string;
  dateIso: string;
  plannedStart: string | null;
  plannedEnd: string | null;
  breakfastTime: string | null;
  breakfastMinutes: number;
  lunchTime: string | null;
  lunchMinutes: number;
  /** Detalle del cálculo de horas programadas (para el tooltip de la columna Prog.). */
  plannedDetail: string;
  actualIngreso: string | null;
  actualSalida: string | null;
  plannedMinutes: number;
  workedMinutes: number;
  /** Prog. − Trab. (positivo = faltó tiempo; negativo = tiempo extra). */
  differenceMinutes: number;
  isLate: boolean;
  isWorkingDay: boolean;
}

interface WeeklySchedule {
  day_of_week: number;
  is_working_day: boolean;
  start_time: string | null;
  end_time: string | null;
  breakfast_time: string | null;
  breakfast_duration_minutes: number;
  lunch_time: string | null;
  lunch_duration_minutes: number;
}

const DAYS = [
  { num: 1, label: "Lunes" },
  { num: 2, label: "Martes" },
  { num: 3, label: "Miércoles" },
  { num: 4, label: "Jueves" },
  { num: 5, label: "Viernes" },
  { num: 6, label: "Sábado" },
  { num: 7, label: "Domingo" },
];

function timeToMinutes(t: string | null): number | null {
  if (!t) return null;
  const parts = t.split("T");
  const timePart = parts[parts.length - 1];
  const [h, m] = timePart.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

function minutesToLabel(min: number): string {
  if (min <= 0) return "0h";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

/** Igual que minutesToLabel pero conserva el signo (para diferencias). */
function signedMinutesLabel(min: number): string {
  const rounded = Math.round(min);
  if (rounded === 0) return "0h";
  return `${rounded > 0 ? "+" : "−"}${minutesToLabel(Math.abs(rounded))}`;
}

/** Texto de la hora y duración de un descanso (desayuno / almuerzo). */
function mealLabel(time: string | null, minutes: number): string {
  if (!time && !minutes) return "—";
  if (time && minutes) return `${formatTimeShort(time)} (${minutesToLabel(minutes)})`;
  if (time) return formatTimeShort(time);
  return minutesToLabel(minutes);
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

function formatTimeShort(t: string | null): string {
  if (!t) return "—";
  return t.slice(0, 5);
}

function isoDateOfDaysAgo(daysAgo: number): string {
  // Fechar en hora Bogotá (las marcaciones guardan marked_date en America/Bogota).
  const todayIso = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
  const [y, m, d] = todayIso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() - daysAgo);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function ScheduleComparisonTab() {
  const isSpecial = useSpecialMode();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [schedules, setSchedules] = useState<Record<string, WeeklySchedule[]>>({});
  const [records, setRecords] = useState<Record<string, { type: string; marked_at: string; marked_date: string }[]>>({});
  const [clientId, setClientId] = useState("all");
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [daysRange, setDaysRange] = useState(7);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [empRes, cliRes, schedRes, assignRes] = await Promise.all([
        supabase.from("employees").select("*").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
        supabase.from("clients").select("id, name").eq("status", "activo").eq("is_special", isSpecial).order("name"),
        supabase.from("employee_weekly_schedules").select("*"),
        supabase.from("assignments").select("employee_id, client_id").eq("status", "activa"),
      ]);

      const empList = (empRes.data as Employee[]) ?? [];
      const cliList = (cliRes.data as { id: string; name: string }[]) ?? [];
      setClients(cliList);

      // Filtrar empleados por cliente si hay filtro
      let filteredEmps = empList;
      if (clientId !== "all") {
        const empIdsByClient = new Set(
          ((assignRes.data as { employee_id: string; client_id: string }[]) ?? [])
            .filter((a) => a.client_id === clientId)
            .map((a) => a.employee_id)
        );
        filteredEmps = empList.filter((e) => empIdsByClient.has(e.id));
      }
      setEmployees(filteredEmps);

      // Indexar horarios por empleado
      const schedMap: Record<string, WeeklySchedule[]> = {};
      for (const s of (schedRes.data as WeeklySchedule[]) ?? []) {
        if (!schedMap[s.day_of_week]) schedMap[s.day_of_week] = [];
        if (!schedMap[`__${s.day_of_week}`]) schedMap[`__${s.day_of_week}`] = [];
        const empKey = (s as { employee_id?: string }).employee_id;
        if (empKey) {
          if (!schedMap[empKey]) schedMap[empKey] = [];
          schedMap[empKey].push(s);
        }
      }
      // Reorganizar por employee_id
      const byEmp: Record<string, WeeklySchedule[]> = {};
      for (const s of (schedRes.data as (WeeklySchedule & { employee_id: string })[]) ?? []) {
        if (!byEmp[s.employee_id]) byEmp[s.employee_id] = [];
        byEmp[s.employee_id].push(s);
      }
      setSchedules(byEmp);

      // Cargar marcaciones de los últimos N días
      const startDate = isoDateOfDaysAgo(daysRange - 1);
      const recRes = await supabase
        .from("attendance_records")
        .select("employee_id, type, marked_at, marked_date")
        .gte("marked_date", startDate)
        .order("marked_at", { ascending: true });

      const recMap: Record<string, { type: string; marked_at: string; marked_date: string }[]> = {};
      for (const r of (recRes.data as { employee_id: string; type: string; marked_at: string; marked_date: string }[]) ?? []) {
        if (!recMap[r.employee_id]) recMap[r.employee_id] = [];
        recMap[r.employee_id].push({ type: r.type, marked_at: r.marked_at, marked_date: r.marked_date });
      }
      setRecords(recMap);
      setLoading(false);
    };
    load();
  }, [isSpecial, clientId, daysRange]);

  // Construir filas de comparación para los últimos N días
  const comparisonRows: ScheduleComparisonRow[] = useMemo(() => {
    const rows: ScheduleComparisonRow[] = [];
    for (let i = daysRange - 1; i >= 0; i--) {
      const dateIso = isoDateOfDaysAgo(i);
      const date = new Date(dateIso + "T12:00:00");
      // ISO day: 1=Lun ... 7=Dom
      const jsDay = date.getDay();
      const isoDay = jsDay === 0 ? 7 : jsDay;
      const dayLabel = DAYS.find((d) => d.num === isoDay)?.label ?? "—";

      for (const emp of employees) {
        const empSched = schedules[emp.id] ?? [];
        const daySched = empSched.find((s) => s.day_of_week === isoDay);
        const empRecs = (records[emp.id] ?? []).filter((r) => r.marked_date === dateIso);

        const ingreso = empRecs.find((r) => r.type === "ingreso");
        const salida = empRecs.find((r) => r.type === "salida");

        const plannedStart = daySched?.start_time ?? null;
        const plannedEnd = daySched?.end_time ?? null;
        const isWorkingDay = daySched?.is_working_day ?? false;
        const breakfastTime = isWorkingDay ? daySched?.breakfast_time ?? null : null;
        const lunchTime = isWorkingDay ? daySched?.lunch_time ?? null : null;
        const breakfastMinutes = isWorkingDay ? daySched?.breakfast_duration_minutes ?? 0 : 0;
        const lunchMinutes = isWorkingDay ? daySched?.lunch_duration_minutes ?? 0 : 0;
        const actualIngreso = ingreso?.marked_at ?? null;
        const actualSalida = salida?.marked_at ?? null;

        // Minutos planificados (salida - ingreso - descansos)
        let plannedMin = 0;
        if (isWorkingDay && plannedStart && plannedEnd) {
          const s = timeToMinutes(plannedStart);
          let e = timeToMinutes(plannedEnd);
          if (s != null && e != null) {
            if (e <= s) e += 24 * 60;
            plannedMin = Math.max(0, e - s - breakfastMinutes - lunchMinutes);
          }
        }

        // Detalle del cálculo para el tooltip de la columna Prog.
        let plannedDetail = "Sin horario programado";
        if (isWorkingDay && plannedStart && plannedEnd) {
          const parts = [`${formatTimeShort(plannedStart)} a ${formatTimeShort(plannedEnd)}`];
          if (breakfastMinutes > 0) parts.push(`desayuno ${minutesToLabel(breakfastMinutes)}`);
          if (lunchMinutes > 0) parts.push(`almuerzo ${minutesToLabel(lunchMinutes)}`);
          plannedDetail = `${parts.join(" − ")} = ${minutesToLabel(plannedMin)}`;
        }

        // Minutos trabajados reales: Salida marcada − Ingreso marcado
        let workedMin = 0;
        if (actualIngreso && actualSalida) {
          const diff = (new Date(actualSalida).getTime() - new Date(actualIngreso).getTime()) / 60000;
          workedMin = Math.max(0, Math.round(diff));
        }

        // ¿Llegó tarde? (más de 5 min después del ingreso planificado)
        let isLate = false;
        if (plannedStart && actualIngreso) {
          const plannedStartMin = timeToMinutes(plannedStart);
          const actualStartMin = timeToMinutes(actualIngreso.slice(11, 16));
          if (plannedStartMin != null && actualStartMin != null) {
            isLate = actualStartMin > plannedStartMin + 5;
          }
        }

        rows.push({
          employeeId: emp.id,
          employeeName: emp.full_name,
          dayOfWeek: isoDay,
          dayLabel,
          dateIso,
          plannedStart,
          plannedEnd,
          breakfastTime,
          breakfastMinutes,
          lunchTime,
          lunchMinutes,
          plannedDetail,
          actualIngreso,
          actualSalida,
          plannedMinutes: plannedMin,
          workedMinutes: workedMin,
          // Diferencia = horas trabajadas (Trab.) − horas programadas (Prog.)
          // Negativo si Programado > Marcado; positivo si Marcado > Programado.
          differenceMinutes: workedMin - plannedMin,
          isLate,
          isWorkingDay,
        });
      }
    }
    return rows;
  }, [employees, schedules, records, daysRange]);

  // Resumen por empleado
  const summaryByEmployee = useMemo(() => {
    const map: Record<string, { name: string; planned: number; worked: number; lateCount: number; days: number }> = {};
    for (const r of comparisonRows) {
      if (!map[r.employeeId]) {
        map[r.employeeId] = { name: r.employeeName, planned: 0, worked: 0, lateCount: 0, days: 0 };
      }
      map[r.employeeId].planned += r.plannedMinutes;
      map[r.employeeId].worked += r.workedMinutes;
      if (r.isLate) map[r.employeeId].lateCount++;
      if (r.isWorkingDay) map[r.employeeId].days++;
    }
    return Object.entries(map).map(([id, v]) => ({ id, ...v }));
  }, [comparisonRows]);

  const totalPlanned = summaryByEmployee.reduce((s, e) => s + e.planned, 0);
  const totalWorked = summaryByEmployee.reduce((s, e) => s + e.worked, 0);
  const totalLate = summaryByEmployee.reduce((s, e) => s + e.lateCount, 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Cliente</label>
          <Select value={clientId} onValueChange={setClientId}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">Periodo</label>
          <Select value={String(daysRange)} onValueChange={(v) => setDaysRange(Number(v))}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Últimos 7 días</SelectItem>
              <SelectItem value="14">Últimos 14 días</SelectItem>
              <SelectItem value="30">Últimos 30 días</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* KPIs de resumen */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <CalendarClock className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-bold text-foreground">{minutesToLabel(totalPlanned)}</p>
              <p className="text-xs text-muted-foreground">Horas planificadas</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Clock className="h-8 w-8 text-success" />
            <div>
              <p className="text-2xl font-bold text-foreground">{minutesToLabel(totalWorked)}</p>
              <p className="text-xs text-muted-foreground">Horas trabajadas</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <AlertTriangle className="h-8 w-8 text-destructive" />
            <div>
              <p className="text-2xl font-bold text-foreground">{totalLate}</p>
              <p className="text-xs text-muted-foreground">Llegadas tarde</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <LogIn className="h-8 w-8 text-primary" />
            <div>
              <p className="text-2xl font-bold text-foreground">{signedMinutesLabel(totalWorked - totalPlanned)}</p>
              <p className="text-xs text-muted-foreground">Diferencia total (Trab. − Prog.)</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabla de comparación detallada */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Comparación horario vs. marcaciones</CardTitle>
          <CardDescription>
            Hora de ingreso/salida parametrizada (desde el empleado) vs. hora marcada real. La diferencia se totaliza por día.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {comparisonRows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin datos para mostrar.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Día</TableHead>
                  <TableHead>Fecha</TableHead>
                  <TableHead className="text-center">¿Labora?</TableHead>
                  <TableHead>Ingreso prog.</TableHead>
                  <TableHead>Ingreso marc.</TableHead>
                  <TableHead>Salida prog.</TableHead>
                  <TableHead>Salida marc.</TableHead>
                  <TableHead>Desayuno</TableHead>
                  <TableHead>Almuerzo</TableHead>
                  <TableHead className="text-right">Prog.</TableHead>
                  <TableHead className="text-right">Trab.</TableHead>
                  <TableHead className="text-right">Diferencia</TableHead>
                  <TableHead className="text-center">Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {comparisonRows.filter((r) => r.isWorkingDay || r.actualIngreso || r.actualSalida).map((r, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-medium">{r.employeeName}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.dayLabel}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.dateIso}</TableCell>
                    <TableCell className="text-center">
                      {r.isWorkingDay ? <Badge variant="default">Sí</Badge> : <Badge variant="secondary">No</Badge>}
                    </TableCell>
                    <TableCell className="text-sm">{formatTimeShort(r.plannedStart)}</TableCell>
                    <TableCell className="text-sm">
                      {r.actualIngreso ? (
                        <span className="inline-flex items-center gap-1">
                          <LogIn className="h-3 w-3 text-primary" />
                          {formatTime(r.actualIngreso)}
                        </span>
                      ) : "—"}
                    </TableCell>
                    <TableCell className="text-sm">{formatTimeShort(r.plannedEnd)}</TableCell>
                    <TableCell className="text-sm">
                      {r.actualSalida ? (
                        <span className="inline-flex items-center gap-1">
                          <LogOut className="h-3 w-3 text-muted-foreground" />
                          {formatTime(r.actualSalida)}
                        </span>
                      ) : "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {mealLabel(r.breakfastTime, r.breakfastMinutes)}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {mealLabel(r.lunchTime, r.lunchMinutes)}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      <span
                        title={r.plannedDetail}
                        className="cursor-help underline decoration-dotted decoration-muted-foreground/50 underline-offset-4"
                      >
                        {minutesToLabel(r.plannedMinutes)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right text-sm">{minutesToLabel(r.workedMinutes)}</TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={
                          r.differenceMinutes > 0
                            ? "success"
                            : r.differenceMinutes < 0
                            ? "destructive"
                            : "secondary"
                        }
                        title={`Trab. − Prog.: ${minutesToLabel(r.workedMinutes)} − ${minutesToLabel(r.plannedMinutes)}`}
                      >
                        {signedMinutesLabel(r.differenceMinutes)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center">
                      {r.isLate ? (
                        <Badge variant="destructive" title="Llegó tarde">Tarde</Badge>
                      ) : r.actualIngreso ? (
                        <Badge variant="success">OK</Badge>
                      ) : (
                        <Badge variant="secondary">—</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Resumen por empleado */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumen por empleado</CardTitle>
          <CardDescription>Total de horas planificadas vs. trabajadas en el periodo.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          {summaryByEmployee.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin datos para mostrar.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead className="text-right">Días lab.</TableHead>
                  <TableHead className="text-right">Horas prog.</TableHead>
                  <TableHead className="text-right">Horas trab.</TableHead>
                  <TableHead className="text-right">Diferencia</TableHead>
                  <TableHead className="text-right">Tardanzas</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summaryByEmployee.map((e) => {
                  const difference = e.worked - e.planned;
                  return (
                    <TableRow key={e.id}>
                      <TableCell className="font-medium">{e.name}</TableCell>
                      <TableCell className="text-right text-sm">{e.days}</TableCell>
                      <TableCell className="text-right text-sm">{minutesToLabel(e.planned)}</TableCell>
                      <TableCell className="text-right text-sm">{minutesToLabel(e.worked)}</TableCell>
                      <TableCell className="text-right">
                        <Badge
                          variant={difference > 0 ? "success" : difference < 0 ? "destructive" : "secondary"}
                          title={`Trab. − Prog.: ${minutesToLabel(e.worked)} − ${minutesToLabel(e.planned)}`}
                        >
                          {signedMinutesLabel(difference)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {e.lateCount > 0 ? (
                          <Badge variant="destructive">{e.lateCount}</Badge>
                        ) : (
                          <Badge variant="success">0</Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
