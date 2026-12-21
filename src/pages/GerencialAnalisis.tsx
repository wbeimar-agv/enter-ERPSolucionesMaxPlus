import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Activity, Gauge } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useGerencialData, useFilterContext } from "@/lib/gerencial-data";
import type { AnalyticsFilters, IndicatorTarget } from "@/lib/gerencial-types";
import { loadTargets, TRAFFIC_BG } from "@/lib/gerencial-types";
import {
  calcNegocios,
  calcPersonal,
  calcSgsst,
  calcOperacion,
  calcNomina,
  calcFinanciero,
  calcResumen,
  calcAlertas,
  calcPredicciones,
  calcHealthIndex,
  matrixClienteVsMes,
  matrixTipoServicioVsMes,
  matrixSupervisorVsMes,
  matrixNovedadTipoVsMes,
} from "@/lib/gerencial-calc";
import type { CalcCtx } from "@/lib/gerencial-calc";
import { useSpecialMode } from "@/contexts/special-mode";
import FilterBar from "@/components/gerencial/FilterBar";
import KpiCard from "@/components/gerencial/KpiCard";
import HeatMatrix from "@/components/gerencial/HeatMatrix";
import TrendChart from "@/components/gerencial/TrendChart";
import RankingChart from "@/components/gerencial/RankingChart";
import CompositionChart from "@/components/gerencial/CompositionChart";
import AlertsPanel from "@/components/gerencial/AlertsPanel";
import ExportButtons from "@/components/gerencial/ExportButtons";
import TargetsDialog from "@/components/gerencial/TargetsDialog";
import TopByType from "@/components/gerencial/TopByType";
import { last12Months, monthLabel, formatCurrency, formatNumber } from "@/lib/gerencial-period";
import { PAYROLL_EVENT_LABELS } from "@/lib/gerencial-types";

