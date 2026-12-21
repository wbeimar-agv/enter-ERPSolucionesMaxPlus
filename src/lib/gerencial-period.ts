// Utilidades de periodo para Análisis Gerencial (sin date-fns, JS puro)

export interface PeriodRange {
  start: string; // YYYY-MM-DD
  end: string; // YYYY-MM-DD
  label: string;
}

export interface PeriodOption {
  value: "month" | "week" | "quarter" | "year";
  label: string;
}

export const PERIOD_OPTIONS: PeriodOption[] = [
  { value: "month", label: "Mes" },
  { value: "week", label: "Semana" },
  { value: "quarter", label: "Trimestre" },
  { value: "year", label: "Año" },
];

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Devuelve el rango del periodo que contiene a refDate según el tipo
export function rangeFor(period: "month" | "week" | "quarter" | "year", refDate: string): PeriodRange {
  const d = new Date(refDate + "T00:00:00");
  const y = d.getFullYear();
  const m = d.getMonth();
  let start: Date;
  let end: Date;
  let label: string;
  switch (period) {
    case "week": {
      // Semana ISO: lunes a domingo
      const day = d.getDay() || 7; // 0(dom)->7
      start = new Date(d);
      start.setDate(d.getDate() - (day - 1));
      end = new Date(start);
      end.setDate(start.getDate() + 6);
      label = `Sem. ${toISO(start)}`;
      break;
    }
    case "quarter": {
      const q = Math.floor(m / 3);
      start = new Date(y, q * 3, 1);
      end = new Date(y, q * 3 + 3, 0);
      label = `T${q + 1} ${y}`;
      break;
    }
    case "year": {
      start = new Date(y, 0, 1);
      end = new Date(y, 11, 31);
      label = `${y}`;
      break;
    }
    case "month":
    default: {
      start = new Date(y, m, 1);
      end = new Date(y, m + 1, 0);
      label = `${pad(m + 1)}/${y}`;
      break;
    }
  }
  return { start: toISO(start), end: toISO(end), label };
}

// Periodo inmediatamente anterior del mismo tipo y longitud
export function previousRange(period: "month" | "week" | "quarter" | "year", refDate: string): PeriodRange {
  const d = new Date(refDate + "T00:00:00");
  const prev = new Date(d);
  switch (period) {
    case "week":
      prev.setDate(d.getDate() - 7);
      break;
    case "quarter":
      prev.setMonth(d.getMonth() - 3);
      break;
    case "year":
      prev.setFullYear(d.getFullYear() - 1);
      break;
    case "month":
    default:
      prev.setMonth(d.getMonth() - 1);
      break;
  }
  return rangeFor(period, toISO(prev));
}

// Últimos 12 meses (YYYY-MM) hasta el mes del refDate, de más antiguo a más reciente
export function last12Months(refDate: string): string[] {
  const d = new Date(refDate + "T00:00:00");
  const out: string[] = [];
  for (let i = 11; i >= 0; i--) {
    const dd = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${dd.getFullYear()}-${pad(dd.getMonth() + 1)}`);
  }
  return out;
}

export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const names = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  return `${names[(m - 1) % 12]} ${String(y).slice(2)}`;
}

export function formatCurrency(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value == null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("es-CO", {
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(value);
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value == null || Number.isNaN(value)) return "—";
  return `${formatNumber(value, decimals)}%`;
}
