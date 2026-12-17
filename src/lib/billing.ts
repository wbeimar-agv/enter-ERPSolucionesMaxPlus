import { amountToWordsCOP } from "@/lib/number-to-words";

/** Formatea un número como moneda COP sin decimales. */
export function formatCOP(value: number): string {
  return `$ ${Math.round(value).toLocaleString("es-CO")}`;
}

export interface InvoiceLineInput {
  concept_id: string | null;
  concept_name: string;
  quantity: number;
  unit_price: number;
  discount: number;
  iva_rate: number;
  inc_rate: number;
  retefuente_rate: number;
  reteiva_rate: number;
  reteica_rate: number;
  cost_value: number;
  iva_mode?: "general" | "aiu";
  aiu_pct?: number;
  standard_item_code?: string | null;
  unit_code?: string | null;
}

export interface AllowanceChargeInput {
  ac_type: "descuento" | "cargo";
  amount: number;
}

export interface InvoiceTotals {
  subtotal: number;
  total_descuentos: number;
  total_cargos: number;
  base_gravable: number;
  total_iva: number;
  total_inc: number;
  total_retefuente: number;
  total_reteiva: number;
  total_reteica: number;
  total_pagar: number;
  cost_total: number;
  margin_total: number;
  lineExtensions: number[];
  lineTaxes: number[];
  lineMargins: number[];
  lineIvaBases: number[];
}

/**
 * Calcula los totales de una factura según las reglas colombianas:
 * - Línea: extension = qty * unit_price - discount (neto antes de IVA).
 * - IVA general: extension * iva_rate (sobre el valor total de la línea).
 * - IVA por AIU (Administración, Imprevistos y Utilidad): el IVA se causa
 *   únicamente sobre el valor del AIU (margen), no sobre los costos
 *   reembolsables. Si aiu_pct > 0, base AIU = ext × aiu_pct; si no,
 *   base AIU = margen de la línea (ext − costo). (DIAN Concepto 0286/02,
 *   Decreto 1372/92, ET art. 437).
 * - Base gravable = subtotal - descuentos globales + cargos globales.
 * - Retenciones sobre el subtotal (base) por tarifa.
 * - Total a pagar = base_gravable + IVA + INC - retenciones + cargos - anticipos.
 */
export function computeInvoiceTotals(
  lines: InvoiceLineInput[],
  globalAC: AllowanceChargeInput[] = [],
  advanceAmount = 0
): InvoiceTotals {
  let subtotal = 0;
  let total_iva = 0;
  let total_inc = 0;
  let total_retefuente = 0;
  let total_reteiva = 0;
  let total_reteica = 0;
  let cost_total = 0;
  const lineExtensions: number[] = [];
  const lineTaxes: number[] = [];
  const lineMargins: number[] = [];
  const lineIvaBases: number[] = [];

  for (const line of lines) {
    const ext = Math.max(0, line.quantity * line.unit_price - line.discount);
    const lineCost = line.cost_value * line.quantity;
    const margin = Math.max(0, ext - lineCost);
    const iva_mode = line.iva_mode ?? "general";
    const aiu_pct = line.aiu_pct ?? 0;
    // Base sobre la que se causa el IVA.
    const iva_base =
      iva_mode === "aiu"
        ? aiu_pct > 0
          ? ext * (aiu_pct / 100)
          : margin
        : ext;
    const iva = iva_base * (line.iva_rate / 100);
    const inc = ext * (line.inc_rate / 100);
    subtotal += ext;
    total_iva += iva;
    total_inc += inc;
    total_retefuente += ext * (line.retefuente_rate / 100);
    total_reteiva += ext * (line.reteiva_rate / 100);
    total_reteica += ext * (line.reteica_rate / 100);
    cost_total += lineCost;
    lineExtensions.push(ext);
    lineTaxes.push(iva);
    lineMargins.push(margin);
    lineIvaBases.push(iva_base);
  }

  const total_descuentos = globalAC
    .filter((a) => a.ac_type === "descuento")
    .reduce((s, a) => s + a.amount, 0);
  const total_cargos = globalAC
    .filter((a) => a.ac_type === "cargo")
    .reduce((s, a) => s + a.amount, 0);

  const base_gravable = Math.max(0, subtotal - total_descuentos + total_cargos);

  // Total a pagar: base gravable + IVA + INC - retenciones + cargos ya incluidos en base - anticipos
  const total_pagar = Math.max(
    0,
    base_gravable + total_iva + total_inc - total_retefuente - total_reteiva - total_reteica - advanceAmount
  );

  return {
    subtotal,
    total_descuentos,
    total_cargos,
    base_gravable,
    total_iva,
    total_inc,
    total_retefuente,
    total_reteiva,
    total_reteica,
    total_pagar,
    cost_total,
    margin_total: subtotal - cost_total,
    lineExtensions,
    lineTaxes,
    lineMargins,
    lineIvaBases,
  };
}

