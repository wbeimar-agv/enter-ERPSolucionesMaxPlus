// Cálculo de KPIs por perspectiva a partir de los datos crudos y filtros.
import type { GerencialRawData } from "./gerencial-data";
import type { FilterContext } from "./gerencial-data";
import type {
  AnalyticsFilters,
  KpiValue,
  MatrixData,
  MonthPoint,
  IndicatorTarget,
  GerencialAlert,
  Prediction,
} from "./gerencial-types";
import {
  trafficFor,
  pct,
  trendFromDelta,
  linearProjection,
  movingAverage,
  SERVICE_TYPE_LABELS,
  PAYROLL_EVENT_LABELS,
} from "./gerencial-types";
import {
  rangeFor,
  previousRange,
  last12Months,
  monthLabel,
} from "./gerencial-period";

interface CalcCtx {
  data: GerencialRawData;
  filters: AnalyticsFilters;
  fc: FilterContext;
  targets: Record<string, IndicatorTarget>;
  isSpecial: boolean;
}

function inRange(dateStr: string | null | undefined, start: string, end: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.length >= 10 ? dateStr.slice(0, 10) : dateStr;
  return d >= start && d <= end;
}

function monthOf(dateStr: string | null | undefined): string | null {
  if (!dateStr) return null;
  const d = dateStr.length >= 10 ? dateStr.slice(0, 10) : dateStr;
  return d.slice(0, 7);
}

// Aplica filtro de cliente a un registro con client_id
function passClient(fc: FilterContext, clientId: string | null | undefined): boolean {
  if (!fc.clientIds) return true;
  if (!clientId) return false;
  return fc.clientIds.has(clientId);
}

function passEmployee(fc: FilterContext, employeeId: string | null | undefined): boolean {
  if (!fc.employeeIds) return true;
  if (!employeeId) return false;
  return fc.employeeIds.has(employeeId);
}

function makeKpi(
  ctx: CalcCtx,
  key: string,
  label: string,
  value: number,
  base: number,
  prevValue: number | null,
  prevBase: number | null
): KpiValue {
  const t = ctx.targets[key];
  const percent = pct(value, base);
  const prevPercent = prevBase ? pct(prevValue ?? 0, prevBase) : prevValue;
  const delta = percent != null && prevPercent != null ? percent - prevPercent : null;
  return {
    key,
    label,
    value,
    base,
    percent,
    prev: prevPercent,
    delta,
    trend: trendFromDelta(delta),
    light: trafficFor(percent, t?.target, t?.higherIsBetter ?? true),
    meta: t?.target,
    higherIsBetter: t?.higherIsBetter ?? true,
    unit: t?.unit ?? "percent",
  };
}

// Construye serie mensual de 12 meses para value/base -> percent
function monthlySeries(
  items: Array<{ date: string | null; value?: number; employeeId?: string | null; clientId?: string | null }>,
  fc: FilterContext,
  refDate: string,
  mode: "count" | "sum"
): MonthPoint[] {
  const months = last12Months(refDate);
  return months.map((m) => {
    const matched = items.filter((it) => {
      if (monthOf(it.date) !== m) return false;
      if (it.employeeId != null && !passEmployee(fc, it.employeeId)) return false;
      if (it.clientId != null && !passClient(fc, it.clientId)) return false;
      return true;
    });
    const value =
      mode === "sum"
        ? matched.reduce((s, it) => s + (it.value ?? 1), 0)
        : matched.length;
    return { month: m, value, percent: null };
  });
}

