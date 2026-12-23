import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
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
import { PayrollTraceDialog, type PayrollTraceDay } from "@/components/payroll/payroll-trace-dialog";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_PAYROLL_RUNS,
  type Assignment,
  type Client,
  type Employee,
  type PayrollEvent,
  type PayrollEventTypeCatalog,
  type PayrollRun,
  type PayrollRunLine,
  type ServiceCosting,
  type ShiftType,
} from "@/lib/types";
import {
  buildPayrollRunLine,
  type EnginePayrollEvent,
  type EnginePeriodSettings,
  type EngineShiftEntry,
  type EngineShiftType,
  type WageParams,
} from "@/lib/payroll-engine";
import { consolidatePayrollLines } from "@/lib/payroll-consolidation";
import {
  generatePayslipPdf,
  generatePayrollRunSummaryPdf,
  runPdfAction,
} from "@/lib/pdf";
import { exportPayrollRunExcel } from "@/lib/excel";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import { can } from "@/lib/access";
import { Calculator, Loader2, FileDown, FileText, Eye, Trash2, Layers, Search } from "lucide-react";

const money = (n: number) => `$ ${Number(n || 0).toLocaleString("es-CO")}`;
const isoOf = (y: number, m: number, d: number) =>
  `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const now = new Date();
const DEFAULT_PERIOD: EnginePeriodSettings = {
  day_start_time: "06:00",
  day_end_time: "21:00",
  night_start_time: "21:00",
  night_end_time: "06:00",
};

type PayPeriod = "primera" | "segunda" | "mensual";
const PAY_PERIOD_LABELS: Record<PayPeriod, string> = {
  primera: "Primera quincena",
  segunda: "Segunda quincena",
  mensual: "Mes completo",
};

const PayrollRuns = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [payPeriod, setPayPeriod] = useState<PayPeriod>("primera");
  const [loading, setLoading] = useState(true);
  const [liquidating, setLiquidating] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [printingPayslip, setPrintingPayslip] = useState<string | null>(null);
  const [printingSummary, setPrintingSummary] = useState(false);
  const [printingConsolidated, setPrintingConsolidated] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [run, setRun] = useState<PayrollRun | null>(null);
  const [lines, setLines] = useState<PayrollRunLine[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [clientFilter, setClientFilter] = useState<string>("");
  const [wageParams, setWageParams] = useState<WageParams>({});
  const [trace, setTrace] = useState<{ name: string; detail: PayrollTraceDay[] } | null>(null);

  const canManage = profile ? CAN_MANAGE_PAYROLL_RUNS.includes(profile.role) && can(profile, "nomina", "liquidacion", "create") : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "nomina", "liquidacion", "delete") : false;
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", {
    month: "long",
    year: "numeric",
  });
  const daysInMonth = new Date(year, month, 0).getDate();
  const dayRange =
    payPeriod === "primera"
      ? { start: 1, end: 15 }
      : payPeriod === "segunda"
        ? { start: 16, end: daysInMonth }
        : undefined;
  const periodFraction = payPeriod === "mensual" ? 1 : 0.5;
  const periodLabel = PAY_PERIOD_LABELS[payPeriod];

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  /** employee_id → cliente activo (última asignación activa). */
  const employeeClientMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const a of assignments) {
      if (a.status === "activa") m.set(a.employee_id, a.client_id);
    }
    return m;
  }, [assignments]);
  /** Clientes que tienen al menos un empleado en la liquidación, para el filtro. */
  const clientOptions = useMemo(() => {
    const ids = new Set<string>();
    for (const line of lines) ids.add(employeeClientMap.get(line.employee_id) ?? "");
    return clients.filter((c) => ids.has(c.id)).sort((a, b) => a.name.localeCompare(b.name));
  }, [clients, lines, employeeClientMap]);

  const fetchRun = async () => {
    setLoading(true);
    const [runRes, empRes, wageRes, cliRes, asgRes] = await Promise.all([
      supabase.from("payroll_runs").select("*").eq("year", year).eq("month", month).eq("pay_period", payPeriod).maybeSingle(),
      supabase.from("employees").select("*").eq("is_special", isSpecial).order("full_name"),
      supabase.from("wage_rate_parameters").select("code, value").eq("vigencia_year", year),
      supabase.from("clients").select("*").eq("is_special", isSpecial).order("name"),
      supabase.from("assignments").select("*"),
    ]);
    const currentRun = (runRes.data ?? null) as PayrollRun | null;
    let linesData: PayrollRunLine[] = [];
    if (currentRun) {
      const { data: ld } = await supabase
        .from("payroll_run_lines")
        .select("*")
        .eq("run_id", currentRun.id);
      linesData = (ld ?? []) as PayrollRunLine[];
    }
    const params: WageParams = {};
    for (const w of wageRes.data ?? []) params[w.code] = Number(w.value);
    setWageParams(params);
    setRun(currentRun);
    setLines(linesData);
    setEmployees(empRes.data ?? []);
    setClients(cliRes.data ?? []);
    setAssignments(asgRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchRun();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month, payPeriod]);

  const handleLiquidate = async () => {
    setLiquidating(true);
    try {
      // 1) Upsert del run (idempotente por empresa/año/mes). Si ya existe una
      // fila en la base (p. ej. por un intento anterior que falló después de
      // crear el run), la reutiliza en vez de intentar crear otra.
      let runId: string = run?.id ?? "";
      if (!runId) {
        const { data: existingRun } = await supabase
          .from("payroll_runs")
          .select("id")
          .eq("year", year)
          .eq("month", month)
          .eq("pay_period", payPeriod)
          .maybeSingle();
        runId = existingRun?.id ?? "";
      }
      if (!runId) {
        const { data: created, error } = await supabase
          .from("payroll_runs")
          .insert({ year, month, pay_period: payPeriod, status: "liquidada", created_by: profile?.id ?? null })
          .select("id")
          .single();
        if (error || !created) throw new Error(error?.message ?? "No se pudo crear la liquidación");
        runId = created.id;
      } else {
        await supabase
          .from("payroll_runs")
          .update({ status: "liquidada", closed_at: new Date().toISOString() })
          .eq("id", runId);
      }

      // 2) Carga de datos maestros del mes.
      const [schedRes, shiftRes, eventRes, eventTypeRes, wageRes, periodRes, specialRes, empRes, costingRes] =
        await Promise.all([
          supabase.from("monthly_shift_schedules").select("id, employee_id").eq("year", year).eq("month", month),
          supabase.from("shift_types").select("*"),
          supabase.from("payroll_events").select("*").eq("status", "aprobada"),
          supabase.from("payroll_event_types").select("*"),
          supabase.from("wage_rate_parameters").select("*").eq("vigencia_year", year),
          supabase.from("payroll_period_settings").select("*").eq("vigencia_year", year).maybeSingle(),
          supabase.from("special_dates").select("date").eq("status", "activo"),
          supabase.from("employees").select("*").eq("status", "activo").eq("is_special", isSpecial),
          supabase.from("service_costing").select("*").eq("status", "activo").eq("applies_to_payroll", true),
        ]);

      // El salario para liquidar se toma del costeo del tipo de servicio elegido para
      // el empleado (Tablas maestras › Nómina › Costeo › Salario del empleado). Si el
      // empleado no tiene un tipo de servicio con costeo, se usa el salario cargado en
      // el empleado (base_salary) como respaldo.
      const costingByServiceType = new Map<string, ServiceCosting>();
      for (const c of (costingRes.data ?? []) as ServiceCosting[]) costingByServiceType.set(c.service_type_id, c);
      const resolveSalary = (emp: Employee): number => {
        const costing = emp.service_type_id ? costingByServiceType.get(emp.service_type_id) : null;
        return costing?.employee_salary ?? emp.base_salary ?? 0;
      };

      const shiftTypeMap = new Map<string, EngineShiftType>();
      for (const s of (shiftRes.data ?? []) as ShiftType[]) {
        shiftTypeMap.set(s.id, {
          id: s.id,
          code: s.code,
          name: s.name,
          color: s.color,
          start_time: s.start_time,
          end_time: s.end_time,
          counts_as_work: s.counts_as_work,
          counts_as_worked_day: s.counts_as_worked_day ?? false,
          applies_night_surcharge: s.applies_night_surcharge,
          applies_sunday_holiday_surcharge: s.applies_sunday_holiday_surcharge,
          applies_overtime_surcharge: s.applies_overtime_surcharge,
        });
      }
      const eventTypeMap = new Map<string, PayrollEventTypeCatalog>();
      for (const t of eventTypeRes.data ?? []) eventTypeMap.set(t.id, t);

      const params: WageParams = {};
      for (const w of wageRes.data ?? []) params[w.code] = Number(w.value);

      const period: EnginePeriodSettings = periodRes.data
        ? {
            day_start_time: periodRes.data.day_start_time.slice(0, 5),
            day_end_time: periodRes.data.day_end_time.slice(0, 5),
            night_start_time: periodRes.data.night_start_time.slice(0, 5),
            night_end_time: periodRes.data.night_end_time.slice(0, 5),
          }
        : DEFAULT_PERIOD;

      const specialDates = new Set((specialRes.data ?? []).map((d) => d.date));

      const scheduleByEmp = new Map<string, string>();
      for (const s of schedRes.data ?? []) scheduleByEmp.set(s.employee_id, s.id);

      // 3) Entradas de turno por empleado.
      const scheduleIds = Array.from(scheduleByEmp.values());
      const entriesByEmp: Record<string, EngineShiftEntry[]> = {};
      if (scheduleIds.length > 0) {
        const { data: entryRows } = await supabase
          .from("monthly_shift_entries")
          .select("schedule_id, day, shift_type_id")
          .in("schedule_id", scheduleIds);
        const empBySchedule = new Map<string, string>();
        for (const [empId, sid] of scheduleByEmp.entries()) empBySchedule.set(sid, empId);
        for (const e of entryRows ?? []) {
          const empId = empBySchedule.get(e.schedule_id);
          if (!empId) continue;
          if (!entriesByEmp[empId]) entriesByEmp[empId] = [];
          entriesByEmp[empId].push({
            date: e.day,
            shift_type: e.shift_type_id ? (shiftTypeMap.get(e.shift_type_id) ?? null) : null,
          });
        }
      }

      // 4) Novedades aprobadas por empleado (solo las que solapan el mes).
      const monthStart = isoOf(year, month, 1);
      const monthEnd = isoOf(year, month, new Date(year, month, 0).getDate());
      const eventsByEmp = new Map<string, EnginePayrollEvent[]>();
      for (const ev of (eventRes.data ?? []) as PayrollEvent[]) {
        const evEnd = ev.end_date ?? ev.start_date;
        if (ev.start_date > monthEnd || evEnd < monthStart) continue;
        const et = ev.event_type_id ? eventTypeMap.get(ev.event_type_id) : null;
        const engineEvent: EnginePayrollEvent = {
          start_date: ev.start_date,
          end_date: ev.end_date,
          hours: ev.hours,
          amount: ev.amount,
          event_type: et
            ? {
                id: et.id,
                code: et.code,
                name: et.name,
                affects_salary: et.affects_salary,
                affects_prestacional: et.affects_prestacional,
                affects_ss: et.affects_ss,
                pays_transport_allowance: et.pays_transport_allowance,
                is_manual: et.is_manual,
              }
            : null,
        };
        const list = eventsByEmp.get(ev.employee_id) ?? [];
        list.push(engineEvent);
        eventsByEmp.set(ev.employee_id, list);
      }

      // 5) Cálculo por empleado.
      const newLines = (empRes.data ?? []).map((emp) => {
        const result = buildPayrollRunLine({
          employee_id: emp.id,
          base_salary: resolveSalary(emp),
          year,
          month,
          dayRange,
          periodFraction,
          shifts: entriesByEmp[emp.id] ?? [],
          events: eventsByEmp.get(emp.id) ?? [],
          period,
          params,
          specialDates,
          nonSalaryBonuses: {
            food_allowance: emp.food_allowance ?? 0,
            performance_bonus: emp.performance_bonus ?? 0,
            special_dates_bonus: emp.special_dates_bonus ?? 0,
            extralegal_allowance: emp.extralegal_allowance ?? 0,
          },
        });
        return { ...result, run_id: runId, detail: result.detail as unknown as PayrollRunLine["detail"] };
      });

      // 6) Reemplazo idempotente de líneas.
      await supabase.from("payroll_run_lines").delete().eq("run_id", runId);
      if (newLines.length > 0) {
        const { error: insErr } = await supabase.from("payroll_run_lines").insert(newLines);
        if (insErr) throw new Error(insErr.message);
      }

      toast.success(`Liquidación de ${monthLabel} — ${periodLabel} calculada`, {
        description: `${newLines.length} empleado(s) liquidados.`,
      });
      await fetchRun();
    } catch (err) {
      toast.error("No se pudo liquidar", { description: (err as Error).message });
      await fetchRun();
    } finally {
      setLiquidating(false);
    }
  };

  const handleDeleteRun = async () => {
    if (!run) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from("payroll_runs").delete().eq("id", run.id);
      if (error) throw new Error(error.message);
      toast.success(`Liquidación de ${monthLabel} — ${periodLabel} eliminada`);
      setDeleteConfirmOpen(false);
      await fetchRun();
    } catch (err) {
      toast.error("No se pudo eliminar la liquidación", { description: (err as Error).message });
    } finally {
      setDeleting(false);
    }
  };

  const handlePayslip = async (line: PayrollRunLine, preview = false) => {
    const emp = employeesMap.get(line.employee_id);
    if (!emp) return;
    setPrintingPayslip(line.employee_id);
    try {
      await runPdfAction(() => generatePayslipPdf({
        employee: emp,
        line,
        year,
        month,
        company: companyProfile,
        wageParams,
        periodLabel,
      }), preview);
    } finally {
      setPrintingPayslip(null);
    }
  };

  const handleSummary = async (preview = false) => {
    if (lines.length === 0) {
      toast.error("No hay liquidación para resumir");
      return;
    }
    setPrintingSummary(true);
    try {
      await runPdfAction(() => generatePayrollRunSummaryPdf({
        lines,
        employees: employees,
        year,
        month,
        company: companyProfile,
        periodLabel,
      }), preview);
    } finally {
      setPrintingSummary(false);
    }
  };

  const handleConsolidatedSummary = async (preview = false) => {
    setPrintingConsolidated(true);
    try {
      const { data: runs } = await supabase
        .from("payroll_runs")
        .select("id")
        .eq("year", year)
        .eq("month", month)
        .in("pay_period", ["primera", "segunda"]);
      const ids = (runs ?? []).map((r) => (r as { id: string }).id);
      if (ids.length === 0) {
        toast.error("No hay quincenas liquidadas para consolidar", {
          description: "Liquidar la primera y/o la segunda quincena primero.",
        });
        return;
      }
      const { data: ld } = await supabase
        .from("payroll_run_lines")
        .select("*")
        .in("run_id", ids);
      const consolidated = consolidatePayrollLines((ld ?? []) as PayrollRunLine[]);
      if (consolidated.length === 0) {
        toast.error("No hay líneas para consolidar");
        return;
      }
      await runPdfAction(() => generatePayrollRunSummaryPdf({
        lines: consolidated,
        employees,
        year,
        month,
        company: companyProfile,
        periodLabel: "Mes completo (consolidado)",
      }), preview);
    } catch (err) {
      toast.error("No se pudo generar el consolidado", { description: (err as Error).message });
    } finally {
      setPrintingConsolidated(false);
    }
  };

  const handleExport = async () => {
    if (lines.length === 0) {
      toast.error("No hay liquidación para exportar");
      return;
    }
    setExporting(true);
    try {
      await exportPayrollRunExcel(lines, employeesMap, year, month, companyProfile, periodLabel);
    } finally {
      setExporting(false);
    }
  };

  const detailOf = (line: PayrollRunLine): PayrollTraceDay[] => {
    if (!line.detail) return [];
    return (line.detail as unknown as PayrollTraceDay[]) ?? [];
  };

  /** Líneas filtradas por nombre/documento del empleado y/o cliente asignado. */
  const filteredLines = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return lines.filter((line) => {
      const emp = employeesMap.get(line.employee_id);
      if (clientFilter) {
        const cid = employeeClientMap.get(line.employee_id);
        if (cid !== clientFilter) return false;
      }
      if (q && emp) {
        const name = (emp.full_name ?? "").toLowerCase();
        const doc = (emp.document_id ?? "").toLowerCase();
        if (!name.includes(q) && !doc.includes(q)) return false;
      }
      return true;
    });
  }, [lines, searchQuery, clientFilter, employeesMap, employeeClientMap]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Liquidación de nómina</h1>
          <p className="text-sm text-muted-foreground">
            Calcula horas, recargos, novedades, seguridad social y provisión de prestaciones a partir
            de los turnos del mes.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <InactiveEmployeesReportButton company={companyProfile} scopeLabel="liquidacion-nomina" />
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Periodo</label>
            <Select value={payPeriod} onValueChange={(v) => setPayPeriod(v as PayPeriod)}>
              <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(PAY_PERIOD_LABELS) as PayPeriod[]).map((p) => (
                  <SelectItem key={p} value={p}>{PAY_PERIOD_LABELS[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Mes</label>
            <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <SelectItem key={m} value={String(m)}>
                    {new Date(year, m - 1, 1).toLocaleDateString("es-CO", { month: "long" })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Año</label>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Array.from({ length: 6 }, (_, i) => now.getFullYear() - 2 + i).map((y) => (
                  <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base capitalize">{monthLabel} — {periodLabel}</CardTitle>
              <CardDescription>
                {run
                  ? `Estado: ${run.status === "liquidada" ? "Liquidada" : "Borrador"}`
                  : "Sin liquidación generada para este periodo."}
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {run && (
                <Badge variant={run.status === "liquidada" ? "success" : "warning"}>
                  {run.status === "liquidada" ? "Liquidada" : "Borrador"}
                </Badge>
              )}
              {canManage && (
                <Button onClick={handleLiquidate} disabled={liquidating}>
                  {liquidating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}
                  {run ? "Reliquidar" : "Liquidar"}
                </Button>
              )}
              <Button variant="outline" onClick={() => handleConsolidatedSummary()} disabled={printingConsolidated}>
                {printingConsolidated ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers className="h-4 w-4" />}
                Resumen consolidado del mes
              </Button>
              <Button variant="outline" onClick={() => handleConsolidatedSummary(true)} disabled={printingConsolidated}>
                {printingConsolidated ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Ver
              </Button>
              <Button variant="outline" onClick={() => handleSummary()} disabled={printingSummary || lines.length === 0}>
                {printingSummary ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
                Resumen de nómina
              </Button>
              <Button variant="outline" onClick={() => handleSummary(true)} disabled={printingSummary || lines.length === 0}>
                {printingSummary ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                Ver
              </Button>
              <Button variant="outline" onClick={handleExport} disabled={exporting || lines.length === 0}>
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                Exportar Excel
              </Button>
              {canDelete && run && (
                <Button
                  variant="outline"
                  className="text-destructive hover:text-destructive"
                  onClick={() => setDeleteConfirmOpen(true)}
                  disabled={deleting}
                >
                  {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                  Eliminar liquidación
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : lines.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No hay liquidación para este periodo. Pulsa "Liquidar" para generarla.
            </p>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nombre o documento"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8"
                  />
                </div>
                <Select value={clientFilter || "none"} onValueChange={(v) => setClientFilter(v === "none" ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Todos los clientes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Todos los clientes</SelectItem>
                    {clientOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="self-center text-xs text-muted-foreground">
                  {filteredLines.length} de {lines.length} empleado(s)
                </p>
              </div>
              <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-24">Acciones</TableHead>
                    <TableHead>Empleado</TableHead>
                    <TableHead className="text-right">Salario base</TableHead>
                    <TableHead className="text-right">Ordinaria</TableHead>
                    <TableHead className="text-right">Extras</TableHead>
                    <TableHead className="text-right">Recargo noct.</TableHead>
                    <TableHead className="text-right">Dominical</TableHead>
                    <TableHead className="text-right">Incapacidad</TableHead>
                    <TableHead className="text-right">Novedades</TableHead>
                    <TableHead className="text-right">Salud</TableHead>
                    <TableHead className="text-right">Pensión</TableHead>
                    <TableHead className="text-right">Neto</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredLines.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={12} className="py-10 text-center text-sm text-muted-foreground">
                        Ningún empleado coincide con la búsqueda.
                      </TableCell>
                    </TableRow>
                  ) : filteredLines.map((line) => {
                    const emp = employeesMap.get(line.employee_id);
                    const nov = line.novedades_bonuses - line.novedades_deductions;
                    const clientName = employeeClientMap.get(line.employee_id)
                      ? clientsMap.get(employeeClientMap.get(line.employee_id)!)?.name ?? null
                      : null;
                    return (
                      <TableRow key={line.id}>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Ver detalle"
                              onClick={() =>
                                setTrace({ name: emp?.full_name ?? "—", detail: detailOf(line) })
                              }
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Desprendible"
                              disabled={printingPayslip === line.employee_id}
                              onClick={() => handlePayslip(line)}
                            >
                              {printingPayslip === line.employee_id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <FileText className="h-4 w-4" />
                              )}
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              title="Ver desprendible"
                              disabled={printingPayslip === line.employee_id}
                              onClick={() => handlePayslip(line, true)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <EmployeeAvatar
                            name={emp?.full_name ?? "—"}
                            photoUrl={emp?.photo_url}
                            subtitle={[emp?.document_id, clientName].filter(Boolean).join(" · ") || undefined}
                          />
                        </TableCell>
                        <TableCell className="text-right text-sm">{money(line.base_salary)}</TableCell>
                        <TableCell className="text-right text-sm">
                          {line.ordinary_hours}h<br />
                          <span className="text-xs text-muted-foreground">{money(line.ordinary_pay)}</span>
                        </TableCell>
                        <TableCell className="text-right text-sm">
                          {money(line.extra_diurna_pay + line.extra_nocturna_pay +
                            line.extra_dominical_diurna_pay + line.extra_dominical_nocturna_pay)}
                        </TableCell>
                        <TableCell className="text-right text-sm">{money(line.recargo_nocturno_pay)}</TableCell>
                        <TableCell className="text-right text-sm">{money(line.dominical_festivo_pay)}</TableCell>
                        <TableCell className="text-right text-sm">{money(line.incapacidad_pay ?? 0)}</TableCell>
                        <TableCell className="text-right text-sm">{money(nov)}</TableCell>
                        <TableCell className="text-right text-sm text-destructive">-{money(line.health_deduction)}</TableCell>
                        <TableCell className="text-right text-sm text-destructive">-{money(line.pension_deduction)}</TableCell>
                        <TableCell className="text-right font-medium">{money(line.net_total)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <PayrollTraceDialog
        open={!!trace}
        onOpenChange={(o) => !o && setTrace(null)}
        employeeName={trace?.name ?? ""}
        concept="Liquidación del mes"
        detail={trace?.detail ?? []}
      />

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar la liquidación de {monthLabel} — {periodLabel}?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán la liquidación y todas sus líneas por empleado. Los turnos programados y
              las novedades del mes no se ven afectados; puedes volver a liquidar cuando quieras.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRun}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PayrollRuns;