/** Valida que cada línea cumpla venta unitaria neta ≥ costo unitario. */
export interface CostViolation {
  lineIndex: number;
  concept_name: string;
  cost: number;
  sale: number;
  difference: number;
  marginPct: number;
}

export function validateLineCost(lines: InvoiceLineInput[]): CostViolation[] {
  const violations: CostViolation[] = [];
  lines.forEach((line, i) => {
    if (line.cost_value <= 0) return;
    const netUnit = line.quantity > 0 ? (line.quantity * line.unit_price - line.discount) / line.quantity : line.unit_price;
    if (netUnit < line.cost_value) {
      violations.push({
        lineIndex: i,
        concept_name: line.concept_name,
        cost: line.cost_value,
        sale: netUnit,
        difference: netUnit - line.cost_value,
        marginPct: line.cost_value > 0 ? ((netUnit - line.cost_value) / line.cost_value) * 100 : 0,
      });
    }
  });
  return violations;
}

/**
 * CUFE (simulado) = SHA-384 de la concatenación del Anexo Técnico v1.9:
 * NumFac + FecFac + HorFac + ValFac + "01" + ValIVA + "04" + ValINC + "03" + ValICA +
 * ValTot + NitEmisor + NumAdquirente + ClaveTécnica + TipoAmbiente.
 * En modo simulado la clave técnica puede estar vacía; el valor se calcula igual.
 */
