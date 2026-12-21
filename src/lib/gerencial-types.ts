// Análisis Gerencial — tipos, configuración de indicadores y utilidades de semáforo/predicción

export type PerspectiveId =
  | "resumen"
  | "negocios"
  | "personal"
  | "sgsst"
  | "operacion"
  | "nomina"
  | "financiero"
  | "alertas";

export type TrafficLight = "green" | "yellow" | "red" | "neutral";

export type TrendDir = "up" | "down" | "flat";

// Filtros globales del tablero
export interface AnalyticsFilters {
  period: "month" | "week" | "quarter" | "year";
  refDate: string; // YYYY-MM-DD (ancla el periodo, por defecto hoy)
  clientId: string | "all";
  serviceType: string | "all";
  supervisorId: string | "all";
  jobPositionId: string | "all";
}

// Definición de meta/umbral editable por indicador
export interface IndicatorTarget {
  key: string;
  label: string;
  perspective: PerspectiveId;
  unit: "percent" | "count" | "currency";
  // Para indicadores "mayor es mejor": green si >= target, yellow si >= target*0.9, red si <.
  // Para "menor es mejor": green si <= target, yellow si <= target*1.1, red si >.
  higherIsBetter: boolean;
  target: number;
}

// Métrica calculada para una tarjeta
export interface KpiValue {
  key: string;
  label: string;
  value: number; // numerador (cantidad)
  base: number; // denominador
  percent: number | null; // value/base*100 o null si base 0
  prev: number | null; // valor del % en periodo anterior
  delta: number | null; // diferencia de pp vs periodo anterior
  trend: TrendDir;
  light: TrafficLight;
  meta?: number;
  higherIsBetter: boolean;
  unit: "percent" | "count" | "currency";
}

// Tendencia de 12 meses de un indicador
export interface MonthPoint {
  month: string; // YYYY-MM
  value: number | null;
  base?: number;
  percent?: number | null;
}

// Fila de una matriz cruzada
export interface MatrixRow {
  label: string;
  id: string;
  cells: Record<string, number | null>; // key = columna (mes/cliente/tipo/supervisor)
}

export interface MatrixData {
  rowHeader: string; // "Cliente" | "Tipo de servicio" | "Supervisor"
  colHeader: string; // "Mes" | ...
  columns: string[]; // ids de columnas
  columnLabels: string[];
  rows: MatrixRow[];
}

// Alerta de predicción
export interface GerencialAlert {
  id: string;
  severity: "alta" | "media" | "baja";
  category: string;
  title: string;
  detail: string;
  owner: string;
  link?: string;
}

export interface Prediction {
  metric: string;
  current: number | null;
  next: number | null;
  phrase: string;
  trend: TrendDir;
}

// Metas por defecto (editables y persistibles en localStorage)
export const DEFAULT_TARGETS: IndicatorTarget[] = [
  // Negocios
  { key: "conv_cotizaciones", label: "Conversión de cotizaciones", perspective: "negocios", unit: "percent", higherIsBetter: true, target: 40 },
  { key: "clientes_vigentes_pct", label: "Clientes vigentes / total", perspective: "negocios", unit: "percent", higherIsBetter: true, target: 80 },
  { key: "contratos_nuevos", label: "Contratos nuevos firmados", perspective: "negocios", unit: "count", higherIsBetter: true, target: 2 },
  { key: "fidelizacion_rating", label: "Calificación promedio fidelización", perspective: "negocios", unit: "count", higherIsBetter: true, target: 4 },
  { key: "concentracion_top3", label: "Concentración top 3 clientes", perspective: "negocios", unit: "percent", higherIsBetter: false, target: 50 },
  // Personal
  { key: "efectividad_seleccion", label: "Efectividad de selección", perspective: "personal", unit: "percent", higherIsBetter: true, target: 60 },
  { key: "ingresos_pct", label: "Ingresos / vigentes", perspective: "personal", unit: "percent", higherIsBetter: true, target: 8 },
  { key: "rotacion_pct", label: "Rotación", perspective: "personal", unit: "percent", higherIsBetter: false, target: 5 },
  { key: "contratos_vigentes_emp_pct", label: "Empleados con contrato vigente", perspective: "personal", unit: "percent", higherIsBetter: true, target: 100 },
  { key: "memos_pct", label: "Memorandos / vigentes", perspective: "personal", unit: "percent", higherIsBetter: false, target: 10 },
  { key: "banco_cv_pct", label: "Hojas de vida nuevas / total", perspective: "personal", unit: "percent", higherIsBetter: true, target: 20 },
  { key: "dotacion_pct", label: "Dotación entregada / estimada", perspective: "personal", unit: "percent", higherIsBetter: true, target: 95 },
  // SGSST
  { key: "encuestas_pct", label: "Encuestas realizadas / programadas", perspective: "sgsst", unit: "percent", higherIsBetter: true, target: 80 },
  { key: "induccion_pct", label: "Inducciones realizadas / requeridas", perspective: "sgsst", unit: "percent", higherIsBetter: true, target: 100 },
  // Operación
  { key: "cobertura_pct", label: "Cobertura de puestos", perspective: "operacion", unit: "percent", higherIsBetter: true, target: 98 },
  { key: "ausencias_tiempo_pct", label: "Ausencias reportadas a tiempo", perspective: "operacion", unit: "percent", higherIsBetter: true, target: 90 },
  { key: "marcaciones_pct", label: "Marcaciones puntuales", perspective: "operacion", unit: "percent", higherIsBetter: true, target: 95 },
  { key: "solicitudes_cerradas_pct", label: "Solicitudes de personal cerradas", perspective: "operacion", unit: "percent", higherIsBetter: true, target: 70 },
  { key: "visitas_pct", label: "Visitas de supervisión realizadas", perspective: "operacion", unit: "percent", higherIsBetter: true, target: 80 },
  // Nómina
  { key: "novedades_pct", label: "Empleados con novedades / vigentes", perspective: "nomina", unit: "percent", higherIsBetter: false, target: 20 },
  { key: "hex_rec_pct", label: "Horas extra y recargos / nómina", perspective: "nomina", unit: "percent", higherIsBetter: false, target: 10 },
  { key: "costo_nomina_fact_pct", label: "Costo nómina / facturación", perspective: "nomina", unit: "percent", higherIsBetter: false, target: 75 },
  { key: "nomina_electronica_pct", label: "Nómina electrónica aceptada DIAN", perspective: "nomina", unit: "percent", higherIsBetter: true, target: 95 },
  { key: "pagos_banco_pct", label: "Pagos al banco / liquidados", perspective: "nomina", unit: "percent", higherIsBetter: true, target: 100 },
  // Financiero
  { key: "facturado_vs_prefacturado", label: "Facturado / prefacturado", perspective: "financiero", unit: "percent", higherIsBetter: true, target: 95 },
  { key: "margen_bruto_pct", label: "Margen bruto", perspective: "financiero", unit: "percent", higherIsBetter: true, target: 20 },
  { key: "recaudo_meta_pct", label: "Recaudo / meta", perspective: "financiero", unit: "percent", higherIsBetter: true, target: 90 },
];