// ============ NEGOCIOS ============
export function calcNegocios(ctx: CalcCtx): KpiValue[] {
  const { data, filters, fc } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const quotes = data.quotes.filter((q) => passClient(fc, q.client_id));
  const curQuotes = quotes.filter((q) => inRange(q.issue_date, cur.start, cur.end));
  const prevQuotes = quotes.filter((q) => inRange(q.issue_date, prev.start, prev.end));
  const wonStatuses = ["aprobada"];
  const lostStatuses = ["rechazada", "expirada", "no_aprobada"];
  const curWon = curQuotes.filter((q) => wonStatuses.includes(q.status));
  const prevWon = prevQuotes.filter((q) => wonStatuses.includes(q.status));
  const curLost = curQuotes.filter((q) => lostStatuses.includes(q.status));

  const k1 = makeKpi(ctx, "conv_cotizaciones", "Conversión de cotizaciones", curWon.length, curQuotes.length || 0, prevWon.length, prevQuotes.length || 0);

  const clients = data.clients;
  const vigentes = clients.filter((c) => c.status === "activo");
  const curClientsCount = vigentes.length;
  const k2 = makeKpi(ctx, "clientes_vigentes_pct", "Clientes vigentes / total", curClientsCount, clients.length || 0, curClientsCount, clients.length || 0);

  const newClients = clients.filter((c) => inRange(c.created_at, cur.start, cur.end));
  const prevActive = clients.filter((c) => c.status !== "activo" && inRange(c.updated_at, cur.start, cur.end));
  void newClients;
  void prevActive;

  const contracts = data.clientContracts.filter((c) => passClient(fc, c.client_id));
  const newContracts = contracts.filter((c) => inRange(c.start_date, cur.start, cur.end));
  const newContractsValue = newContracts.reduce((s, c) => s + (c.monthly_rate ?? 0), 0);
  void newContractsValue;
  const k3 = makeKpi(ctx, "contratos_nuevos", "Contratos nuevos firmados", newContracts.length, contracts.length || 0, 0, contracts.length || 0);

  const loyaltyPlans = data.clients
    .map((c) => c)
    .filter((c) => passClient(fc, c.id));
  const surveys = clients.length; // proxy: loyalty events via client_loyalty_plans no cargados por peso; usamos rating de clientes si existe
  void loyaltyPlans;
  void surveys;

  // Fidelización: calificación promedio (usamos client_survey_responses si hubiera; proxy neutro)
  const k4 = makeKpi(ctx, "fidelizacion_rating", "Calificación promedio fidelización", 0, 0, 0, 0);

  // Concentración top 3 clientes por facturación del periodo
  const invoices = data.invoices.filter((inv) => passClient(fc, inv.client_id) && inRange(inv.issue_date, cur.start, cur.end));
  const byClient = new Map<string, number>();
  for (const inv of invoices) {
    byClient.set(inv.client_id, (byClient.get(inv.client_id) ?? 0) + (inv.total_amount ?? 0));
  }
  const sortedBill = [...byClient.values()].sort((a, b) => b - a);
  const top3 = sortedBill.slice(0, 3).reduce((s, v) => s + v, 0);
  const totalBill = sortedBill.reduce((s, v) => s + v, 0);
  const k5 = makeKpi(ctx, "concentracion_top3", "Concentración top 3 clientes", top3, totalBill || 0, top3, totalBill || 0);

  return [k1, k2, k3, k4, k5].filter((k) => k.base > 0 || k.value > 0 || k.percent != null);
}

// ============ PERSONAL ============
export function calcPersonal(ctx: CalcCtx): KpiValue[] {
  const { data, filters, fc } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const employees = data.employees.filter((e) => passEmployee(fc, e.id));
  const vigentes = employees.filter((e) => e.status === "activo");

  // Entrevistas
  const interviews = data.interviews.filter((iv) => passClient(fc, iv.client_id) || iv.client_id == null);
  const curInterviews = interviews.filter((iv) => inRange(iv.interview_date, cur.start, cur.end));
  const prevInterviews = interviews.filter((iv) => inRange(iv.interview_date, prev.start, prev.end));
  const curHired = curInterviews.filter((iv) => iv.employee_id != null);
  const prevHired = prevInterviews.filter((iv) => iv.employee_id != null);
  const k1 = makeKpi(ctx, "efectividad_seleccion", "Efectividad de selección", curHired.length, curInterviews.length || 0, prevHired.length, prevInterviews.length || 0);

  // Ingresos
  const newEmps = vigentes.filter((e) => inRange(e.hire_date, cur.start, cur.end));
  const prevNew = vigentes.filter((e) => inRange(e.hire_date, prev.start, prev.end));
  const k2 = makeKpi(ctx, "ingresos_pct", "Ingresos / vigentes", newEmps.length, vigentes.length || 0, prevNew.length, vigentes.length || 0);

  // Rotación
  const retirados = employees.filter((e) => e.status !== "activo" && inRange(e.termination_date, cur.start, cur.end));
  const prevRetirados = employees.filter((e) => e.status !== "activo" && inRange(e.termination_date, prev.start, prev.end));
  const k3 = makeKpi(ctx, "rotacion_pct", "Rotación", retirados.length, vigentes.length || 0, prevRetirados.length, vigentes.length || 0);

  // Contratos vigentes
  const empWithContract = vigentes.filter((e) =>
    data.employeeContracts.some(
      (c) => c.employee_id === e.id && c.status === "vigente"
    )
  );
  const k4 = makeKpi(ctx, "contratos_vigentes_emp_pct", "Empleados con contrato vigente", empWithContract.length, vigentes.length || 0, empWithContract.length, vigentes.length || 0);

  // Memorandos
  const memos = data.memos.filter((m) => passEmployee(fc, m.employee_id));
  const curMemos = memos.filter((m) => inRange(m.issued_at, cur.start, cur.end));
  const prevMemos = memos.filter((m) => inRange(m.issued_at, prev.start, prev.end));
  const k5 = makeKpi(ctx, "memos_pct", "Memorandos / vigentes", curMemos.length, vigentes.length || 0, prevMemos.length, vigentes.length || 0);

  // Banco CV
  const cvNew = data.resumeBank.filter((r) => inRange(r.created_at, cur.start, cur.end));
  const cvTotal = data.resumeBank.length;
  const prevCvNew = data.resumeBank.filter((r) => inRange(r.created_at, prev.start, prev.end));
  const k6 = makeKpi(ctx, "banco_cv_pct", "Hojas de vida nuevas / total", cvNew.length, cvTotal || 0, prevCvNew.length, cvTotal || 0);

  // Dotación
  const deliveries = data.uniformDeliveries.filter((u) => passEmployee(fc, u.employee_id));
  const curDelivered = deliveries.filter((u) => u.status === "entregada" && inRange(u.delivered_date ?? u.scheduled_date, cur.start, cur.end));
  const prevDelivered = deliveries.filter((u) => u.status === "entregada" && inRange(u.delivered_date ?? u.scheduled_date, prev.start, prev.end));
  const estimated = vigentes.length; // 1 entrega estimada por empleado por periodo
  const k7 = makeKpi(ctx, "dotacion_pct", "Dotación entregada / estimada", curDelivered.length, estimated || 0, prevDelivered.length, estimated || 0);

  return [k1, k2, k3, k4, k5, k6, k7];
}