export async function computeCUFE(params: {
  numFac: string;
  fecFac: string;
  horFac: string;
  valFac: string;
  valIva: string;
  valInc: string;
  valIca: string;
  valTot: string;
  nitEmisor: string;
  numAdquirente: string;
  claveTecnica: string;
  tipoAmbiente: string;
}): Promise<string> {
  const concat =
    params.numFac +
    params.fecFac +
    params.horFac +
    params.valFac +
    "01" +
    params.valIva +
    "04" +
    params.valInc +
    "03" +
    params.valIca +
    params.valTot +
    params.nitEmisor +
    params.numAdquirente +
    params.claveTecnica +
    params.tipoAmbiente;
  const data = new TextEncoder().encode(concat);
  const hash = await crypto.subtle.digest("SHA-384", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** SoftwareSecurityCode = SHA-384(SoftwareID + PIN + número del documento). */
export async function computeSoftwareSecurityCode(
  softwareId: string,
  pin: string,
  docNumber: string
): Promise<string> {
  const data = new TextEncoder().encode(softwareId + pin + docNumber);
  const hash = await crypto.subtle.digest("SHA-384", data);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Valor con 2 decimales y punto decimal (formato CUFE). */
export function cufeAmount(value: number): string {
  return value.toFixed(2);
}

/** Convierte un total a palabras (COP). */
export function amountToWords(value: number): string {
  return amountToWordsCOP(Math.round(value));
}

export interface ApplyTarget {
  invoice_id: string;
  number: string;
  issue_date: string;
  capital_balance: number;
  interest_balance: number;
}

export interface ApplicationResult {
  invoice_id: string;
  applied_to_interest: number;
  applied_to_capital: number;
}

/**
 * Aplica un pago FIFO a la factura más antigua primero; dentro de cada factura,
 * primero a intereses y luego a capital (Art. 1653 C.C.). Devuelve la distribución
 * y el excedente (saldo a favor).
 */
export function applyPaymentFifo(
  targets: ApplyTarget[],
  amount: number
): { applications: ApplicationResult[]; leftover: number } {
  const sorted = [...targets].sort((a, b) => a.issue_date.localeCompare(b.issue_date));
  let remaining = amount;
  const applications: ApplicationResult[] = [];
  for (const t of sorted) {
    if (remaining <= 0) break;
    let toInterest = 0;
    let toCapital = 0;
    if (t.interest_balance > 0) {
      toInterest = Math.min(remaining, t.interest_balance);
      remaining -= toInterest;
    }
    if (remaining > 0 && t.capital_balance > 0) {
      toCapital = Math.min(remaining, t.capital_balance);
      remaining -= toCapital;
    }
    if (toInterest > 0 || toCapital > 0) {
      applications.push({
        invoice_id: t.invoice_id,
        applied_to_interest: toInterest,
        applied_to_capital: toCapital,
      });
    }
  }
  return { applications, leftover: Math.max(0, remaining) };
}

/** Días de mora desde el vencimiento hasta hoy (0 si no ha vencido). */
export function daysOverdue(dueDate: string | null, graceDays = 0): number {
  if (!dueDate) return 0;
  const today = new Date();
  const [y, m, d] = dueDate.split("-").map(Number);
  const due = new Date(y, m - 1, d + graceDays);
  const diff = Math.floor((today.getTime() - due.getTime()) / 86_400_000);
  return diff > 0 ? diff : 0;
}

/** Banda de edad según los rangos por defecto. */
export function agingBucket(days: number): string {
  if (days <= 0) return "Corriente";
  if (days <= 30) return "1-30";
  if (days <= 60) return "31-60";
  if (days <= 90) return "61-90";
  if (days <= 180) return "91-180";
  if (days <= 360) return "181-360";
  return "+360";
}

/** Interés de mora diario sobre capital vencido (sin IVA), respetando tope de usura. */
export function dailyInterest(
  capital: number,
  annualRate: number,
  usuryRate: number,
  days: number
): number {
  const effective = Math.min(annualRate, usuryRate);
  return capital * (effective / 100) * (days / 360);
}

// ============================================================
// Costeo (Fase 2)
// ============================================================
export interface CostingConceptInput {
  id: string;
  name: string;
  concept_type: string;
  calc_method: string;
  calc_value: number;
  base_for_prestaciones: boolean;
  base_for_ss: boolean;
}

/** Calcula el monto mensual de un concepto de costeo sobre un cargo. */
export function computeConceptAmount(
  concept: CostingConceptInput,
  baseSalary: number,
  integralSalary: boolean
): number {
  // Para salario integral, la base de SS y parafiscales es el 70%
  const ssBase = integralSalary ? baseSalary * 0.7 : baseSalary;
  const base = concept.base_for_ss ? ssBase : baseSalary;
  switch (concept.calc_method) {
    case "fijo":
      return concept.calc_value;
    case "anual_prorrateado":
      return concept.calc_value / 12;
    case "porcentaje_salario":
      return base * (concept.calc_value / 100);
    case "porcentaje_base":
      return base * (concept.calc_value / 100);
    default:
      return base * (concept.calc_value / 100);
  }
}

/** Calcula la hoja de costeo completa de un cargo. */
export function computeCostingSheet(
  concepts: CostingConceptInput[],
  baseSalary: number,
  integralSalary: boolean,
  jornadaSemanal: number
): { lines: { id: string; name: string; concept_type: string; amount: number }[]; costoMensual: number; costoDiario: number; costoHora: number } {
  const lines = concepts.map((c) => ({
    id: c.id,
    name: c.name,
    concept_type: c.concept_type,
    amount: computeConceptAmount(c, baseSalary, integralSalary),
  }));
  const costoMensual = lines.reduce((s, l) => s + l.amount, 0);
  const diasMes = 30;
  const horasMes = (jornadaSemanal || 48) * 4.33;
  return {
    lines,
    costoMensual,
    costoDiario: costoMensual / diasMes,
    costoHora: costoMensual === 0 ? 0 : costoMensual / horasMes,
  };
}

// ============================================================
// Costeo con recargos colombianos (Fase 3)
// ============================================================

/** Tasas de recargo según el Código Sustantivo del Trabajo (CST) art. 168 y 179. */
export const COLOMBIAN_SURCHARGE_RATES = {
  recargo_nocturno: 35,          // art. 168 literal c
  hora_extra_diurna: 25,         // art. 168 literal a
  hora_extra_nocturna: 75,       // art. 168 literal b
  dominical_festivo: 75,         // art. 179
  extra_dominical_diurna: 100,   // art. 179
  extra_dominical_nocturna: 150, // art. 179
} as const;

/** Parámetros de horario para el costeo por cargo. */
export interface CostingScheduleParams {
  baseSalary: number;
  jornadaSemanal: number;
  integralSalary: boolean;
  incluye_recargo_nocturno: boolean;
  horas_nocturnas_mes: number;
  incluye_dominical: boolean;
  dias_dominicales_mes: number;
  incluye_festivo: boolean;
  dias_festivos_mes: number;
  incluye_horas_extra: boolean;
  horas_extra_diurna_mes: number;
  horas_extra_nocturna_mes: number;
  incluye_dotacion: boolean;
  dotacion_valor_anual: number;
  aiu_pct: number;
}

/** Línea de recargo en el desglose de costeo. */
export interface SurchargeLine {
  label: string;
  concept_type: string;
  hours: number;
  rate_pct: number;
  amount: number;
}

/** Resultado del costeo con recargos colombianos. */
export interface CostingWithSurchargesResult {
  baseLines: { id: string; name: string; concept_type: string; amount: number }[];
  costoBaseMensual: number;
  costoHora: number;
  recargoLines: SurchargeLine[];
  costoRecargosMensual: number;
  dotacionMensual: number;
  costoTotalConRecargos: number;
  costoDiario: number;
  aiuPct: number;
  aiuMensual: number;
  precioSugeridoMensual: number; // costo total + AIU
}

/** Calcula el costeo completo de un cargo con recargos nocturnos, dominicales,
 *  festivos, horas extras y dotación, según la normativa colombiana (CST).
 *  El precio sugerido = costo total con recargos + AIU (administración). */
export function computeCostingWithSurcharges(
  concepts: CostingConceptInput[],
  baseSalary: number,
  integralSalary: boolean,
  jornadaSemanal: number,
  schedule: Partial<CostingScheduleParams>
): CostingWithSurchargesResult {
  // 1. Costo base (conceptos de costeo)
  const base = computeCostingSheet(concepts, baseSalary, integralSalary, jornadaSemanal);
  const costoBaseMensual = base.costoMensual;
  const horasMes = (jornadaSemanal || 48) * 4.33;
  const costoHora = costoBaseMensual === 0 ? 0 : costoBaseMensual / horasMes;

  const recargoLines: SurchargeLine[] = [];
  const R = COLOMBIAN_SURCHARGE_RATES;

  // 2. Recargo nocturno (35% sobre el valor de la hora ordinaria)
  if (schedule.incluye_recargo_nocturno && (schedule.horas_nocturnas_mes ?? 0) > 0) {
    const h = schedule.horas_nocturnas_mes!;
    recargoLines.push({
      label: "Recargo nocturno (35%)",
      concept_type: "recargo",
      hours: h,
      rate_pct: R.recargo_nocturno,
      amount: h * costoHora * (R.recargo_nocturno / 100),
    });
  }

  // 3. Trabajo dominical/festivo ordinario (75%)
  const diasDomFest = (schedule.dias_dominicales_mes ?? 0) + (schedule.dias_festivos_mes ?? 0);
  if ((schedule.incluye_dominical || schedule.incluye_festivo) && diasDomFest > 0) {
    // Horas ordinarias en día dominical/festivo: 8h por día
    const h = diasDomFest * 8;
    recargoLines.push({
      label: "Recargo dominical/festivo ordinario (75%)",
      concept_type: "recargo",
      hours: h,
      rate_pct: R.dominical_festivo,
      amount: h * costoHora * (R.dominical_festivo / 100),
    });
  }

  // 4. Horas extras diurnas (25%) y nocturnas (75%) en día ordinario
  if (schedule.incluye_horas_extra) {
    if ((schedule.horas_extra_diurna_mes ?? 0) > 0) {
      const h = schedule.horas_extra_diurna_mes!;
      recargoLines.push({
        label: "Hora extra diurna (25%)",
        concept_type: "extra",
        hours: h,
        rate_pct: R.hora_extra_diurna,
        amount: h * costoHora * (R.hora_extra_diurna / 100),
      });
    }
    if ((schedule.horas_extra_nocturna_mes ?? 0) > 0) {
      const h = schedule.horas_extra_nocturna_mes!;
      recargoLines.push({
        label: "Hora extra nocturna (75%)",
        concept_type: "extra",
        hours: h,
        rate_pct: R.hora_extra_nocturna,
        amount: h * costoHora * (R.hora_extra_nocturna / 100),
      });
    }
  }

  const costoRecargosMensual = recargoLines.reduce((s, l) => s + l.amount, 0);

  // 5. Dotación (Art. 230 CST: 3 entregas/año para empleados ≤ 2 SMLV)
  const dotacionMensual = schedule.incluye_dotacion
    ? (schedule.dotacion_valor_anual ?? 0) / 12
    : 0;

  // 6. Totales
  const costoTotalConRecargos = costoBaseMensual + costoRecargosMensual + dotacionMensual;
  const costoDiario = costoTotalConRecargos / 30;
  const aiuPct = schedule.aiu_pct ?? 10;
  const aiuMensual = costoTotalConRecargos * (aiuPct / 100);
  const precioSugeridoMensual = costoTotalConRecargos + aiuMensual;

  return {
    baseLines: base.lines,
    costoBaseMensual,
    costoHora,
    recargoLines,
    costoRecargosMensual,
    dotacionMensual,
    costoTotalConRecargos,
    costoDiario,
    aiuPct,
    aiuMensual,
    precioSugeridoMensual,
  };
}
