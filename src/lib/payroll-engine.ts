/**
 * Motor de cálculo de liquidación de nómina (Colombia).
 *
 * Módulo puro, sin llamadas a base de datos. Recibe los turnos del mes del
 * empleado, los festivos, las novedades aprobadas, los parámetros de vigencia
 * (jornada diurna/nocturna y porcentajes) y el salario base/auxilio; devuelve
 * la línea de `payroll_run_lines` + el detalle día a día trazable.
 *
 * Simplificaciones documentadas (no ocultas):
 *  - El umbral de horas ordinarias/día que dispara hora extra es un parámetro
 *    editable por vigencia (`jornada_maxima_diaria`), aplicado por día
 *    calendario (no por promedio semanal móvil). Cubre correctamente los
 *    patrones 8h/12h/24h típicos de vigilancia/aseo/mantenimiento.
 *  - El recargo nocturno sobre horas ordinarias se aplica en días no festivos;
 *    en días festivos las horas ordinarias (diurnas y nocturnas) se liquidan
 *    como dominical/festivo al recargo del 75% (el dominical toma precedencia).
 *  - Incapacidades se pagan al `incapacidad_pct_empleador` (editable) sin
 *    modelar el escalonado EPS día 1-2/3-90.
 *  - Auxilio de transporte: se paga cuando el salario base es <= 2 SMMLV
 *    (parámetro `salario_minimo`). Si ese parámetro no existe, no se paga.
 */

import { isColombianHoliday } from "@/lib/colombian-holidays";

export interface EngineShiftType {
  id: string;
  code: string;
  name: string;
  color: string;
  start_time: string | null; // "HH:MM"
  end_time: string | null;
  counts_as_work: boolean;
  /** Si es true, el turno se cuenta como un día trabajado completo (no por horas). */
  counts_as_worked_day: boolean;
  /** Aplica recargo nocturno sobre horas ordinarias nocturnas. */
  applies_night_surcharge: boolean;
  /** Aplica recargo dominical/festivo cuando el día cae en domingo o festivo. */
  applies_sunday_holiday_surcharge: boolean;
  /** Aplica recargo de horas extra al superar la jornada máxima diaria. */
  applies_overtime_surcharge: boolean;
}

export interface EngineShiftEntry {
  date: string; // YYYY-MM-DD
  shift_type: EngineShiftType | null;
}

export interface EnginePeriodSettings {
  day_start_time: string; // "HH:MM"
  day_end_time: string;
  night_start_time: string;
  night_end_time: string;
}

export interface EngineEventType {
  id: string;
  code: string;
  name: string;
  affects_salary: boolean;
  affects_prestacional: boolean;
  affects_ss: boolean;
  /** Si false, los días cubiertos por esta novedad no generan auxilio de transporte. */
  pays_transport_allowance: boolean;
  is_manual: boolean;
}

export interface EnginePayrollEvent {
  start_date: string; // YYYY-MM-DD
  end_date: string | null;
  hours: number | null;
  amount: number | null;
  event_type: EngineEventType | null;
}

/** Mapa de parámetros de vigencia: code -> value numérico. */
export type WageParams = Record<string, number>;

export interface DayDetail {
  date: string;
  shift: string;
  day_hours: number; // horas diurnas
  night_hours: number; // horas nocturnas
  recargo_pct: number; // recargo efectivo del día (%)
  value: number; // valor total del día
  note: string;
}

export interface NonSalaryBonuses {
  food_allowance: number;
  performance_bonus: number;
  special_dates_bonus: number;
  extralegal_allowance: number;
}