const GerencialAnalisis = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const navigate = useNavigate();
  const { data, loading, error } = useGerencialData();
  const printRef = useRef<HTMLDivElement>(null);

  const [filters, setFilters] = useState<AnalyticsFilters>({
    period: "month",
    refDate: new Date().toISOString().slice(0, 10),
    clientId: "all",
    serviceType: "all",
    supervisorId: "all",
    jobPositionId: "all",
  });
  const [targets, setTargets] = useState<IndicatorTarget[]>(() => loadTargets());
  const [detailKpi, setDetailKpi] = useState<string | null>(null);

  const canEdit = profile?.role === "admin" || profile?.role === "gerencia";
  // Permisos por rol: gerencia/admin ven todo; supervisor solo Operación; RRHH ve Personal/SGSST/Nómina
  const role = profile?.role;
  const visiblePerspectives = useMemo(() => {
    if (role === "admin" || role === "gerencia") {
      return ["resumen", "negocios", "personal", "sgsst", "operacion", "nomina", "financiero", "alertas"];
    }
    if (role === "supervisor") {
      return ["operacion", "resumen"];
    }
    if (role === "coordinador_rrhh") {
      return ["personal", "sgsst", "nomina", "resumen"];
    }
    return ["resumen"];
  }, [role]);

  const fc = useFilterContext(data, filters);

  const ctx: CalcCtx | null = useMemo(() => {
    if (!data) return null;
    const targetMap: Record<string, IndicatorTarget> = {};
    for (const t of targets) targetMap[t.key] = t;
    return { data, filters, fc, targets: targetMap, isSpecial };
  }, [data, filters, fc, targets, isSpecial]);

  // ===== Cálculos derivados =====
  const resumen = useMemo(() => (ctx ? calcResumen(ctx) : []), [ctx]);
  const negocios = useMemo(() => (ctx ? calcNegocios(ctx) : []), [ctx]);
  const personal = useMemo(() => (ctx ? calcPersonal(ctx) : []), [ctx]);
  const sgsst = useMemo(() => (ctx ? calcSgsst(ctx) : []), [ctx]);
  const operacion = useMemo(() => (ctx ? calcOperacion(ctx) : []), [ctx]);
  const nomina = useMemo(() => (ctx ? calcNomina(ctx) : []), [ctx]);
  const financiero = useMemo(() => (ctx ? calcFinanciero(ctx) : []), [ctx]);
  const alerts = useMemo(() => (ctx ? calcAlertas(ctx) : []), [ctx]);
  const predictions = useMemo(() => (ctx ? calcPredicciones(ctx) : []), [ctx]);

  const allKpis = useMemo(
    () => [...resumen, ...negocios, ...personal, ...sgsst, ...operacion, ...nomina, ...financiero],
    [resumen, negocios, personal, sgsst, operacion, nomina, financiero]
  );
  const healthIndex = useMemo(() => calcHealthIndex(allKpis), [allKpis]);

  // ===== Matrices =====
  const mClienteMesOp = useMemo(() => (ctx ? matrixClienteVsMes(ctx, "operarios") : emptyMatrix("Cliente")), [ctx]);
  const mClienteMesFact = useMemo(() => (ctx ? matrixClienteVsMes(ctx, "facturacion") : emptyMatrix("Cliente")), [ctx]);
  const mTipoMes = useMemo(() => (ctx ? matrixTipoServicioVsMes(ctx) : emptyMatrix("Tipo de servicio")), [ctx]);
  const mSupMes = useMemo(() => (ctx ? matrixSupervisorVsMes(ctx) : emptyMatrix("Supervisor")), [ctx]);
  const mNovTipoMes = useMemo(() => (ctx ? matrixNovedadTipoVsMes(ctx) : emptyMatrix("Tipo de novedad")), [ctx]);

  // ===== Tendencias =====
  const months = last12Months(filters.refDate);
  const factTrend = useMemo(() => {
    if (!ctx) return [];
    return months.map((m) => ({
      month: m,
      value: ctx.data.invoices
        .filter((inv) => (!fc.clientIds || fc.clientIds.has(inv.client_id)) && inv.issue_date?.slice(0, 7) === m)
        .reduce((s, inv) => s + (inv.total_amount ?? 0), 0),
    }));
  }, [ctx, fc, months]);

  const rotTrend = useMemo(() => {
    if (!ctx) return [];
    const vigentes = ctx.data.employees.filter((e) => e.status === "activo");
    return months.map((m) => {
      const retired = ctx.data.employees.filter((e) => e.status !== "activo" && e.termination_date?.slice(0, 7) === m).length;
      const p = vigentes.length ? (retired / vigentes.length) * 100 : null;
      return { month: m, value: p };
    });
  }, [ctx, months]);

  // Rankings
  const topClientesFact = useMemo(() => {
    if (!ctx) return [];
    const map = new Map<string, number>();
    for (const inv of ctx.data.invoices) {
      if (fc.clientIds && !fc.clientIds.has(inv.client_id)) continue;
      map.set(inv.client_id, (map.get(inv.client_id) ?? 0) + (inv.total_amount ?? 0));
    }
    return [...map.entries()]
      .map(([id, value]) => ({ name: ctx.data.clients.find((c) => c.id === id)?.name ?? "—", value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [ctx, fc]);

  const topMemosEmp = useMemo(() => {
    if (!ctx) return [];
    const map = new Map<string, number>();
    for (const m of ctx.data.memos) {
      if (fc.employeeIds && !fc.employeeIds.has(m.employee_id)) continue;
      map.set(m.employee_id, (map.get(m.employee_id) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([id, value]) => ({ name: empName(ctx.data, id), value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 10);
  }, [ctx, fc]);

  const compositionNovedades = useMemo(() => {
    if (!ctx) return [];
    return Object.entries(PAYROLL_EVENT_LABELS).map(([key, name]) => ({
      name,
      value: ctx.data.payrollEvents.filter((p) => p.event_type === key && (!fc.employeeIds || fc.employeeIds.has(p.employee_id))).length,
    }));
  }, [ctx, fc]);

  // Excel export
  const excelRows = useMemo(() => {
    return allKpis.map((k) => ({
      Indicador: k.label,
      Valor: k.value,
      Base: k.base,
      Porcentaje: k.percent,
      "Periodo anterior": k.prev,
      "Variación (pp)": k.delta,
      Meta: k.meta,
      Semáforo: k.light,
    }));
  }, [allKpis]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-12 text-center">
        <p className="text-sm text-destructive">{error}</p>
      </div>
    );
  }

  const supervisors = data
    ? Array.from(new Set(data.logbookEntries.filter((l) => l.created_by).map((l) => l.created_by as string))).map((id) => ({
        id,
        name: empName(data, id),
      }))
    : [];

  const factNext = predictions.find((p) => p.metric === "Facturación");
  const rotNext = predictions.find((p) => p.metric === "Rotación");

  return (
    <div className="space-y-4" ref={printRef}>
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <Gauge className="h-6 w-6 text-primary" />
            Análisis Gerencial
          </h1>
          <p className="text-sm text-muted-foreground">
            MAXPLUS SAS · Tablero ejecutivo y matricial con datos reales de los módulos.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <TargetsDialog canEdit={canEdit} onSaved={setTargets} />
          <ExportButtons
            targetRef={printRef}
            filename="analisis-gerencial"
            excelSheets={[{ name: "Indicadores", columns: indicadorCols, rows: excelRows }]}
          />
        </div>
      </div>

      <FilterBar
        filters={filters}
        onChange={setFilters}
        clients={data?.clients ?? []}
        jobPositions={data?.jobPositions ?? []}
        supervisors={supervisors}
      />

      {/* Resumen gerencial + índice de salud */}
      {visiblePerspectives.includes("resumen") && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
          <Card className="lg:col-span-1">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-primary" />
                Índice de salud
              </CardTitle>
              <CardDescription>Resumen de semáforos (0–100)</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center justify-center py-4">
              <div className="relative flex h-28 w-28 items-center justify-center">
                <svg className="h-28 w-28 -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="hsl(var(--muted))" strokeWidth="10" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke={healthIndex >= 70 ? "#16a34a" : healthIndex >= 40 ? "#f59e0b" : "#dc2626"}
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeDasharray={`${(healthIndex / 100) * 264} 264`}
                  />
                </svg>
                <span className="absolute font-display text-2xl font-bold text-foreground">{healthIndex}</span>
              </div>
              <Badge variant={healthIndex >= 70 ? "success" : healthIndex >= 40 ? "warning" : "destructive"} className="mt-2">
                {healthIndex >= 70 ? "Saludable" : healthIndex >= 40 ? "Atención" : "Crítico"}
              </Badge>
            </CardContent>
          </Card>
          <div className="grid grid-cols-2 gap-3 lg:col-span-3 lg:grid-cols-4">
            {resumen.map((k) => (
              <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} compact />
            ))}
          </div>
        </div>
      )}

      {/* Alertas y predicción */}
      {visiblePerspectives.includes("alertas") && (
        <AlertsPanel alerts={alerts} predictions={predictions} />
      )}

      {/* Tendencias clave */}
      {visiblePerspectives.includes("resumen") && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <TrendChart
            title="Facturación mensual"
            description="Tendencia de 12 meses con proyección del próximo periodo"
            series={[{ key: "fact", name: "Facturación", points: factTrend, color: "#135D53" }]}
            format="currency"
            prediction={factNext ? { month: months[months.length - 1], value: factNext.next } : null}
          />
          <TrendChart
            title="Rotación mensual"
            description="Retirados / vigentes (%) con proyección"
            series={[{ key: "rot", name: "Rotación %", points: rotTrend, color: "#dc2626" }]}
            format="percent"
            target={targets.find((t) => t.key === "rotacion_pct")?.target}
            prediction={rotNext ? { month: months[months.length - 1], value: rotNext.next } : null}
          />
        </div>
      )}

      {/* Tabs por perspectiva */}
      <Tabs defaultValue={visiblePerspectives[0] ?? "resumen"}>
        <TabsList className="flex-wrap">
          {visiblePerspectives.includes("negocios") && <TabsTrigger value="negocios">1. Negocios</TabsTrigger>}
          {visiblePerspectives.includes("personal") && <TabsTrigger value="personal">2. Personal</TabsTrigger>}
          {visiblePerspectives.includes("sgsst") && <TabsTrigger value="sgsst">3. SGSST</TabsTrigger>}
          {visiblePerspectives.includes("operacion") && <TabsTrigger value="operacion">4. Operación</TabsTrigger>}
          {visiblePerspectives.includes("nomina") && <TabsTrigger value="nomina">5. Nómina</TabsTrigger>}
          {visiblePerspectives.includes("financiero") && <TabsTrigger value="financiero">6. Financiero</TabsTrigger>}
        </TabsList>

        {visiblePerspectives.includes("negocios") && (
          <TabsContent value="negocios" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {negocios.map((k) => <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} />)}
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <RankingChart title="Top clientes por facturación" data={topClientesFact} format="currency" />
              <CompositionChart title="Concentración por cliente" data={topClientesFact} format="currency" />
            </div>
            <HeatMatrix title="Operarios por Cliente × Mes" data={mClienteMesOp} format="count" />
            <HeatMatrix title="Facturación por Cliente × Mes" data={mClienteMesFact} format="currency" />
          </TabsContent>
        )}

        {visiblePerspectives.includes("personal") && (
          <TabsContent value="personal" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {personal.map((k) => <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} />)}
            </div>
            <RankingChart title="Top 10 empleados con más memorandos" data={topMemosEmp} format="count" color="#9333ea" />
            <HeatMatrix title="Puestos por Tipo de servicio × Mes" data={mTipoMes} format="count" />
          </TabsContent>
        )}

        {visiblePerspectives.includes("sgsst") && (
          <TabsContent value="sgsst" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sgsst.map((k) => <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} />)}
            </div>
          </TabsContent>
        )}

        {visiblePerspectives.includes("operacion") && (
          <TabsContent value="operacion" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {operacion.map((k) => <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} />)}
            </div>
            <HeatMatrix title="Novedades de bitácora por Supervisor × Mes" data={mSupMes} format="count" />
          </TabsContent>
        )}

        {visiblePerspectives.includes("nomina") && (
          <TabsContent value="nomina" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {nomina.map((k) => <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} />)}
            </div>
            <CompositionChart title="Composición de novedades por tipo" data={compositionNovedades} format="count" />
            <HeatMatrix title="Novedades por Tipo × Mes" data={mNovTipoMes} format="count" />
            {ctx && (
              <TopByType
                events={ctx.data.payrollEvents}
                employees={ctx.data.employees}
                clients={ctx.data.clients}
                assignments={ctx.data.assignments}
                employeeFilter={fc.employeeIds}
              />
            )}
          </TabsContent>
        )}

        {visiblePerspectives.includes("financiero") && (
          <TabsContent value="financiero" className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {financiero.map((k) => <KpiCard key={k.key} kpi={k} onClick={() => setDetailKpi(k.key)} />)}
            </div>
            <TrendChart
              title="Facturación vs Recaudo"
              description="Comparativo mensual"
              series={[
                { key: "fact", name: "Facturación", points: factTrend, color: "#135D53" },
              ]}
              format="currency"
            />
          </TabsContent>
        )}
      </Tabs>

      {/* Modal de detalle al hacer clic en una cifra */}
      {detailKpi && (
        <DetailKpiDialog kpiKey={detailKpi} onClose={() => setDetailKpi(null)} ctx={ctx} navigate={navigate} />
      )}
    </div>
  );
};