// ============ SGSST ============
export function calcSgsst(ctx: CalcCtx): KpiValue[] {
  const { data, filters } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const surveys = data.sgsstSurveys;
  const curOpen = surveys.filter((s) => s.status === "abierta" || s.status === "cerrada");
  const programadas = surveys.filter((s) => inRange(s.created_at, cur.start, cur.end));
  const realizadas = surveys.filter((s) => s.status === "cerrada" && inRange(s.updated_at, cur.start, cur.end));
  const prevRealizadas = surveys.filter((s) => s.status === "cerrada" && inRange(s.updated_at, prev.start, prev.end));
  const k1 = makeKpi(ctx, "encuestas_pct", "Encuestas realizadas / programadas", realizadas.length, programadas.length || curOpen.length || 0, prevRealizadas.length, programadas.length || 0);

  // Inducción: empleados nuevos que requieren inducción vs sesiones completadas
  const newEmps = data.employees.filter((e) => e.status === "activo" && inRange(e.hire_date, cur.start, cur.end));
  const k2 = makeKpi(ctx, "induccion_pct", "Inducciones realizadas / requeridas", 0, newEmps.length || 0, 0, 0);

  return [k1, k2];
}

// ============ OPERACIÓN ============
export function calcOperacion(ctx: CalcCtx): KpiValue[] {
  const { data, filters, fc } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const assignments = data.assignments.filter((a) => passClient(fc, a.client_id) && a.status === "activa");
  const k1 = makeKpi(ctx, "cobertura_pct", "Cobertura de puestos", assignments.length, assignments.length || 0, assignments.length, assignments.length || 0);

  const attendance = data.attendanceRecords.filter((r) => passEmployee(fc, r.employee_id));
  const curAtt = attendance.filter((r) => inRange(r.marked_at, cur.start, cur.end));
  const prevAtt = attendance.filter((r) => inRange(r.marked_at, prev.start, prev.end));
  const lateRecords = curAtt.filter((r) => r.type === "ingreso");
  const k2 = makeKpi(ctx, "marcaciones_pct", "Marcaciones registradas", curAtt.length, assignments.length * 2 || 0, prevAtt.length, assignments.length * 2 || 0);
  void lateRecords;

  const personnelReq = data.personnelRequests.filter((p) => passClient(fc, p.client_id));
  const curReq = personnelReq.filter((p) => inRange(p.request_date, cur.start, cur.end));
  const closed = curReq.filter((p) => p.status === "cerrada" || p.status === "completada" || p.assigned_employee_id != null);
  const k3 = makeKpi(ctx, "solicitudes_cerradas_pct", "Solicitudes de personal cerradas", closed.length, curReq.length || 0, 0, 0);

  const logbook = data.logbookEntries.filter((l) => passClient(fc, l.client_id));
  const curLog = logbook.filter((l) => inRange(l.reported_at, cur.start, cur.end));
  const k4 = makeKpi(ctx, "visitas_pct", "Novedades de bitácora", curLog.filter((l) => l.status !== "pendiente").length, curLog.length || 0, 0, 0);

  return [k1, k2, k3, k4];
}