export const TARGETS_STORAGE_KEY = "ag_targets_v1";

export function loadTargets(): IndicatorTarget[] {
  try {
    const raw = localStorage.getItem(TARGETS_STORAGE_KEY);
    if (!raw) return DEFAULT_TARGETS;
    const parsed = JSON.parse(raw) as Record<string, Partial<IndicatorTarget>>;
    return DEFAULT_TARGETS.map((t) => (parsed[t.key] ? { ...t, ...parsed[t.key] } : t));
  } catch {
    return DEFAULT_TARGETS;
  }
}

export function saveTargets(targets: IndicatorTarget[]): void {
  const map: Record<string, Partial<IndicatorTarget>> = {};
  for (const t of targets) map[t.key] = { target: t.target };
  try {
    localStorage.setItem(TARGETS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* noop */
  }
}

// Semáforo según meta
export function trafficFor(
  percent: number | null,
  target: number | undefined,
  higherIsBetter: boolean
): TrafficLight {
  if (percent == null || target == null || Number.isNaN(percent)) return "neutral";
  if (higherIsBetter) {
    if (percent >= target) return "green";
    if (percent >= target * 0.9) return "yellow";
    return "red";
  }
  // menor es mejor
  if (percent <= target) return "green";
  if (percent <= target * 1.1) return "yellow";
  return "red";
}

export function pct(numerator: number, denominator: number): number | null {
  if (!denominator || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function trendFromDelta(delta: number | null): TrendDir {
  if (delta == null || Math.abs(delta) < 0.05) return "flat";
  return delta > 0 ? "up" : "down";
}

// Regresión lineal simple sobre serie (ignora nulls) -> proyección del siguiente punto
export function linearProjection(series: (number | null)[]): number | null {
  const pts: Array<[number, number]> = [];
  series.forEach((v, i) => {
    if (v != null && !Number.isNaN(v)) pts.push([i, v]);
  });
  if (pts.length < 2) return null;
  const n = pts.length;
  const sumX = pts.reduce((s, p) => s + p[0], 0);
  const sumY = pts.reduce((s, p) => s + p[1], 0);
  const sumXY = pts.reduce((s, p) => s + p[0] * p[1], 0);
  const sumXX = pts.reduce((s, p) => s + p[0] * p[0], 0);
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return null;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const nextX = n; // índice siguiente
  return Math.max(0, slope * nextX + intercept);
}

// Promedio móvil de los últimos k puntos (excluye nulls)
export function movingAverage(series: (number | null)[], k = 3): number | null {
  const tail = series.slice(-k).filter((v): v is number => v != null && !Number.isNaN(v));
  if (tail.length === 0) return null;
  return tail.reduce((s, v) => s + v, 0) / tail.length;
}

export const TRAFFIC_COLORS: Record<TrafficLight, string> = {
  green: "#16a34a",
  yellow: "#f59e0b",
  red: "#dc2626",
  neutral: "#94a3b8",
};

export const TRAFFIC_BG: Record<TrafficLight, string> = {
  green: "bg-success/15 text-success border-success/30",
  yellow: "bg-warning/15 text-warning border-warning/30",
  red: "bg-destructive/15 text-destructive border-destructive/30",
  neutral: "bg-muted text-muted-foreground border-border",
};

// Mapeo de etiquetas legibles para tipos de servicio (enum employee_specialty)
export const SERVICE_TYPE_LABELS: Record<string, string> = {
  aseo: "Aseo",
  mantenimiento: "Mantenimiento",
  limpieza: "Limpieza",
  jardineria: "Jardinería",
  plomeria: "Plomería",
  locativo_varios: "Locativo varios",
  otro: "Otro",
};

// Mapeo de etiquetas para tipos de novedad de nómina (enum payroll_event_type)
export const PAYROLL_EVENT_LABELS: Record<string, string> = {
  ausencia_injustificada: "Ausencia injustificada",
  incapacidad: "Incapacidad",
  permiso_remunerado: "Permiso remunerado",
  permiso_no_remunerado: "Permiso no remunerado",
  vacaciones: "Vacaciones",
  tardanza: "Tardanza",
  horas_extra: "Horas extra",
};