// Helper: nombre de empleado
function empName(data: { employees: Array<{ id: string; first_name: string; last_name: string }> }, id: string): string {
  const e = data.employees.find((x) => x.id === id);
  return e ? `${e.first_name} ${e.last_name}`.trim() : id.slice(0, 8);
}

function emptyMatrix(rowHeader: string) {
  return { rowHeader, colHeader: "Mes", columns: [] as string[], columnLabels: [] as string[], rows: [] as Array<{ label: string; id: string; cells: Record<string, number | null> }> };
}

const indicadorCols = [
  { header: "Indicador", key: "Indicador" },
  { header: "Valor", key: "Valor" },
  { header: "Base", key: "Base" },
  { header: "Porcentaje", key: "Porcentaje" },
  { header: "Periodo anterior", key: "Periodo anterior" },
  { header: "Variación (pp)", key: "Variación (pp)" },
  { header: "Meta", key: "Meta" },
  { header: "Semáforo", key: "Semáforo" },
];

// Diálogo de detalle simplificado (muestra los registros subyacentes relevantes)
function DetailKpiDialog({ kpiKey, onClose, ctx, navigate }: { kpiKey: string; onClose: () => void; ctx: CalcCtx | null; navigate: (to: string) => void }) {
  void navigate;
  if (!ctx) return null;
  const { data, fc } = ctx;
  // Mapeo simple de key -> registros relevantes
  let rows: Array<Record<string, string | number>> = [];
  let title = "Detalle";

  if (kpiKey === "conv_cotizaciones" || kpiKey === "res_facturacion") {
    title = "Cotizaciones / Facturación del periodo";
    rows = data.invoices
      .filter((inv) => (!fc.clientIds || fc.clientIds.has(inv.client_id)))
      .map((inv) => ({
        Factura: inv.invoice_number,
        Cliente: data.clients.find((c) => c.id === inv.client_id)?.name ?? "—",
        Total: inv.total_amount ?? 0,
        Fecha: inv.issue_date?.slice(0, 10) ?? "—",
        Estado: inv.status,
      }));
  } else if (kpiKey === "rotacion_pct" || kpiKey === "res_rotacion") {
    title = "Empleados retirados del periodo";
    rows = data.employees
      .filter((e) => e.status !== "activo" && (!fc.employeeIds || fc.employeeIds.has(e.id)))
      .map((e) => ({
        Empleado: `${e.first_name} ${e.last_name}`,
        Retiro: e.termination_date?.slice(0, 10) ?? "—",
        Motivo: e.termination_reason ?? "—",
      }));
  } else if (kpiKey === "memos_pct") {
    title = "Memorandos del periodo";
    rows = data.memos
      .filter((m) => (!fc.employeeIds || fc.employeeIds.has(m.employee_id)))
      .map((m) => ({
        Empleado: empName(data, m.employee_id),
        Fecha: m.issued_at?.slice(0, 10) ?? "—",
        Estado: m.status,
      }));
  } else if (kpiKey === "novedades_pct") {
    title = "Novedades de nómina del periodo";
    rows = data.payrollEvents
      .filter((p) => (!fc.employeeIds || fc.employeeIds.has(p.employee_id)))
      .map((p) => ({
        Empleado: empName(data, p.employee_id),
        Tipo: PAYROLL_EVENT_LABELS[p.event_type] ?? p.event_type,
        Inicio: p.start_date?.slice(0, 10) ?? "—",
        Estado: p.status,
      }));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-lg bg-card shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-border p-4">
          <h3 className="font-display text-lg font-semibold">{title}</h3>
          <Button variant="ghost" size="sm" onClick={onClose}>Cerrar</Button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-4">
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin datos suficientes para este indicador.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card">
                <tr className="border-b border-border text-left">
                  {Object.keys(rows[0]).map((h) => <th key={h} className="py-2 pr-4 font-medium text-muted-foreground">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 100).map((r, i) => (
                  <tr key={i} className="border-b border-border/50">
                    {Object.values(r).map((v, j) => (
                      <td key={j} className="py-1.5 pr-4">
                        {typeof v === "number" && kpiKey.includes("factur") ? formatCurrency(v) : typeof v === "number" ? formatNumber(v) : v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

export default GerencialAnalisis;