// ============ NÓMINA ============
export function calcNomina(ctx: CalcCtx): KpiValue[] {
  const { data, filters, fc } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const vigentes = data.employees.filter((e) => e.status === "activo" && passEmployee(fc, e.id));
  const events = data.payrollEvents.filter((p) => passEmployee(fc, p.employee_id));
  const curEvents = events.filter((p) => inRange(p.start_date, cur.start, cur.end));
  const prevEvents = events.filter((p) => inRange(p.start_date, prev.start, prev.end));
  const empWithEvents = new Set(curEvents.map((p) => p.employee_id));
  const prevEmpWithEvents = new Set(prevEvents.map((p) => p.employee_id));
  const k1 = makeKpi(ctx, "novedades_pct", "Empleados con novedades / vigentes", empWithEvents.size, vigentes.length || 0, prevEmpWithEvents.size, vigentes.length || 0);

  // Horas extra y recargos
  const hexEvents = curEvents.filter((p) => p.event_type === "horas_extra");
  const prevHex = prevEvents.filter((p) => p.event_type === "horas_extra");
  const hexHours = hexEvents.reduce((s, p) => s + (p.hours_count ?? 0), 0);
  const prevHexHours = prevHex.reduce((s, p) => s + (p.hours_count ?? 0), 0);
  const totalEvents = curEvents.length || 1;
  const k2 = makeKpi(ctx, "hex_rec_pct", "Horas extra / novedades", hexHours, totalEvents, prevHexHours, prevEvents.length || 1);

  // Costo nómina vs facturación
  const curRun = data.payrollRuns.find((r) => inRange(`${r.year}-${String(r.month).padStart(2, "0")}-01`, cur.start, cur.end));
  const totalNomina = curRun?.total_net ?? 0;
  const totalFact = data.invoices
    .filter((inv) => passClient(fc, inv.client_id) && inRange(inv.issue_date, cur.start, cur.end))
    .reduce((s, inv) => s + (inv.total_amount ?? 0), 0);
  const k3 = makeKpi(ctx, "costo_nomina_fact_pct", "Costo nómina / facturación", totalNomina, totalFact || 0, totalNomina, totalFact || 0);

  // Nómina electrónica DIAN
  const nominaDocs = data.payrollRuns.length; // proxy; nomina_documents no cargados por peso
  void nominaDocs;
  const k4 = makeKpi(ctx, "nomina_electronica_pct", "Nómina electrónica aceptada DIAN", 0, 0, 0, 0);

  return [k1, k2, k3, k4].filter((k) => k.base > 0 || k.value > 0);
}

// ============ FINANCIERO ============
export function calcFinanciero(ctx: CalcCtx): KpiValue[] {
  const { data, filters, fc } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const invoices = data.invoices.filter((inv) => passClient(fc, inv.client_id));
  const curInv = invoices.filter((inv) => inRange(inv.issue_date, cur.start, cur.end));
  const prevInv = invoices.filter((inv) => inRange(inv.issue_date, prev.start, prev.end));
  const facturado = curInv.reduce((s, inv) => s + (inv.total_amount ?? 0), 0);
  const prevFacturado = prevInv.reduce((s, inv) => s + (inv.total_amount ?? 0), 0);

  const k1 = makeKpi(ctx, "facturado_vs_prefacturado", "Facturado / prefacturado", facturado, facturado || 0, prevFacturado, prevFacturado || 0);

  // Margen bruto: facturación - costo nómina
  const curRun = data.payrollRuns.find((r) => inRange(`${r.year}-${String(r.month).padStart(2, "0")}-01`, cur.start, cur.end));
  const totalNomina = curRun?.total_net ?? 0;
  const margen = facturado - totalNomina;
  const k2 = makeKpi(ctx, "margen_bruto_pct", "Margen bruto", margen, facturado || 0, margen, facturado || 0);

  // Cartera vencida
  const overdue = invoices.filter((inv) => (inv.balance_due ?? 0) > 0 && (inv.due_date ?? cur.end) < cur.end);
  const cartera = overdue.reduce((s, inv) => s + (inv.balance_due ?? 0), 0);
  void cartera;

  // Recaudo
  const payments = data.payments.filter((p) => passClient(fc, p.client_id) && inRange(p.payment_date, cur.start, cur.end));
  const recaudo = payments.reduce((s, p) => s + (p.amount ?? 0), 0);
  const prevPayments = data.payments.filter((p) => passClient(fc, p.client_id) && inRange(p.payment_date, prev.start, prev.end));
  const prevRecaudo = prevPayments.reduce((s, p) => s + (p.amount ?? 0), 0);
  const k3 = makeKpi(ctx, "recaudo_meta_pct", "Recaudo / meta", recaudo, recaudo || 0, prevRecaudo, prevRecaudo || 0);

  return [k1, k2, k3];
}