export interface PayrollRunLineResult {
  employee_id: string;
  base_salary: number;
  transport_allowance: number;
  /**
   * Bonos y auxilios extralegales no constitutivos de salario: se suman al
   * total devengado y al neto a pagar, pero NO a la base de seguridad social
   * (salud/pensión) ni de cesantías/prima/vacaciones. Se agregan a gross_total
   * y net_total después de calcular salariedGross, igual que el auxilio de
   * transporte. No deben incluirse en una futura liquidación final de contrato.
   */
  food_allowance: number;
  performance_bonus: number;
  special_dates_bonus: number;
  extralegal_allowance: number;
  non_salary_bonuses_total: number;
  /** Días trabajados (turnos con counts_as_worked_day = true). */
  worked_days: number;
  ordinary_hours: number;
  ordinary_pay: number;
  extra_diurna_hours: number;
  extra_diurna_pay: number;
  extra_nocturna_hours: number;
  extra_nocturna_pay: number;
  recargo_nocturno_hours: number;
  recargo_nocturno_pay: number;
  dominical_festivo_hours: number;
  dominical_festivo_pay: number;
  extra_dominical_diurna_hours: number;
  extra_dominical_diurna_pay: number;
  extra_dominical_nocturna_hours: number;
  extra_dominical_nocturna_pay: number;
  novedades_bonuses: number;
  /** Valor pagado por incapacidad (al % paramétrico); desglose del desprendible. */
  incapacidad_pay: number;
  novedades_deductions: number;
  health_deduction: number;
  pension_deduction: number;
  cesantias_prov: number;
  intereses_cesantias_prov: number;
  prima_prov: number;
  vacaciones_prov: number;
  gross_total: number;
  net_total: number;
  detail: DayDetail[];
}

const MINUTES_PER_DAY = 24 * 60;
export const MONTHLY_HOURS = 240;
const DAYS_PER_MONTH = 30;

/**
 * Valor de la hora ordinaria a partir del salario mensual, dividido entre
 * las horas mensuales de jornada legal (parámetro `jornada_maxima_mensual`
 * en Tarifas, editable por vigencia; 240h si no está configurado).
 */
export function computeHourlyRate(baseSalary: number, monthlyHours: number = MONTHLY_HOURS): number {
  const divisor = monthlyHours > 0 ? monthlyHours : MONTHLY_HOURS;
  return baseSalary > 0 ? Math.round((baseSalary / divisor) * 100) / 100 : 0;
}

function timeToMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function param(params: WageParams, code: string, fallback = 0): number {
  const v = params[code];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function isSunday(dateIso: string): boolean {
  const d = new Date(dateIso + "T00:00:00");
  return d.getDay() === 0;
}

/** True si la fecha es festivo oficial colombiano o día especial de la empresa. */
export function isHolidayDate(dateIso: string, specialDates: Set<string>): boolean {
  return isColombianHoliday(dateIso) || specialDates.has(dateIso);
}

/**
 * Separa las horas diurnas/nocturnas de un turno (incluye turnos que cruzan
 * medianoche y turnos de 24h). Devuelve horas totales trabajadas.
 */
export function computeDaySplit(
  shift: EngineShiftType | null,
  period: EnginePeriodSettings
): { day_hours: number; night_hours: number; total_hours: number } {
  if (!shift || !shift.counts_as_work || !shift.start_time || !shift.end_time) {
    return { day_hours: 0, night_hours: 0, total_hours: 0 };
  }
  const start = timeToMinutes(shift.start_time);
  let end = timeToMinutes(shift.end_time);
  if (end <= start) end += MINUTES_PER_DAY; // cruza medianoche
  if (end - start >= MINUTES_PER_DAY) end = start + MINUTES_PER_DAY; // 24h

  const dayStart = timeToMinutes(period.day_start_time);
  const dayEnd = timeToMinutes(period.day_end_time);

  let dayMin = 0;
  let nightMin = 0;
  for (let m = start; m < end; m++) {
    const clock = m % MINUTES_PER_DAY;
    if (clock >= dayStart && clock < dayEnd) dayMin++;
    else nightMin++;
  }
  return {
    day_hours: round2(dayMin / 60),
    night_hours: round2(nightMin / 60),
    total_hours: round2((dayMin + nightMin) / 60),
  };
}

/** Horas y % de recargo efectivo ya resuelto para una categoría del día. */
export interface CategoryAmount {
  hours: number;
  pct: number; // % de recargo aplicado (0 si la bandera del turno lo desactiva)
}

export interface DayClassification {
  ordinary_day: CategoryAmount;
  recargo_nocturno: CategoryAmount;
  extra_diurna: CategoryAmount;
  extra_nocturna: CategoryAmount;
  dominical_festivo: CategoryAmount;
  extra_dominical_diurna: CategoryAmount;
  extra_dominical_nocturna: CategoryAmount;
}

/** Banderas de recargo del turno del día. */
export interface DaySurcharges {
  night: boolean;
  sundayHoliday: boolean;
  overtime: boolean;
}

/** Porcentajes de recargo vigentes por categoría (ya leídos de los parámetros). */
export interface DayRates {
  recargo_nocturno: number;
  extra_diurna: number;
  extra_nocturna: number;
  dominical_festivo: number;
  extra_dominical_diurna: number;
  extra_dominical_nocturna: number;
}

function emptyClassification(): DayClassification {
  return {
    ordinary_day: { hours: 0, pct: 0 },
    recargo_nocturno: { hours: 0, pct: 0 },
    extra_diurna: { hours: 0, pct: 0 },
    extra_nocturna: { hours: 0, pct: 0 },
    dominical_festivo: { hours: 0, pct: 0 },
    extra_dominical_diurna: { hours: 0, pct: 0 },
    extra_dominical_nocturna: { hours: 0, pct: 0 },
  };
}

/**
 * Clasifica las horas del día en categorías de liquidación aplicando el
 * umbral de jornada y los recargos vigentes (dominical/festivo, nocturno, extra),
 * respetando las banderas de recargo del turno.
 *
 * - `surcharges.sundayHoliday === false` → se ignora `isHoliday` (el día se
 *   trata como no festivo): las horas van a ordinaria/recargo nocturno/extra
 *   en vez de a las columnas dominicales.
 * - `surcharges.night === false` → las horas nocturnas ordinarias se reportan
 *   en `recargo_nocturno` (trazabilidad) pero con `pct = 0`.
 * - `surcharges.overtime === false` → las horas que exceden el umbral se
 *   reclasifican como ordinarias/recargo-nocturno (no como extra), conservando
 *   el recargo nocturno/dominical si aplican.
 *
 * `isHoliday` ya debe incluir los domingos (`holiday || isSunday(dateIso)`).
 */
export function classifyDay(
  dayHours: number,
  nightHours: number,
  isHoliday: boolean,
  thresholdHours: number,
  surcharges: DaySurcharges,
  rates: DayRates
): DayClassification {
  const c = emptyClassification();

  const effectiveHoliday = isHoliday && surcharges.sundayHoliday;
  const total = dayHours + nightHours;

  // Reparto entre ordinarias y extra según el umbral (salvo que el turno no
  // aplique recargo de extra: entonces todo se trata como ordinario).
  const ordinary = surcharges.overtime ? Math.min(total, thresholdHours) : total;
  const ordinaryDay = Math.min(dayHours, ordinary);
  const ordinaryNight = Math.max(0, ordinary - ordinaryDay);
  const remainingDay = Math.max(0, dayHours - ordinaryDay);
  const remainingNight = Math.max(0, nightHours - ordinaryNight);

  // % efectivo por categoría según las banderas del turno.
  const nightPct = surcharges.night ? rates.recargo_nocturno : 0;
  const extraDiurnaPct = surcharges.overtime ? rates.extra_diurna : 0;
  const extraNocturnaPct = surcharges.overtime ? rates.extra_nocturna : 0;
  const dominicalPct = effectiveHoliday ? rates.dominical_festivo : 0;
  const extraDominicalDiurnaPct = effectiveHoliday && surcharges.overtime ? rates.extra_dominical_diurna : 0;
  const extraDominicalNocturnaPct = effectiveHoliday && surcharges.overtime ? rates.extra_dominical_nocturna : 0;

  if (effectiveHoliday) {
    c.dominical_festivo = { hours: ordinaryDay + ordinaryNight, pct: dominicalPct };
    c.extra_dominical_diurna = { hours: remainingDay, pct: extraDominicalDiurnaPct };
    c.extra_dominical_nocturna = { hours: remainingNight, pct: extraDominicalNocturnaPct };
  } else {
    c.ordinary_day = { hours: ordinaryDay, pct: 0 };
    c.recargo_nocturno = { hours: ordinaryNight, pct: nightPct };
    c.extra_diurna = { hours: remainingDay, pct: extraDiurnaPct };
    c.extra_nocturna = { hours: remainingNight, pct: extraNocturnaPct };
  }
  return c;
}

/** Eventos de monto único (no por día): bonos, comisiones, descuentos, etc. */
const AMOUNT_EVENT_CODES = new Set([
  "bonificacion",
  "comision",
  "embargo",
  "prestamo",
  "descuento",
  "ajuste_nomina",
]);

/** Eventos de rango que reemplazan el turno en los días que cubren. */
const RANGE_EVENT_CODES = new Set([
  "incapacidad",
  "vacaciones",
  "permiso_remunerado",
  "permiso_no_remunerado",
  "ausencia_injustificada",
  "suspension",
]);

/** Eventos basados en horas (no reemplazan el día, se suman/restan sobre lo trabajado). */
const HOUR_EVENT_CODES = new Set(["horas_extra", "tardanza"]);

interface DayEventResult {
  value: number; // valor del día por la novedad
  note: string;
  isBonus: boolean;
  isDeduction: boolean;
}

/**
 * Aplica una novedad aprobada a un día cubierto por ella (reemplaza el turno).
 * Devuelve el valor del día y la nota de trazabilidad.
 */
export function applyPayrollEvent(
  eventType: EngineEventType,
  hours: number | null,
  dailySalary: number,
  hourly: number,
  params: WageParams
): DayEventResult {
  const code = eventType.code;
  const note = eventType.name;

  if (code === "incapacidad") {
    const pct = param(params, "incapacidad_pct_empleador", 66.67);
    return { value: round2(dailySalary * (pct / 100)), note: `${note} ${pct}%`, isBonus: true, isDeduction: false };
  }
  if (code === "vacaciones" || code === "permiso_remunerado") {
    return { value: round2(dailySalary), note, isBonus: true, isDeduction: false };
  }
  if (code === "tardanza") {
    const h = hours ?? 0;
    return { value: round2(h * hourly), note: `${note} (${h}h)`, isBonus: false, isDeduction: true };
  }
  if (code === "horas_extra") {
    const h = hours ?? 0;
    const pct = param(params, "hora_extra_diurna", 25);
    return {
      value: round2(h * hourly * (1 + pct / 100)),
      note: `${note} (${h}h, recargo ${pct}%)`,
      isBonus: true,
      isDeduction: false,
    };
  }
  // ausencia, permiso_no_remunerado, suspension: día no remunerado, sin valor.
  return { value: 0, note, isBonus: false, isDeduction: false };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isoOf(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function eachDayOfMonth(year: number, month: number, startDay = 1, endDay?: number): string[] {
  const days = endDay ?? new Date(year, month, 0).getDate();
  const out: string[] = [];
  for (let d = startDay; d <= days; d++) {
    out.push(isoOf(year, month, d));
  }
  return out;
}

function isCoveredByEvent(dateIso: string, event: EnginePayrollEvent): boolean {
  const end = event.end_date ?? event.start_date;
  return dateIso >= event.start_date && dateIso <= end;
}

/**
 * Construye la línea de liquidación de un empleado para un mes, agregando
 * horas, recargos, novedades, seguridad social y provisión de prestaciones.
 */
export function buildPayrollRunLine(input: {
  employee_id: string;
  base_salary: number;
  year: number;
  month: number; // 1-12
  /**
   * Rango de días a liquidar (para quincenas). Si se omite, se liquida el mes
   * completo. primera = {1,15}, segunda = {16, díasDelMes}, mensual = undefined.
   */
  dayRange?: { start: number; end: number };
  /**
   * Fracción del mes que cubre el periodo (1 = mes completo, 0.5 = cada
   * quincena). Prorrea los montos fijos mensuales (auxilio de transporte y
   * bonos no salariales) para que el consolidado de quincenas = mes completo.
   */
  periodFraction?: number;
  shifts: EngineShiftEntry[];
  events: EnginePayrollEvent[];
  period: EnginePeriodSettings;
  params: WageParams;
  specialDates: Set<string>;
  /**
   * Bonos y auxilios extralegales no constitutivos de salario leídos de la
   * ficha del empleado en el momento de liquidar (valores mensuales fijos).
   * Opcional: si no se pasa, todos se tratan como 0.
   */
  nonSalaryBonuses?: Partial<NonSalaryBonuses>;
}): PayrollRunLineResult {
  const { employee_id, base_salary, year, month, shifts, events, period, params, specialDates } = input;
  const fraction = input.periodFraction ?? 1;

  const nsb = input.nonSalaryBonuses;
  const food_allowance = round2((nsb?.food_allowance ?? 0) * fraction);
  const performance_bonus = round2((nsb?.performance_bonus ?? 0) * fraction);
  const special_dates_bonus = round2((nsb?.special_dates_bonus ?? 0) * fraction);
  const extralegal_allowance = round2((nsb?.extralegal_allowance ?? 0) * fraction);
  // Suma de los 4 bonos no salariales; se agrega a gross_total/net_total
  // después de los cálculos legales, sin tocar salariedGross.
  const non_salary_bonuses_total = round2(
    food_allowance + performance_bonus + special_dates_bonus + extralegal_allowance
  );

  const hourly = base_salary / param(params, "jornada_maxima_mensual", MONTHLY_HOURS);
  const dailySalary = base_salary / DAYS_PER_MONTH;
  const threshold = param(params, "jornada_maxima_diaria", 8);

  const shiftByDate = new Map<string, EngineShiftType | null>();
  for (const s of shifts) shiftByDate.set(s.date, s.shift_type);

  // Rango de días del periodo (para quincenas). Si no hay, mes completo.
  const rangeStartIso = input.dayRange ? isoOf(year, month, input.dayRange.start) : null;
  const rangeEndIso = input.dayRange ? isoOf(year, month, input.dayRange.end) : null;
  const inRange = (dateIso: string): boolean => {
    if (rangeStartIso === null || rangeEndIso === null) return true;
    return dateIso >= rangeStartIso && dateIso <= rangeEndIso;
  };

  // Auxilio de transporte: se paga si el salario base <= 2 SMMLV. Se prorrea
  // por la fracción del periodo y se excluyen los días cubiertos por novedades
  // cuya bandera pays_transport_allowance = false (p. ej. incapacidad).
  const smmlv = params["salario_minimo"];
  const auxilio = param(params, "auxilio_transporte", 0);

  const line: PayrollRunLineResult = {
    employee_id,
    base_salary,
    transport_allowance: 0,
    incapacidad_pay: 0,
    food_allowance,
    performance_bonus,
    special_dates_bonus,
    extralegal_allowance,
    non_salary_bonuses_total,
    worked_days: 0,
    ordinary_hours: 0,
    ordinary_pay: 0,
    extra_diurna_hours: 0,
    extra_diurna_pay: 0,
    extra_nocturna_hours: 0,
    extra_nocturna_pay: 0,
    recargo_nocturno_hours: 0,
    recargo_nocturno_pay: 0,
    dominical_festivo_hours: 0,
    dominical_festivo_pay: 0,
    extra_dominical_diurna_hours: 0,
    extra_dominical_diurna_pay: 0,
    extra_dominical_nocturna_hours: 0,
    extra_dominical_nocturna_pay: 0,
    novedades_bonuses: 0,
    novedades_deductions: 0,
    health_deduction: 0,
    pension_deduction: 0,
    cesantias_prov: 0,
    intereses_cesantias_prov: 0,
    prima_prov: 0,
    vacaciones_prov: 0,
    gross_total: 0,
    net_total: 0,
    detail: [],
  };

  const rangeEvents = events.filter((e) => e.event_type && RANGE_EVENT_CODES.has(e.event_type.code));

  // Porcentajes de recargo vigentes por categoría (constantes del mes).
  const rates: DayRates = {
    recargo_nocturno: param(params, "recargo_nocturno", 35),
    extra_diurna: param(params, "hora_extra_diurna", 25),
    extra_nocturna: param(params, "hora_extra_nocturna", 75),
    dominical_festivo: param(params, "dominical_festivo", 75),
    extra_dominical_diurna: param(params, "extra_dominical_diurna", 100),
    extra_dominical_nocturna: param(params, "extra_dominical_nocturna", 150),
  };

  const periodDays = eachDayOfMonth(year, month, input.dayRange?.start, input.dayRange?.end);
  let transportExcludedDays = 0;
  for (const dateIso of periodDays) {
    const holiday = isHolidayDate(dateIso, specialDates);
    const coveringEvent = rangeEvents.find((e) => isCoveredByEvent(dateIso, e));

    if (coveringEvent?.event_type) {
      const et = coveringEvent.event_type;
      if (!et.pays_transport_allowance) transportExcludedDays++;
      const result = applyPayrollEvent(et, coveringEvent.hours, dailySalary, hourly, params);
      if (et.code === "incapacidad") {
        line.incapacidad_pay += result.value;
      } else if (result.isBonus) {
        line.novedades_bonuses += result.value;
      } else if (result.isDeduction) {
        line.novedades_deductions += result.value;
      }
      line.detail.push({
        date: dateIso,
        shift: et.name,
        day_hours: 0,
        night_hours: 0,
        recargo_pct: et.code === "incapacidad"
          ? param(params, "incapacidad_pct_empleador", 66.67)
          : 0,
        value: result.value,
        note: result.note,
      });
      continue;
    }

    const shift = shiftByDate.get(dateIso) ?? null;

    // Turno de incapacidad: paga el salario al % paramétrico (Tarifas), sin
    // auxilio de transporte; aporta a salud/pensión vía salariedGross.
    if (shift?.code === "incapacidad") {
      const pct = param(params, "incapacidad_pct_empleador", 66.67);
      const value = round2(dailySalary * (pct / 100));
      line.incapacidad_pay += value;
      transportExcludedDays++;
      line.detail.push({
        date: dateIso,
        shift: shift.name,
        day_hours: 0,
        night_hours: 0,
        recargo_pct: pct,
        value,
        note: `${shift.name} ${pct}%`,
      });
      continue;
    }

    const split = computeDaySplit(shift, period);

    // Si el turno se cuenta como día trabajado completo (counts_as_worked_day),
    // se acumula como día trabajado y se paga el salario diario base sin
    // desglose por horas. Los recargos aplican sobre el salario diario.
    if (shift?.counts_as_worked_day) {
      line.worked_days += 1;
      const dayPay = dailySalary;
      line.ordinary_pay += dayPay;
      line.ordinary_hours += split.total_hours; // solo informativo
      // Recargo dominical/festivo sobre el día completo.
      const isHolidayOrSunday = holiday || isSunday(dateIso);
      if (isHolidayOrSunday && (shift?.applies_sunday_holiday_surcharge ?? true)) {
        const dominicalPct = rates.dominical_festivo ?? 75;
        const dominicalPay = round2(dayPay * (dominicalPct / 100));
        line.dominical_festivo_pay += dominicalPay;
        line.dominical_festivo_hours += split.total_hours; // informativo
      }
      line.detail.push({
        date: dateIso,
        shift: shift.name,
        day_hours: split.day_hours,
        night_hours: split.night_hours,
        recargo_pct: isHolidayOrSunday ? (rates.dominical_festivo ?? 75) : 0,
        value: dayPay + (isHolidayOrSunday ? round2(dayPay * ((rates.dominical_festivo ?? 75) / 100)) : 0),
        note: isHolidayOrSunday ? "Día trabajado (festivo)" : "Día trabajado",
      });
      continue;
    }

    // El recargo dominical/festivo aplica en domingos además de festivos
    // (alineado con la vista previa de Turnos).
    const isHolidayOrSunday = holiday || isSunday(dateIso);
    const surcharges: DaySurcharges = {
      night: shift?.applies_night_surcharge ?? true,
      sundayHoliday: shift?.applies_sunday_holiday_surcharge ?? true,
      overtime: shift?.applies_overtime_surcharge ?? true,
    };
    const cls = classifyDay(
      split.day_hours,
      split.night_hours,
      isHolidayOrSunday,
      threshold,
      surcharges,
      rates
    );

    const pay = (cat: CategoryAmount) => cat.hours * hourly * (1 + cat.pct / 100);
    const dayValue =
      pay(cls.ordinary_day) +
      pay(cls.recargo_nocturno) +
      pay(cls.extra_diurna) +
      pay(cls.extra_nocturna) +
      pay(cls.dominical_festivo) +
      pay(cls.extra_dominical_diurna) +
      pay(cls.extra_dominical_nocturna);

    line.ordinary_hours += cls.ordinary_day.hours;
    line.ordinary_pay += pay(cls.ordinary_day);
    line.recargo_nocturno_hours += cls.recargo_nocturno.hours;
    line.recargo_nocturno_pay += pay(cls.recargo_nocturno);
    line.extra_diurna_hours += cls.extra_diurna.hours;
    line.extra_diurna_pay += pay(cls.extra_diurna);
    line.extra_nocturna_hours += cls.extra_nocturna.hours;
    line.extra_nocturna_pay += pay(cls.extra_nocturna);
    line.dominical_festivo_hours += cls.dominical_festivo.hours;
    line.dominical_festivo_pay += pay(cls.dominical_festivo);
    line.extra_dominical_diurna_hours += cls.extra_dominical_diurna.hours;
    line.extra_dominical_diurna_pay += pay(cls.extra_dominical_diurna);
    line.extra_dominical_nocturna_hours += cls.extra_dominical_nocturna.hours;
    line.extra_dominical_nocturna_pay += pay(cls.extra_dominical_nocturna);

    const baseDay = split.total_hours * hourly;
    const recargoPct = baseDay > 0 ? round2((dayValue / baseDay - 1) * 100) : 0;
    const note = holiday
      ? "Festivo"
      : shift && !shift.counts_as_work
        ? shift.name
        : isSunday(dateIso)
          ? "Domingo"
          : "";

    line.detail.push({
      date: dateIso,
      shift: shift?.name ?? "—",
      day_hours: split.day_hours,
      night_hours: split.night_hours,
      recargo_pct: recargoPct,
      value: round2(dayValue),
      note,
    });
  }

  // Auxilio de transporte prorrateado por días del periodo, excluyendo los
  // días con novedades que no pagan transporte (p. ej. incapacidad).
  const periodDayCount = periodDays.length;
  const eligibleDays = Math.max(0, periodDayCount - transportExcludedDays);
  const transportBase =
    typeof smmlv === "number" && smmlv > 0 && base_salary <= 2 * smmlv ? auxilio : 0;
  line.transport_allowance = round2(
    transportBase * fraction * (periodDayCount > 0 ? eligibleDays / periodDayCount : 0)
  );

  // Eventos de monto único (bonificaciones, descuentos, préstamos, etc.).
  // Se asocian a su fecha de inicio, por lo que solo se incluyen si cae en el
  // rango del periodo (evita duplicarlos en ambas quincenas al consolidar).
  for (const ev of events) {
    if (!ev.event_type || !AMOUNT_EVENT_CODES.has(ev.event_type.code)) continue;
    if (!inRange(ev.start_date)) continue;
    const amount = ev.amount ?? 0;
    if (ev.event_type.affects_salary) line.novedades_bonuses += amount;
    else line.novedades_deductions += amount;
  }

  // Eventos manuales basados en horas (horas extra manuales, tardanza): se
  // suman/restan sobre lo ya calculado por turno, sin reemplazar el día.
  // También se asocian a su fecha de inicio (dentro del rango del periodo).
  for (const ev of events) {
    if (!ev.event_type || !HOUR_EVENT_CODES.has(ev.event_type.code)) continue;
    if (!inRange(ev.start_date)) continue;
    const result = applyPayrollEvent(ev.event_type, ev.hours, dailySalary, hourly, params);
    if (ev.event_type.code === "horas_extra") {
      line.extra_diurna_hours += ev.hours ?? 0;
      line.extra_diurna_pay += result.value;
      line.novedades_bonuses += result.value;
    } else {
      line.novedades_deductions += result.value;
    }
    line.detail.push({
      date: ev.start_date,
      shift: ev.event_type.name,
      day_hours: ev.event_type.code === "horas_extra" ? ev.hours ?? 0 : 0,
      night_hours: 0,
      recargo_pct: 0,
      value: result.value,
      note: result.note,
    });
  }

  // Redondeo de horas/pagos.
  line.ordinary_pay = round2(line.ordinary_pay);
  line.recargo_nocturno_pay = round2(line.recargo_nocturno_pay);
  line.extra_diurna_pay = round2(line.extra_diurna_pay);
  line.extra_nocturna_pay = round2(line.extra_nocturna_pay);
  line.dominical_festivo_pay = round2(line.dominical_festivo_pay);
  line.extra_dominical_diurna_pay = round2(line.extra_dominical_diurna_pay);
  line.extra_dominical_nocturna_pay = round2(line.extra_dominical_nocturna_pay);
  line.novedades_bonuses = round2(line.novedades_bonuses);
  line.incapacidad_pay = round2(line.incapacidad_pay);
  line.novedades_deductions = round2(line.novedades_deductions);

  // Base salarial = todo lo devengado salarial (sin auxilio de transporte).
  const salariedGross =
    line.ordinary_pay +
    line.recargo_nocturno_pay +
    line.extra_diurna_pay +
    line.extra_nocturna_pay +
    line.dominical_festivo_pay +
    line.extra_dominical_diurna_pay +
    line.extra_dominical_nocturna_pay +
    line.novedades_bonuses +
    line.incapacidad_pay;

  line.gross_total = round2(
    salariedGross + line.transport_allowance + line.non_salary_bonuses_total
  );

  // Seguridad social a cargo del empleado.
  line.health_deduction = round2(salariedGross * (param(params, "salud_empleado", 4) / 100));
  line.pension_deduction = round2(salariedGross * (param(params, "pension_empleado", 4) / 100));

  // Provisión de prestaciones (cargo del empleador, no afecta neto).
  line.cesantias_prov = round2(salariedGross * (param(params, "cesantias", 8.33) / 100));
  line.intereses_cesantias_prov = round2(salariedGross * (param(params, "intereses_cesantias", 1) / 100));
  line.prima_prov = round2(salariedGross * (param(params, "prima", 8.33) / 100));
  line.vacaciones_prov = round2(salariedGross * (param(params, "vacaciones_prov", 4.17) / 100));

  line.net_total = round2(
    line.gross_total - line.health_deduction - line.pension_deduction - line.novedades_deductions
  );

  // Redondea horas a 2 decimales.
  line.ordinary_hours = round2(line.ordinary_hours);
  line.recargo_nocturno_hours = round2(line.recargo_nocturno_hours);
  line.extra_diurna_hours = round2(line.extra_diurna_hours);
  line.extra_nocturna_hours = round2(line.extra_nocturna_hours);
  line.dominical_festivo_hours = round2(line.dominical_festivo_hours);
  line.extra_dominical_diurna_hours = round2(line.extra_dominical_diurna_hours);
  line.extra_dominical_nocturna_hours = round2(line.extra_dominical_nocturna_hours);

  return line;
}
