import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import html2canvas from "html2canvas";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import ExcelJS from "exceljs";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  LabelList,
} from "recharts";
import {
  Gauge,
  Users,
  Building2,
  CalendarClock,
  ClipboardList,
  NotebookPen,
  ScrollText,
  FileSignature,
  ClipboardCheck,
  FolderOpen,
  ScanLine,
  FileSpreadsheet,
  Receipt,
  Shirt,
  Award,
  TrendingUp,
  TrendingDown,
  Minus,
  Download,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
} from "lucide-react";
import { IncidenceAnalytics } from "@/components/incidence-analytics";
import { PersonnelAvailabilityAnalysis } from "@/components/personnel-availability-analysis";
import {
  PAYROLL_TYPE_LABELS,
  QUOTE_STATUS_LABELS,
  PERSONNEL_REQUEST_STATUS_LABELS,
  type Employee,
  type Client,
  type Assignment,
  type PayrollEvent,
  type PayrollEventTypeCatalog,
  type Memo,
  type MemoType,
  type ClientContract,
  type EmployeeContract,
  type Interview,
  type PersonnelRequest,
  type PermissionRequest,
  type UniformDelivery,
  type ServiceType,
  type Quote,
  type AttendanceRecord,
  type LogbookEntry,
} from "@/lib/types";

/** Paleta de colores para las gráficas (valores concretos para SVG). */
const CHART_COLORS = [
  "#0d9488",
  "#f59e0b",
  "#3b82f6",
  "#ef4444",
  "#8b5cf6",
  "#10b981",
  "#ec4899",
  "#64748b",
  "#14b8a6",
  "#a855f7",
];

const BRAND_ARGB = "FF12433F";
const ZEBRA_ARGB = "FFF3F4F1";
const BORDER_ARGB = "FFE5E5E5";

interface MonthIter {
  year: number;
  month: number; // 0-based
  key: string; // YYYY-MM
  label: string;
}

const MONTHS_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

/** Últimos N meses hasta el mes actual. */
function lastMonths(n: number): MonthIter[] {
  const now = new Date();
  const out: MonthIter[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    out.push({
      year: y,
      month: m,
      key: `${y}-${String(m + 1).padStart(2, "0")}`,
      label: `${MONTHS_ES[m]} ${String(y).slice(2)}`,
    });
  }
  return out;
}