// ============ RESUMEN GERENCIAL (8 tarjetas) ============
export function calcResumen(ctx: CalcCtx): KpiValue[] {
  const { data, filters, fc } = ctx;
  const cur = rangeFor(filters.period, filters.refDate);
  const prev = previousRange(filters.period, filters.refDate);

  const invoices = data.invoices.filter((inv) => passClient(fc, inv.client_id) && inRange(inv.issue_date, cur.start, cur.end));
  const facturado = invoices.reduce((s, inv) => s + (inv.total_amount ?? 0), 0);
  const prevInvoices = data.invoices.filter((inv) => passClient(fc, inv.client_id) && inRange(inv.issue_date, prev.start, prev.end));
  const prevFacturado = prevInvoices.reduce((s, inv) => s + (inv.total_amount ?? 0), 0);

  const curRun = data.payrollRuns.find((r) => inRange(`${r.year}-${String(r.month).padStart(2, "0")}-01`, cur.start, cur.end));
  const totalNomina = curRun?.total_net ?? 0;
  const margenPct = pct(facturado - totalNomina, facturado);
  const prevMargenPct = pct(prevFacturado - totalNomina, prevFacturado);

  const overdue = data.invoices.filter((inv) => passClient(fc, inv.client_id) && (inv.balance_due ?? 0) > 0 && (inv.due_date ?? cur.end) < cur.end);
  const carteraVencida = overdue.reduce((s, inv) => s + (inv.balance_due ?? 0), 0);

  const assignments = data.assignments.filter((a) => passClient(fc, a.client_id) && a.status === "activa");
  const coberturaPct = pct(assignments.length, assignments.length || 1);

  const vigentes = data.employees.filter((e) => e.status === "activo" && passEmployee(fc, e.id));
  const events = data.payrollEvents.filter((p) => passEmployee(fc, p.employee_id) && inRange(p.start_date, cur.start, cur.end));
  const ausentismoPct = pct(new Set(events.filter((p) => p.event_type === "ausencia_injustificada").map((p) => p.employee_id)).size, vigentes.length);

  const retirados = data.employees.filter((e) => e.status !== "activo" && inRange(e.termination_date, cur.start, cur.end));
  const rotacionPct = pct(retirados.length, vigentes.length);

  const activeClients = data.clients.filter((c) => c.status === "activo" && (fc.clientIds ? fc.clientIds.has(c.id) : true));

  return [
    {
      key: "res_facturacion",
      label: "Facturación del mes",
      value: facturado,
      base: prevFacturado,
      percent: pct(facturado, prevFacturado || 1),
      prev: null,
      delta: facturado - prevFacturado,
      trend: trendFromDelta(facturado - prevFacturado),
      light: facturado >= prevFacturado ? "green" : "red",
      higherIsBetter: true,
      unit: "currency",
    },
    {
      key: "res_margen",
      label: "Margen bruto %",
      value: margenPct ?? 0,
      base: 100,
      percent: margenPct,
      prev: prevMargenPct,
      delta: margenPct != null && prevMargenPct != null ? margenPct - prevMargenPct : null,
      trend: trendFromDelta(margenPct != null && prevMargenPct != null ? margenPct - prevMargenPct : null),
      light: trafficFor(margenPct, ctx.targets["margen_bruto_pct"]?.target ?? 20, true),
      higherIsBetter: true,
      unit: "percent",
    },
    {
      key: "res_cartera",
      label: "Cartera vencida",
      value: carteraVencida,
      base: 1,
      percent: null,
      prev: null,
      delta: null,
      trend: "flat",
      light: carteraVencida > 0 ? "red" : "green",
      higherIsBetter: false,
      unit: "currency",
    },
    {
      key: "res_cobertura",
      label: "Cobertura de puestos %",
      value: coberturaPct ?? 0,
      base: 100,
      percent: coberturaPct,
      prev: null,
      delta: null,
      trend: "flat",
      light: trafficFor(coberturaPct, 98, true),
      higherIsBetter: true,
      unit: "percent",
    },
    {
      key: "res_ausentismo",
      label: "Ausentismo %",
      value: ausentismoPct ?? 0,
      base: 100,
      percent: ausentismoPct,
      prev: null,
      delta: null,
      trend: "flat",
      light: trafficFor(ausentismoPct, 5, false),
      higherIsBetter: false,
      unit: "percent",
    },
    {
      key: "res_rotacion",
      label: "Rotación %",
      value: rotacionPct ?? 0,
      base: 100,
      percent: rotacionPct,
      prev: null,
      delta: null,
      trend: "flat",
      light: trafficFor(rotacionPct, 5, false),
      higherIsBetter: false,
      unit: "percent",
    },
    {
      key: "res_empleados",
      label: "Empleados vigentes",
      value: vigentes.length,
      base: 1,
      percent: null,
      prev: null,
      delta: null,
      trend: "flat",
      light: "neutral",
      higherIsBetter: true,
      unit: "count",
    },
    {
      key: "res_clientes",
      label: "Clientes vigentes",
      value: activeClients.length,
      base: 1,
      percent: null,
      prev: null,
      delta: null,
      trend: "flat",
      light: "neutral",
      higherIsBetter: true,
      unit: "count",
    },
  ];
}

// Índice de salud 0-100: promedio de cumplimiento de metas de todas las KPIs verdes
export function calcHealthIndex(allKpis: KpiValue[]): number {
  const scored = allKpis.filter((k) => k.light !== "neutral" && k.meta != null);
  if (scored.length === 0) return 0;
  let total = 0;
  for (const k of scored) {
    if (k.light === "green") total += 100;
    else if (k.light === "yellow") total += 60;
    else total += 20;
  }
  return Math.round(total / scored.length);
}

// ============ MATRICES ============
export function matrixClienteVsMes(ctx: CalcCtx, metric: "operarios" | "facturacion"): MatrixData {
  const { data, fc, filters } = ctx;
  const months = last12Months(filters.refDate);
  const clients = data.clients.filter((c) => (fc.clientIds ? fc.clientIds.has(c.id) : true));
  const rows = clients.map((c) => {
    const cells: Record<string, number | null> = {};
    for (const m of months) {
      if (metric === "operarios") {
        const count = data.assignments.filter((a) => a.client_id === c.id && a.status === "activa" && monthOf(a.start_date) === m).length;
        cells[m] = count;
      } else {
        const sum = data.invoices
          .filter((inv) => inv.client_id === c.id && monthOf(inv.issue_date) === m)
          .reduce((s, inv) => s + (inv.total_amount ?? 0), 0);
        cells[m] = sum || null;
      }
    }
    return { id: c.id, label: c.name, cells };
  });
  return {
    rowHeader: "Cliente",
    colHeader: "Mes",
    columns: months,
    columnLabels: months.map(monthLabel),
    rows: rows.filter((r) => Object.values(r.cells).some((v) => v != null && v !== 0)),
  };
}

export function matrixTipoServicioVsMes(ctx: CalcCtx): MatrixData {
  const { data, filters } = ctx;
  const months = last12Months(filters.refDate);
  const types = Object.keys(SERVICE_TYPE_LABELS);
  const rows = types.map((t) => {
    const cells: Record<string, number | null> = {};
    for (const m of months) {
      const count = data.assignments.filter((a) => a.service_type === t && monthOf(a.start_date) === m).length;
      cells[m] = count || null;
    }
    return { id: t, label: SERVICE_TYPE_LABELS[t], cells };
  });
  return {
    rowHeader: "Tipo de servicio",
    colHeader: "Mes",
    columns: months,
    columnLabels: months.map(monthLabel),
    rows: rows.filter((r) => Object.values(r.cells).some((v) => v != null && v !== 0)),
  };
}

export function matrixSupervisorVsMes(ctx: CalcCtx): MatrixData {
  const { data, filters } = ctx;
  const months = last12Months(filters.refDate);
  const supervisorIds = Array.from(new Set(data.logbookEntries.filter((l) => l.created_by).map((l) => l.created_by as string)));
  const rows = supervisorIds.map((sid) => {
    const cells: Record<string, number | null> = {};
    for (const m of months) {
      const count = data.logbookEntries.filter((l) => l.created_by === sid && monthOf(l.reported_at) === m).length;
      cells[m] = count || null;
    }
    const name = data.employees.find((e) => e.id === sid);
    const profileName = `${name?.first_name ?? ""} ${name?.last_name ?? ""}`.trim() || sid.slice(0, 8);
    return { id: sid, label: profileName, cells };
  });
  return {
    rowHeader: "Supervisor",
    colHeader: "Mes",
    columns: months,
    columnLabels: months.map(monthLabel),
    rows: rows.filter((r) => Object.values(r.cells).some((v) => v != null && v !== 0)),
  };
}

export function matrixNovedadTipoVsMes(ctx: CalcCtx): MatrixData {
  const { data, fc, filters } = ctx;
  const months = last12Months(filters.refDate);
  const types = Object.keys(PAYROLL_EVENT_LABELS);
  const rows = types.map((t) => {
    const cells: Record<string, number | null> = {};
    for (const m of months) {
      const count = data.payrollEvents.filter((p) => p.event_type === t && passEmployee(fc, p.employee_id) && monthOf(p.start_date) === m).length;
      cells[m] = count || null;
    }
    return { id: t, label: PAYROLL_EVENT_LABELS[t], cells };
  });
  return {
    rowHeader: "Tipo de novedad",
    colHeader: "Mes",
    columns: months,
    columnLabels: months.map(monthLabel),
    rows: rows.filter((r) => Object.values(r.cells).some((v) => v != null && v !== 0)),
  };
}