/** Último día del mes como 'YYYY-MM-DD'. */
function monthEndISO(year: number, month: number): string {
  const d = new Date(year, month + 1, 0);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function todayISO(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Empleados activos durante un mes (ingresado antes del fin del mes y no terminado antes del inicio). */
function activeInMonth(emps: Employee[], year: number, month: number): number {
  const start = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const end = monthEndISO(year, month);
  return emps.filter((e) => {
    if (!e.hire_date || e.hire_date > end) return false;
    if (e.termination_date && e.termination_date < start) return false;
    return true;
  }).length;
}

function monthOf(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  return dateStr.slice(0, 7); // YYYY-MM
}

const BalancedScorecard = () => {
  const { companyProfile } = useCompanyProfile();
  const isSpecial = useSpecialMode();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);
  /** Refs a cada contenedor de gráfica para capturarlas individualmente en el PDF. */
  const chartRefs = {
    activos: useRef<HTMLDivElement>(null),
    novedades: useRef<HTMLDivElement>(null),
    memorandos: useRef<HTMLDivElement>(null),
    dotacion: useRef<HTMLDivElement>(null),
    marcaciones: useRef<HTMLDivElement>(null),
    cotizaciones: useRef<HTMLDivElement>(null),
  };

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [payrollEvents, setPayrollEvents] = useState<PayrollEvent[]>([]);
  const [payrollEventTypes, setPayrollEventTypes] = useState<PayrollEventTypeCatalog[]>([]);
  const [logbookEntries, setLogbookEntries] = useState<LogbookEntry[]>([]);
  const [permissionRequests, setPermissionRequests] = useState<PermissionRequest[]>([]);
  const [clientContracts, setClientContracts] = useState<ClientContract[]>([]);
  const [employeeContracts, setEmployeeContracts] = useState<EmployeeContract[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [resumeBankCount, setResumeBankCount] = useState(0);
  const [personnelRequests, setPersonnelRequests] = useState<PersonnelRequest[]>([]);
  const [memos, setMemos] = useState<Memo[]>([]);
  const [memoTypes, setMemoTypes] = useState<MemoType[]>([]);
  const [workPlansCount, setWorkPlansCount] = useState(0);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [deliveries, setDeliveries] = useState<UniformDelivery[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [
        empRes, cliRes, asgRes, peRes, petRes, logRes, permRes, ccRes, ecRes,
        intRes, resumeRes, prRes, memoRes, mtRes, wpRes, attRes, quoteRes, delRes, stRes,
      ] = await Promise.all([
        supabase.from("employees").select("*").eq("is_special", isSpecial),
        supabase.from("clients").select("*").eq("is_special", isSpecial),
        supabase.from("assignments").select("*"),
        supabase.from("payroll_events").select("*"),
        supabase.from("payroll_event_types").select("*"),
        supabase.from("logbook_entries").select("*"),
        supabase.from("permission_requests").select("*"),
        supabase.from("client_contracts").select("*"),
        supabase.from("employee_contracts").select("*"),
        supabase.from("interviews").select("*"),
        supabase.from("resume_bank").select("id", { count: "exact", head: true }),
        supabase.from("personnel_requests").select("*"),
        supabase.from("memos").select("*"),
        supabase.from("memo_types").select("*"),
        supabase.from("work_plans").select("id", { count: "exact", head: true }),
        supabase.from("attendance_records").select("*"),
        supabase.from("quotes").select("*"),
        supabase.from("uniform_deliveries").select("*"),
        supabase.from("service_types").select("*"),
      ]);
      // employees y clients ya vienen filtrados por is_special (empresa normal).
      // Filtrar las tablas relacionadas para excluir registros de la empresa especial.
      const empList = empRes.data ?? [];
      const cliList = cliRes.data ?? [];
      const validEmpIds = new Set(empList.map((e: Employee) => e.id));
      const validCliIds = new Set(cliList.map((c: Client) => c.id));
      const byEmp = <T extends { employee_id: string | null }>(arr: T[] | null) =>
        (arr ?? []).filter((r) => r.employee_id != null && validEmpIds.has(r.employee_id));
      const byCli = <T extends { client_id: string | null }>(arr: T[] | null) =>
        (arr ?? []).filter((r) => r.client_id != null && validCliIds.has(r.client_id));

      setEmployees(empList);
      setClients(cliList);
      setAssignments(byCli(asgRes.data));
      setPayrollEvents(byEmp(peRes.data));
      setPayrollEventTypes(petRes.data ?? []);
      setLogbookEntries(byCli(logRes.data));
      setPermissionRequests(byEmp(permRes.data));
      setClientContracts(byCli(ccRes.data));
      setEmployeeContracts(byEmp(ecRes.data));
      setInterviews((intRes.data ?? []).filter((r) => r.client_id == null || validCliIds.has(r.client_id)));
      setResumeBankCount(resumeRes.count ?? 0);
      setPersonnelRequests(byCli(prRes.data));
      setMemos(byEmp(memoRes.data));
      setMemoTypes(mtRes.data ?? []);
      setWorkPlansCount(wpRes.count ?? 0);
      setAttendanceRecords(byEmp(attRes.data));
      setQuotes(byCli(quoteRes.data));
      setDeliveries(byEmp(delRes.data));
      setServiceTypes(stRes.data ?? []);
      setLoading(false);
    };
    load();
  }, []);

  const months = useMemo(() => lastMonths(12), []);
  const today = useMemo(() => todayISO(), []);

  const employeesById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const serviceTypesById = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);
  const memoTypesById = useMemo(() => new Map(memoTypes.map((m) => [m.id, m.name])), [memoTypes]);
  const payrollEventTypesById = useMemo(
    () => new Map(payrollEventTypes.map((t) => [t.id, t.name])),
    [payrollEventTypes]
  );

  const currentActiveEmployees = useMemo(
    () => employees.filter((e) => e.status === "activo").length,
    [employees]
  );

  // Empleados activos mes a mes + variación.
  const activePerMonth = useMemo(
    () =>
      months.map((m, i) => {
        const activos = activeInMonth(employees, m.year, m.month);
        const prev = i > 0 ? activeInMonth(employees, months[i - 1].year, months[i - 1].month) : activos;
        return { label: m.label, activos, variacion: activos - prev };
      }),
    [employees, months]
  );

  const lastMonthVariation = activePerMonth[activePerMonth.length - 1]?.variacion ?? 0;

  // KPIs base
  const activeClients = useMemo(() => clients.filter((c) => c.status === "activo").length, [clients]);
  const activeAssignments = useMemo(() => assignments.filter((a) => a.status === "activa").length, [assignments]);

  // Novedades de nómina por tipo y por estado
  const payrollByType = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of payrollEvents) {
      const key = e.type ?? "sin_tipo";
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([type, total]) => ({ name: PAYROLL_TYPE_LABELS[type as keyof typeof PAYROLL_TYPE_LABELS] ?? type, total }))
      .sort((a, b) => b.total - a.total);
  }, [payrollEvents]);

  const payrollByStatus = useMemo(() => {
    const pendiente = payrollEvents.filter((e) => e.status === "pendiente").length;
    const aprobada = payrollEvents.filter((e) => e.status === "aprobada").length;
    const rechazada = payrollEvents.filter((e) => e.status === "rechazada").length;
    return { pendiente, aprobada, rechazada, total: payrollEvents.length };
  }, [payrollEvents]);

  // Bitácoras
  const logbookBreakdown = useMemo(() => {
    const pendiente = logbookEntries.filter((l) => l.status === "pendiente").length;
    const resueltas = logbookEntries.filter((l) => l.status === "resuelta" || l.status === "validada").length;
    const rechazada = logbookEntries.filter((l) => l.status === "rechazada").length;
    return { pendiente, resueltas, rechazada, total: logbookEntries.length };
  }, [logbookEntries]);

  // Permisos
  const permissionBreakdown = useMemo(() => {
    const aprobado = permissionRequests.filter((p) => p.status === "aprobado").length;
    const rechazado = permissionRequests.filter((p) => p.status === "rechazado").length;
    const pendiente = permissionRequests.filter((p) => p.status === "pendiente").length;
    return { aprobado, rechazado, pendiente, total: permissionRequests.length };
  }, [permissionRequests]);

  // Contratos (clientes y empleados): firmados/vigentes vs pendientes/vencidos
  const clientContractBreakdown = useMemo(() => {
    const vigente = clientContracts.filter((c) => c.status === "vigente").length;
    const vencido = clientContracts.filter((c) => c.status === "vencido").length;
    const terminado = clientContracts.filter((c) => c.status === "terminado").length;
    return { vigente, vencido, terminado, total: clientContracts.length };
  }, [clientContracts]);

  const employeeContractBreakdown = useMemo(() => {
    const vigente = employeeContracts.filter((c) => c.status === "vigente").length;
    const vencido = employeeContracts.filter((c) => c.status === "vencido").length;
    const terminado = employeeContracts.filter((c) => c.status === "terminado").length;
    return { vigente, vencido, terminado, total: employeeContracts.length };
  }, [employeeContracts]);

  // Entrevistas: convertidas (empleado creado) vs no
  const interviewBreakdown = useMemo(() => {
    const convertidas = interviews.filter((i) => !!i.employee_id).length;
    const noConvertidas = interviews.filter((i) => !i.employee_id).length;
    const completadas = interviews.filter((i) => i.status === "completada").length;
    return { convertidas, noConvertidas, completadas, total: interviews.length };
  }, [interviews]);

  // Solicitudes de personal
  const personnelBreakdown = useMemo(() => {
    const byStatus: Record<string, number> = {};
    for (const r of personnelRequests) {
      const s = r.status ?? "sin_estado";
      byStatus[s] = (byStatus[s] ?? 0) + 1;
    }
    return { byStatus, total: personnelRequests.length };
  }, [personnelRequests]);

  // Memorandos por tipo
  const memosByType = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of memos) {
      const key = m.memo_type_id ?? "sin_tipo";
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([id, total]) => ({ name: memoTypesById.get(id) ?? "Sin tipo", total }))
      .sort((a, b) => b.total - a.total);
  }, [memos, memoTypesById]);

  // Cotizaciones por estado
  const quotesByStatus = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const q of quotes) {
      const s = q.status ?? "sin_estado";
      counts[s] = (counts[s] ?? 0) + 1;
    }
    return Object.entries(counts).map(([status, value]) => ({
      name: QUOTE_STATUS_LABELS[status] ?? status,
      value,
    }));
  }, [quotes]);

  const quotesApproved = useMemo(
    () => quotes.filter((q) => q.status === "aprobada" || q.status === "convertida").length,
    [quotes]
  );

  // Dotación entregada por mes por tipo de servicio (apilado)
  const deliveryByMonthService = useMemo(() => {
    const byMonth: Record<string, Record<string, number>> = {};
    for (const d of deliveries) {
      if (d.status !== "entregada") continue;
      const m = monthOf(d.delivered_date) ?? monthOf(d.scheduled_date);
      if (!m) continue;
      const emp = employeesById.get(d.employee_id);
      const st = emp?.service_type_id ? serviceTypesById.get(emp.service_type_id) ?? "Sin servicio" : "Sin servicio";
      byMonth[m] = byMonth[m] ?? {};
      byMonth[m][st] = (byMonth[m][st] ?? 0) + 1;
    }
    const sortedMonths = Object.keys(byMonth).sort();
    return sortedMonths.map((m) => ({ month: m, ...byMonth[m] }));
  }, [deliveries, employeesById, serviceTypesById]);

  const deliveryServiceKeys = useMemo(() => {
    const set = new Set<string>();
    for (const row of deliveryByMonthService) {
      for (const k of Object.keys(row)) if (k !== "month") set.add(k);
    }
    return Array.from(set);
  }, [deliveryByMonthService]);

  // Marcaciones diarias (últimos 14 días) con esperado = 2 × activos
  const attendanceDaily = useMemo(() => {
    const byDate: Record<string, number> = {};
    for (const r of attendanceRecords) {
      if (!r.marked_date) continue;
      byDate[r.marked_date] = (byDate[r.marked_date] ?? 0) + 1;
    }
    const dates = Object.keys(byDate).sort().slice(-14);
    const expected = currentActiveEmployees * 2;
    return dates.map((d) => ({ date: d.slice(5), registros: byDate[d], esperado: expected }));
  }, [attendanceRecords, currentActiveEmployees]);

  const attendanceAvgDaily = useMemo(() => {
    if (attendanceDaily.length === 0) return 0;
    const sum = attendanceDaily.reduce((a, b) => a + b.registros, 0);
    return Math.round(sum / attendanceDaily.length);
  }, [attendanceDaily]);

  // Moda: top empleados con más novedades y más memorandos
  const topEmployeesByPayroll = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of payrollEvents) {
      if (!e.employee_id) continue;
      counts[e.employee_id] = (counts[e.employee_id] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([id, total]) => ({ name: employeesById.get(id)?.full_name ?? "—", total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [payrollEvents, employeesById]);

  const topEmployeesByMemos = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of memos) {
      if (!m.employee_id) continue;
      counts[m.employee_id] = (counts[m.employee_id] ?? 0) + 1;
    }
    return Object.entries(counts)
      .map(([id, total]) => ({ name: employeesById.get(id)?.full_name ?? "—", total }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [memos, employeesById]);

  const kpiCards = [
    { label: "Empleados activos", value: currentActiveEmployees, icon: Users, accent: "text-primary", trend: lastMonthVariation },
    { label: "Clientes activos", value: activeClients, icon: Building2, accent: "text-primary" },
    { label: "Asignaciones activas", value: activeAssignments, icon: CalendarClock, accent: "text-primary" },
    { label: "Novedades de nómina", value: payrollByStatus.total, icon: ClipboardList, accent: "text-warning", sub: `${payrollByStatus.pendiente} pendientes` },
    { label: "Bitácoras", value: logbookBreakdown.total, icon: NotebookPen, accent: "text-warning", sub: `${logbookBreakdown.pendiente} pendientes` },
    { label: "Cotizaciones", value: quotes.length, icon: FileSpreadsheet, accent: "text-primary", sub: `${quotesApproved} aprobadas` },
    { label: "Entrevistas", value: interviewBreakdown.total, icon: ClipboardCheck, accent: "text-primary", sub: `${interviewBreakdown.convertidas} convertidas` },
    { label: "Hojas de vida (Banco CV)", value: resumeBankCount, icon: FolderOpen, accent: "text-primary" },
    { label: "Planes de trabajo", value: workPlansCount, icon: Receipt, accent: "text-primary" },
    { label: "Marcaciones prom. diario", value: attendanceAvgDaily, icon: ScanLine, accent: "text-primary", sub: `esperado ≈ ${currentActiveEmployees * 2}` },
  ];

  const addBrandedSheet = (
    wb: ExcelJS.Workbook,
    name: string,
    columns: { header: string; key: string; width?: number }[],
    rows: Record<string, unknown>[]
  ) => {
    const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = columns.map((c) => ({ key: c.key, width: c.width ?? 22, header: c.header }));
    const hr = ws.getRow(1);
    hr.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_ARGB } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = { top: { style: "thin", color: { argb: BORDER_ARGB } }, bottom: { style: "thin", color: { argb: BORDER_ARGB } } };
    });
    hr.height = 20;
    rows.forEach((r, i) => {
      const er = ws.addRow(r);
      if (i % 2 === 1) er.eachCell((c) => c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_ARGB } });
      er.eachCell((c) => c.border = { bottom: { style: "hair", color: { argb: BORDER_ARGB } } });
    });
  };

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = "Personal en Misión";
      wb.created = new Date();

      addBrandedSheet(wb, "Resumen KPI", [
        { header: "Indicador", key: "indicador", width: 36 },
        { header: "Valor", key: "valor", width: 14 },
        { header: "Detalle", key: "detalle", width: 40 },
      ], kpiCards.map((k) => ({
        indicador: k.label,
        valor: k.value,
        detalle: k.sub ?? (k.trend !== undefined ? `Variación mes: ${k.trend >= 0 ? "+" : ""}${k.trend}` : ""),
      })));

      addBrandedSheet(wb, "Empleados activos mes a mes", [
        { header: "Mes", key: "mes", width: 14 },
        { header: "Activos", key: "activos", width: 12 },
        { header: "Variación", key: "variacion", width: 12 },
      ], activePerMonth.map((m) => ({
        mes: m.label,
        activos: m.activos,
        variacion: m.variacion >= 0 ? `+${m.variacion}` : `${m.variacion}`,
      })));

      addBrandedSheet(wb, "Novedades de nómina por tipo", [
        { header: "Tipo de novedad", key: "tipo", width: 30 },
        { header: "Cantidad", key: "cantidad", width: 12 },
      ], payrollByType.map((p) => ({ tipo: p.name, cantidad: p.total })));

      addBrandedSheet(wb, "Memorandos por tipo", [
        { header: "Tipo de memorando", key: "tipo", width: 30 },
        { header: "Cantidad", key: "cantidad", width: 12 },
      ], memosByType.map((p) => ({ tipo: p.name, cantidad: p.total })));

      addBrandedSheet(wb, "Dotación entregada por mes y servicio", [
        { header: "Mes", key: "mes", width: 12 },
        ...deliveryServiceKeys.map((k) => ({ header: k, key: k, width: 18 })),
      ], deliveryByMonthService.map((r) => {
        const out: Record<string, unknown> = { mes: r.month };
        for (const k of deliveryServiceKeys) out[k] = r[k] ?? 0;
        return out;
      }));

      addBrandedSheet(wb, "Marcaciones diarias (14 días)", [
        { header: "Fecha", key: "fecha", width: 14 },
        { header: "Registros", key: "registros", width: 12 },
        { header: "Esperado (2×activos)", key: "esperado", width: 18 },
      ], attendanceDaily.map((d) => ({ fecha: d.date, registros: d.registros, esperado: d.esperado })));

      addBrandedSheet(wb, "Cotizaciones por estado", [
        { header: "Estado", key: "estado", width: 24 },
        { header: "Cantidad", key: "cantidad", width: 12 },
      ], quotesByStatus.map((q) => ({ estado: q.name, cantidad: q.value })));

      addBrandedSheet(wb, "Top empleados con más novedades", [
        { header: "Empleado", key: "empleado", width: 32 },
        { header: "Novedades", key: "novedades", width: 12 },
      ], topEmployeesByPayroll.map((t, i) => ({ empleado: `${i + 1}. ${t.name}`, novedades: t.total })));

      addBrandedSheet(wb, "Top empleados con más memorandos", [
        { header: "Empleado", key: "empleado", width: 32 },
        { header: "Memorandos", key: "memorandos", width: 14 },
      ], topEmployeesByMemos.map((t, i) => ({ empleado: `${i + 1}. ${t.name}`, memorandos: t.total })));

      addBrandedSheet(wb, "Contratos, bitácoras y permisos", [
        { header: "Categoría", key: "categoria", width: 26 },
        { header: "Estado", key: "estado", width: 18 },
        { header: "Cantidad", key: "cantidad", width: 12 },
      ], [
        { categoria: "Contratos de clientes", estado: "Vigentes (firmados)", cantidad: clientContractBreakdown.vigente },
        { categoria: "Contratos de clientes", estado: "Vencidos", cantidad: clientContractBreakdown.vencido },
        { categoria: "Contratos de clientes", estado: "Terminados", cantidad: clientContractBreakdown.terminado },
        { categoria: "Contratos de empleados", estado: "Vigentes (firmados)", cantidad: employeeContractBreakdown.vigente },
        { categoria: "Contratos de empleados", estado: "Vencidos", cantidad: employeeContractBreakdown.vencido },
        { categoria: "Contratos de empleados", estado: "Terminados", cantidad: employeeContractBreakdown.terminado },
        { categoria: "Bitácoras", estado: "Respondidas/validadas", cantidad: logbookBreakdown.resueltas },
        { categoria: "Bitácoras", estado: "Pendientes", cantidad: logbookBreakdown.pendiente },
        { categoria: "Bitácoras", estado: "Rechazadas", cantidad: logbookBreakdown.rechazada },
        { categoria: "Permisos", estado: "Aprobados", cantidad: permissionBreakdown.aprobado },
        { categoria: "Permisos", estado: "Rechazados", cantidad: permissionBreakdown.rechazado },
        { categoria: "Permisos", estado: "Pendientes", cantidad: permissionBreakdown.pendiente },
        { categoria: "Entrevistas", estado: "Convertidas en empleado", cantidad: interviewBreakdown.convertidas },
        { categoria: "Entrevistas", estado: "No convertidas", cantidad: interviewBreakdown.noConvertidas },
      ]);

      const buf = await wb.xlsx.writeBuffer();
      const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "balanced-scorecard.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  /** Descarga un logo (si existe) como data URL para el encabezado del PDF. */
  const loadLogo = async (): Promise<string | null> => {
    if (!companyProfile?.logo_url) return null;
    try {
      const res = await fetch(companyProfile.logo_url);
      const blob = await res.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  };

  /**
   * Genera un PDF estructurado del tablero: encabezado con marca, sección de
   * KPIs en tabla, y cada gráfica como imagen de alta resolución seguida de su
   * tabla de datos (para que los valores siempre sean legibles, sin depender
   * del hover). Las gráficas se capturan individualmente y se colocan en su
   * propia página cuando es necesario, evitando el sobremontado del export
   * anterior que cortaba una sola imagen gigante.
   */
  const handleExportPdf = async () => {
    setCapturing(true);
    const toastId = toast.loading("Generando PDF del tablero…");
    try {
      // Deja que el DOM oculte los botones de exportación antes de capturar.
      await new Promise((r) => setTimeout(r, 120));

      const pdf = new jsPDF("p", "mm", "a4");
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 14;
      const contentW = pageW - margin * 2;
      let y = 0;

      const logo = await loadLogo();

      // --- Encabezado de marca (banda verde) ---
      pdf.setFillColor(18, 67, 63);
      pdf.rect(0, 0, pageW, 28, "F");
      let textX = margin;
      if (logo) {
        try {
          pdf.addImage(logo, "PNG", margin, 4, 18, 18);
          textX = margin + 22;
        } catch {
          /* logo mal formado */
        }
      }
      pdf.setTextColor(255, 255, 255);
      pdf.setFontSize(14);
      pdf.setFont("helvetica", "bold");
      pdf.text(companyProfile?.legal_name ?? "Balanced Scorecard", textX, 11);
      pdf.setFontSize(9);
      pdf.setFont("helvetica", "normal");
      pdf.text("Tablero de control KPI — Balanced Scorecard", textX, 17);
      const subParts = [
        companyProfile?.nit ? `NIT ${companyProfile.nit}` : null,
        `Datos al ${today}`,
      ].filter(Boolean);
      pdf.text(subParts.join("   ·   "), textX, 23);
      pdf.setTextColor(20, 20, 20);
      y = 36;

      // --- Sección de KPIs ---
      y = drawSectionTitle(pdf, "Indicadores clave (KPI)", margin, y);
      autoTable(pdf, {
        startY: y,
        head: [["Indicador", "Valor", "Detalle"]],
        body: kpiCards.map((k) => [
          k.label,
          String(k.value),
          k.sub ?? (k.trend !== undefined ? `Variación mes: ${k.trend >= 0 ? "+" : ""}${k.trend}` : "—"),
        ]),
        theme: "striped",
        headStyles: { fillColor: [18, 67, 63], textColor: 255, fontStyle: "bold", fontSize: 9 },
        bodyStyles: { fontSize: 9, textColor: [40, 40, 40] },
        alternateRowStyles: { fillColor: [243, 244, 241] },
        margin: { left: margin, right: margin },
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      y = (pdf as any).lastAutoTable.finalY + 10;

      // --- Helper: dibuja una sección con gráfica + tabla de datos ---
      const drawChartSection = async (
        title: string,
        ref: React.RefObject<HTMLDivElement | null>,
        tableHead: string[],
        tableBody: (string | number)[][]
      ) => {
        // Si no cabe el título + imagen mínima, nueva página.
        if (y > pageH - 90) {
          pdf.addPage();
          y = margin;
        }
        y = drawSectionTitle(pdf, title, margin, y);

        if (ref.current) {
          const canvas = await html2canvas(ref.current, {
            scale: 2,
            useCORS: true,
            backgroundColor: "#ffffff",
            logging: false,
          });
          const imgW = contentW;
          const imgH = (canvas.height * imgW) / canvas.width;
          const maxImgH = pageH - y - 8;
          let drawW = imgW;
          let drawH = imgH;
          if (imgH > maxImgH) {
            // Si la gráfica no cabe, la reducimos proporcionalmente.
            const ratio = maxImgH / imgH;
            drawH = imgH * ratio;
            drawW = imgW * ratio;
            // Si sigue sin caber razonablemente, va en página nueva.
            if (drawH < 40) {
              pdf.addPage();
              y = margin;
              drawH = Math.min(imgH, pageH - y - 8);
              drawW = (canvas.width * drawH) / canvas.height;
            }
          }
          const x = margin + (contentW - drawW) / 2;
          pdf.addImage(canvas.toDataURL("image/png"), "PNG", x, y, drawW, drawH, undefined, "FAST");
          y += drawH + 6;
        }

        // Tabla de datos debajo de la gráfica (garantiza que los valores se vean).
        autoTable(pdf, {
          startY: y,
          head: [tableHead],
          body: tableBody,
          theme: "grid",
          headStyles: { fillColor: [18, 67, 63], textColor: 255, fontStyle: "bold", fontSize: 8 },
          bodyStyles: { fontSize: 8, textColor: [40, 40, 40] },
          alternateRowStyles: { fillColor: [243, 244, 241] },
          margin: { left: margin, right: margin },
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        y = (pdf as any).lastAutoTable.finalY + 10;
      };

      await drawChartSection(
        "Empleados activos mes a mes",
        chartRefs.activos,
        ["Mes", "Activos", "Variación"],
        activePerMonth.map((m) => [m.label, m.activos, m.variacion >= 0 ? `+${m.variacion}` : `${m.variacion}`])
      );

      await drawChartSection(
        "Novedades de nómina por tipo",
        chartRefs.novedades,
        ["Tipo de novedad", "Cantidad"],
        payrollByType.length
          ? payrollByType.map((p) => [p.name, p.total])
          : [["Sin datos", 0]]
      );

      await drawChartSection(
        "Memorandos por tipo",
        chartRefs.memorandos,
        ["Tipo de memorando", "Cantidad"],
        memosByType.length ? memosByType.map((p) => [p.name, p.total]) : [["Sin datos", 0]]
      );

      await drawChartSection(
        "Dotación entregada por mes y tipo de servicio",
        chartRefs.dotacion,
        ["Mes", ...deliveryServiceKeys],
        deliveryByMonthService.length
          ? deliveryByMonthService.map((r) => [r.month, ...deliveryServiceKeys.map((k) => r[k] ?? 0)])
          : [["Sin datos"]]
      );

      await drawChartSection(
        "Marcaciones diarias (últimos 14 días)",
        chartRefs.marcaciones,
        ["Fecha", "Registros", "Esperado (2×activos)"],
        attendanceDaily.length
          ? attendanceDaily.map((d) => [d.date, d.registros, d.esperado])
          : [["Sin datos", 0, currentActiveEmployees * 2]]
      );

      await drawChartSection(
        "Cotizaciones por estado",
        chartRefs.cotizaciones,
        ["Estado", "Cantidad"],
        quotesByStatus.length ? quotesByStatus.map((q) => [q.name, q.value]) : [["Sin datos", 0]]
      );

      // --- Pie de página en todas las páginas ---
      const pageCount = pdf.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        pdf.setPage(i);
        pdf.setDrawColor(220, 220, 220);
        pdf.line(margin, pageH - 12, pageW - margin, pageH - 12);
        pdf.setFontSize(8);
        pdf.setTextColor(120, 120, 120);
        pdf.text(
          `Generado el ${new Date().toLocaleDateString("es-CO")} · Balanced Scorecard`,
          margin,
          pageH - 7
        );
        pdf.text(`Página ${i} de ${pageCount}`, pageW - margin, pageH - 7, { align: "right" });
      }

      pdf.save("balanced-scorecard.pdf");
      toast.success("PDF generado", { id: toastId });
    } catch (err) {
      toast.error("No se pudo generar el PDF", {
        id: toastId,
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setCapturing(false);
    }
  };

  const TrendIcon = ({ value }: { value: number }) => {
    if (value > 0) return <TrendingUp className="h-3.5 w-3.5 text-success" />;
    if (value < 0) return <TrendingDown className="h-3.5 w-3.5 text-destructive" />;
    return <Minus className="h-3.5 w-3.5 text-muted-foreground" />;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
    <div ref={printRef} className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <Gauge className="h-6 w-6 text-primary" />
            Balanced Scorecard
          </h1>
          <p className="text-sm text-muted-foreground">
            Tablero de control KPI del personal en misión. Datos al {today}.
          </p>
        </div>
        {!capturing && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => navigate("/balanced-scorecard/analisis-gerencial")} className="border-primary/40 text-primary hover:bg-primary/10">
              <TrendingUp className="h-4 w-4" />
              Análisis Gerencial
            </Button>
            <Button variant="outline" onClick={handleExportPdf} className="border-border">
              <FileText className="h-4 w-4" />
              Descargar PDF
            </Button>
            <Button onClick={handleExportExcel} disabled={exporting} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Exportar a Excel
            </Button>
          </div>
        )}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {kpiCards.map((k) => (
          <Card key={k.label}>
            <CardContent className="flex items-center justify-between p-4">
              <div className="min-w-0">
                <p className="truncate text-xs text-muted-foreground">{k.label}</p>
                <p className="font-display text-2xl font-semibold text-foreground">{k.value}</p>
                {k.sub && <p className="truncate text-[11px] text-muted-foreground">{k.sub}</p>}
                {k.trend !== undefined && (
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <TrendIcon value={k.trend} />
                    {k.trend >= 0 ? `+${k.trend}` : k.trend} vs mes anterior
                  </span>
                )}
              </div>
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 ${k.accent}`}>
                <k.icon className="h-4 w-4" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts row 1: empleados activos mes a mes */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            Empleados activos mes a mes
          </CardTitle>
          <CardDescription>Variación mensual del headcount (sube / mantiene / baja)</CardDescription>
        </CardHeader>
        <CardContent>
          <div ref={chartRefs.activos} className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={activePerMonth} margin={{ top: 20, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradActivos" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="activos" name="Activos" stroke="#0d9488" fill="url(#gradActivos)">
                  <LabelList dataKey="activos" position="top" style={{ fontSize: 10, fill: "#0d9488", fontWeight: 600 }} />
                </Area>
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Charts row 2: novedades por tipo + memorandos por tipo */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardList className="h-4 w-4 text-primary" />
              Novedades de nómina por tipo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={chartRefs.novedades} className="h-56 w-full">
              {payrollByType.length === 0 ? (
                <EmptyChart />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={payrollByType} margin={{ top: 20, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Novedades" fill="#f59e0b" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="total" position="top" style={{ fontSize: 11, fill: "#7c5300", fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScrollText className="h-4 w-4 text-primary" />
              Memorandos por tipo
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={chartRefs.memorandos} className="h-56 w-full">
              {memosByType.length === 0 ? (
                <EmptyChart />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={memosByType} margin={{ top: 20, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={50} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="total" name="Memorandos" fill="#8b5cf6" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="total" position="top" style={{ fontSize: 11, fill: "#5b21b6", fontWeight: 600 }} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dotación entregada por mes por tipo de servicio */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shirt className="h-4 w-4 text-primary" />
            Dotación entregada por mes y tipo de servicio
          </CardTitle>
          <CardDescription>Entregas firmadas (entregadas) agrupadas por mes y especialidad</CardDescription>
        </CardHeader>
        <CardContent>
          <div ref={chartRefs.dotacion} className="h-64 w-full">
            {deliveryByMonthService.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deliveryByMonthService} margin={{ top: 20, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  {deliveryServiceKeys.map((k, i) => (
                    <Bar key={k} dataKey={k} stackId="a" fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Marcaciones diarias */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ScanLine className="h-4 w-4 text-primary" />
            Marcaciones diarias (últimos 14 días)
          </CardTitle>
          <CardDescription>
            Promedio diario: {attendanceAvgDaily} · Esperado ≈ {currentActiveEmployees * 2} (2×activos por día)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div ref={chartRefs.marcaciones} className="h-56 w-full">
            {attendanceDaily.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={attendanceDaily} margin={{ top: 20, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="registros" name="Registros" stroke="#0d9488" strokeWidth={2}>
                    <LabelList dataKey="registros" position="top" style={{ fontSize: 9, fill: "#0d9488", fontWeight: 600 }} />
                  </Line>
                  <Line type="monotone" dataKey="esperado" name="Esperado" stroke="#ef4444" strokeDasharray="4 4" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Cotizaciones por estado + breakdowns */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              Cotizaciones por estado
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div ref={chartRefs.cotizaciones} className="h-56 w-full">
              {quotesByStatus.length === 0 ? (
                <EmptyChart />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={quotesByStatus}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={70}
                      label={(entry: { name?: string; value?: number }) => `${entry.name ?? ""}: ${entry.value ?? 0}`}
                      labelLine={{ stroke: "#94a3b8" }}
                    >
                      {quotesByStatus.map((_, i) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSignature className="h-4 w-4 text-primary" />
              Contratos, bitácoras y permisos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <BreakdownGroup title="Contratos de clientes" data={[
              { label: "Vigentes (firmados)", value: clientContractBreakdown.vigente, variant: "success" },
              { label: "Vencidos", value: clientContractBreakdown.vencido, variant: "warning" },
              { label: "Terminados", value: clientContractBreakdown.terminado, variant: "secondary" },
            ]} />
            <BreakdownGroup title="Contratos de empleados" data={[
              { label: "Vigentes (firmados)", value: employeeContractBreakdown.vigente, variant: "success" },
              { label: "Vencidos", value: employeeContractBreakdown.vencido, variant: "warning" },
              { label: "Terminados", value: employeeContractBreakdown.terminado, variant: "secondary" },
            ]} />
            <BreakdownGroup title="Bitácoras" data={[
              { label: "Respondidas/validadas", value: logbookBreakdown.resueltas, variant: "success", icon: CheckCircle2 },
              { label: "Pendientes", value: logbookBreakdown.pendiente, variant: "warning", icon: Clock },
              { label: "Rechazadas", value: logbookBreakdown.rechazada, variant: "destructive", icon: XCircle },
            ]} />
            <BreakdownGroup title="Permisos" data={[
              { label: "Aprobados", value: permissionBreakdown.aprobado, variant: "success", icon: CheckCircle2 },
              { label: "Rechazados", value: permissionBreakdown.rechazado, variant: "destructive", icon: XCircle },
              { label: "Pendientes", value: permissionBreakdown.pendiente, variant: "warning", icon: Clock },
            ]} />
          </CardContent>
        </Card>
      </div>

      {/* Top empleados (moda) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" />
              Empleados con más novedades
            </CardTitle>
          </CardHeader>
          <CardContent>
            <TopTable rows={topEmployeesByPayroll} valueLabel="Novedades" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-primary" />
              Empleados con más memorandos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <TopTable rows={topEmployeesByMemos} valueLabel="Memorandos" />
          </CardContent>
        </Card>
      </div>

      {/* Entrevistas, solicitudes, hojas de vida */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ClipboardCheck className="h-4 w-4 text-primary" />
              Entrevistas
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <BreakdownRow label="Total" value={interviewBreakdown.total} variant="secondary" />
            <BreakdownRow label="Convertidas en empleado" value={interviewBreakdown.convertidas} variant="success" icon={CheckCircle2} />
            <BreakdownRow label="No convertidas" value={interviewBreakdown.noConvertidas} variant="secondary" />
            <BreakdownRow label="Completadas" value={interviewBreakdown.completadas} variant="secondary" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileSignature className="h-4 w-4 text-primary" />
              Solicitudes de personal
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <BreakdownRow label="Total" value={personnelBreakdown.total} variant="secondary" />
            {Object.entries(personnelBreakdown.byStatus).map(([s, v]) => (
              <BreakdownRow
                key={s}
                label={PERSONNEL_REQUEST_STATUS_LABELS[s] ?? s}
                value={v}
                variant={s === "aprobado" ? "success" : s === "rechazado" ? "destructive" : "warning"}
              />
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderOpen className="h-4 w-4 text-primary" />
              Banco CV y planes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <BreakdownRow label="Hojas de vida en Banco CV" value={resumeBankCount} variant="secondary" />
            <BreakdownRow label="Planes de trabajo" value={workPlansCount} variant="secondary" />
            <BreakdownRow label="Tipos de servicio activos" value={serviceTypes.length} variant="secondary" />
          </CardContent>
        </Card>
      </div>
    </div>

    <IncidenceAnalytics />
    <PersonnelAvailabilityAnalysis />
    </>
  );
};

const EmptyChart = () => (
  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
    Sin datos para mostrar
  </div>
);

/**
 * Dibuja el título de una sección en el PDF (texto + línea separadora) y
 * devuelve la coordenada Y donde debe continuar el contenido. Cambia de página
 * si no cabe.
 */
function drawSectionTitle(doc: jsPDF, title: string, margin: number, y: number): number {
  const pageH = doc.internal.pageSize.getHeight();
  if (y > pageH - 50) {
    doc.addPage();
    y = margin;
  }
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(18, 67, 63);
  doc.text(title, margin, y + 4);
  doc.setDrawColor(220, 220, 220);
  doc.line(margin, y + 7, doc.internal.pageSize.getWidth() - margin, y + 7);
  doc.setTextColor(20, 20, 20);
  doc.setFont("helvetica", "normal");
  return y + 12;
}

interface BreakdownItem {
  label: string;
  value: number;
  variant: "success" | "warning" | "destructive" | "secondary";
  icon?: React.ComponentType<{ className?: string }>;
}

const BreakdownGroup = ({ title, data }: { title: string; data: BreakdownItem[] }) => (
  <div className="space-y-1.5">
    <p className="text-xs font-medium text-foreground">{title}</p>
    <div className="grid grid-cols-3 gap-2">
      {data.map((d) => (
        <div key={d.label} className="rounded-lg border border-border bg-muted/30 p-2 text-center">
          {d.icon && <d.icon className={`mx-auto mb-1 h-3.5 w-3.5 ${variantText(d.variant)}`} />}
          <p className="font-display text-lg font-semibold text-foreground">{d.value}</p>
          <p className="text-[10px] leading-tight text-muted-foreground">{d.label}</p>
        </div>
      ))}
    </div>
  </div>
);

const BreakdownRow = ({
  label,
  value,
  variant,
  icon: Icon,
}: {
  label: string;
  value: number;
  variant: "success" | "warning" | "destructive" | "secondary";
  icon?: React.ComponentType<{ className?: string }>;
}) => (
  <div className="flex items-center justify-between rounded-md border border-border px-3 py-2">
    <span className="flex items-center gap-2 text-sm text-foreground">
      {Icon && <Icon className={`h-3.5 w-3.5 ${variantText(variant)}`} />}
      {label}
    </span>
    <Badge variant={variant}>{value}</Badge>
  </div>
);

const variantText = (variant: "success" | "warning" | "destructive" | "secondary") => {
  switch (variant) {
    case "success":
      return "text-success";
    case "warning":
      return "text-warning";
    case "destructive":
      return "text-destructive";
    default:
      return "text-muted-foreground";
  }
};

const TopTable = ({
  rows,
  valueLabel,
}: {
  rows: { name: string; total: number }[];
  valueLabel: string;
}) => {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Sin datos para mostrar</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-10">#</TableHead>
          <TableHead>Empleado</TableHead>
          <TableHead className="text-right">{valueLabel}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r, i) => (
          <TableRow key={`${r.name}-${i}`}>
            <TableCell className="font-medium text-muted-foreground">{i + 1}</TableCell>
            <TableCell className="font-medium">{r.name}</TableCell>
            <TableCell className="text-right font-semibold">{r.total}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};

export default BalancedScorecard;