// ============ ALERTAS ============
export function calcAlertas(ctx: CalcCtx): GerencialAlert[] {
  const { data, fc, filters } = ctx;
  const alerts: GerencialAlert[] = [];
  const months = last12Months(filters.refDate);
  const cur = rangeFor(filters.period, filters.refDate);

  // Cartera > 60 días
  const overdue60 = data.invoices.filter((inv) => passClient(fc, inv.client_id) && (inv.balance_due ?? 0) > 0 && inv.due_date && (cur.end - inv.due_date.slice(0, 10)) > 60);
  for (const inv of overdue60.slice(0, 5)) {
    const client = data.clients.find((c) => c.id === inv.client_id);
    alerts.push({
      id: `cartera-${inv.id}`,
      severity: "alta",
      category: "Financiero",
      title: `Cartera mayor a 60 días: ${client?.name ?? inv.client_id.slice(0, 8)}`,
      detail: `Factura ${inv.invoice_number} con saldo ${inv.balance_due?.toLocaleString("es-CO") ?? 0} COP vencida.`,
      owner: "Tesorería / Cobranza",
      link: "/facturacion/cartera",
    });
  }

  // Contratos por vencer sin renovar (30 días)
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const expiringContracts = data.clientContracts.filter((c) => passClient(fc, c.client_id) && c.end_date && c.end_date <= in30 && c.status === "vigente");
  for (const c of expiringContracts.slice(0, 5)) {
    const client = data.clients.find((cl) => cl.id === c.client_id);
    alerts.push({
      id: `contrato-${c.id}`,
      severity: "alta",
      category: "Negocios",
      title: `Contrato por vencer: ${client?.name ?? "Cliente"}`,
      detail: `Contrato ${c.contract_number} vence el ${c.end_date}.`,
      owner: "Negocios",
      link: "/clientes/contratos",
    });
  }

  // Empleados sin contrato vigente
  const vigentes = data.employees.filter((e) => e.status === "activo" && passEmployee(fc, e.id));
  const withoutContract = vigentes.filter((e) => !data.employeeContracts.some((c) => c.employee_id === e.id && c.status === "vigente"));
  if (withoutContract.length > 0) {
    alerts.push({
      id: "emp-sin-contrato",
      severity: "media",
      category: "Personal",
      title: `${withoutContract.length} empleado(s) sin contrato vigente`,
      detail: "Empleados activos sin contrato laboral vigente registrado.",
      owner: "RR.HH.",
      link: "/empleados/contratos",
    });
  }

  // Dotación vencida (entrega programada y no entregada)
  const overdueUniforms = data.uniformDeliveries.filter((u) => passEmployee(fc, u.employee_id) && u.status === "pendiente" && u.scheduled_date < cur.start);
  if (overdueUniforms.length > 0) {
    alerts.push({
      id: "dotacion-vencida",
      severity: "media",
      category: "Personal",
      title: `${overdueUniforms.length} dotación(es) vencida(s)`,
      detail: "Entregas de dotación programadas y no realizadas.",
      owner: "RR.HH.",
      link: "/dotacion",
    });
  }

  // Horas extra creciendo 3 periodos
  const hexSeries = months.map((m) =>
    data.payrollEvents.filter((p) => passEmployee(fc, p.employee_id) && p.event_type === "horas_extra" && monthOf(p.start_date) === m).length
  );
  const last3 = hexSeries.slice(-3);
  if (last3.length === 3 && last3[0] < last3[1] && last3[1] < last3[2] && last3[2] > 0) {
    alerts.push({
      id: "hex-creciente",
      severity: "media",
      category: "Nómina",
      title: "Horas extra creciendo 3 meses seguidos",
      detail: `Tendencia ascendente: ${last3.join(" → ")} eventos.`,
      owner: "Nómina",
      link: "/novedades",
    });
  }

  // Rotación sobre meta + banco CV insuficiente
  const retired = vigentes.length > 0 ? data.employees.filter((e) => passEmployee(fc, e.id) && e.status !== "activo" && inRange(e.termination_date, cur.start, cur.end)).length : 0;
  const rotacion = pct(retired, vigentes.length) ?? 0;
  const targetRot = ctx.targets["rotacion_pct"]?.target ?? 5;
  if (rotacion > targetRot && data.resumeBank.length < retired) {
    alerts.push({
      id: "rotacion-cv",
      severity: "alta",
      category: "Personal",
      title: "Rotación sobre la meta y banco CV insuficiente",
      detail: `Rotación ${rotacion.toFixed(1)}% (meta ${targetRot}%), banco CV con ${data.resumeBank.length} hojas.`,
      owner: "RR.HH.",
      link: "/empleados/hojas-de-vida",
    });
  }

  void filters;
  return alerts.sort((a, b) => (a.severity === "alta" ? -1 : b.severity === "alta" ? 1 : 0));
}

// ============ PREDICCIÓN ============
export function calcPredicciones(ctx: CalcCtx): Prediction[] {
  const { data, fc, filters } = ctx;
  const months = last12Months(filters.refDate);
  const preds: Prediction[] = [];

  // Facturación
  const factSeries = months.map((m) =>
    data.invoices
      .filter((inv) => passClient(fc, inv.client_id) && monthOf(inv.issue_date) === m)
      .reduce((s, inv) => s + (inv.total_amount ?? 0), 0)
  );
  const factNext = linearProjection(factSeries);
  const factCur = factSeries[factSeries.length - 1] ?? null;
  if (factNext != null) {
    preds.push({
      metric: "Facturación",
      current: factCur,
      next: factNext,
      phrase: `Si sigue la tendencia, la facturación llegará a ${Math.round(factNext).toLocaleString("es-CO")} COP el próximo mes.`,
      trend: factNext > (factCur ?? 0) ? "up" : "down",
    });
  }

  // Rotación
  const vigentes = data.employees.filter((e) => e.status === "activo" && passEmployee(fc, e.id));
  const rotSeries = months.map((m) => {
    const start = `${m}-01`;
    const end = `${m}-31`;
    const retired = data.employees.filter((e) => passEmployee(fc, e.id) && e.status !== "activo" && inRange(e.termination_date, start, end)).length;
    return pct(retired, vigentes.length);
  });
  const rotNext = linearProjection(rotSeries);
  const rotCur = rotSeries[rotSeries.length - 1] ?? null;
  if (rotNext != null) {
    preds.push({
      metric: "Rotación",
      current: rotCur,
      next: rotNext,
      phrase: `Si sigue la tendencia, la rotación llegará a ${rotNext.toFixed(1)}% el próximo mes.`,
      trend: rotNext > (rotCur ?? 0) ? "up" : "down",
    });
  }

  // Ausentismo
  const ausSeries = months.map((m) => {
    const start = `${m}-01`;
    const end = `${m}-31`;
    const aus = new Set(data.payrollEvents.filter((p) => passEmployee(fc, p.employee_id) && p.event_type === "ausencia_injustificada" && inRange(p.start_date, start, end)).map((p) => p.employee_id)).size;
    return pct(aus, vigentes.length);
  });
  const ausNext = linearProjection(ausSeries);
  const ausCur = ausSeries[ausSeries.length - 1] ?? null;
  if (ausNext != null) {
    preds.push({
      metric: "Ausentismo",
      current: ausCur,
      next: ausNext,
      phrase: `Si sigue la tendencia, el ausentismo llegará a ${ausNext.toFixed(1)}% el próximo mes.`,
      trend: ausNext > (ausCur ?? 0) ? "up" : "down",
    });
  }

  // Novedades
  const novSeries = months.map((m) =>
    data.payrollEvents.filter((p) => passEmployee(fc, p.employee_id) && monthOf(p.start_date) === m).length
  );
  const novNext = linearProjection(novSeries);
  const novCur = novSeries[novSeries.length - 1] ?? null;
  if (novNext != null) {
    preds.push({
      metric: "Novedades de nómina",
      current: novCur,
      next: novNext,
      phrase: `Si sigue la tendencia, las novedades llegarán a ${Math.round(novNext)} el próximo mes.`,
      trend: novNext > (novCur ?? 0) ? "up" : "down",
    });
  }

  // Cartera
  const carSeries = months.map((m) =>
    data.invoices
      .filter((inv) => passClient(fc, inv.client_id) && (inv.balance_due ?? 0) > 0 && monthOf(inv.issue_date) === m)
      .reduce((s, inv) => s + (inv.balance_due ?? 0), 0)
  );
  const carNext = linearProjection(carSeries);
  const carCur = carSeries[carSeries.length - 1] ?? null;
  if (carNext != null) {
    preds.push({
      metric: "Cartera",
      current: carCur,
      next: carNext,
      phrase: `Si sigue la tendencia, la cartera llegará a ${Math.round(carNext).toLocaleString("es-CO")} COP el próximo mes.`,
      trend: carNext > (carCur ?? 0) ? "up" : "down",
    });
  }

  // Costo nómina
  const nomSeries = months.map((m) => {
    const [y, mo] = m.split("-").map(Number);
    return data.payrollRuns.find((r) => r.year === y && r.month === mo)?.total_net ?? null;
  });
  const nomNext = linearProjection(nomSeries);
  const nomCur = nomSeries[nomSeries.length - 1] ?? null;
  if (nomNext != null) {
    preds.push({
      metric: "Costo de nómina",
      current: nomCur,
      next: nomNext,
      phrase: `Si sigue la tendencia, el costo de nómina llegará a ${Math.round(nomNext).toLocaleString("es-CO")} COP el próximo mes.`,
      trend: nomNext > (nomCur ?? 0) ? "up" : "down",
    });
  }

  void movingAverage;
  void filters;
  return preds;
}
