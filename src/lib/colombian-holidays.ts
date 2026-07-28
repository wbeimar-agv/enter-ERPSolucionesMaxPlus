/**
 * Festivos oficiales de Colombia.
 *
 * Calcula los 18 festivos nacionales sin depender de una tabla en base de datos:
 * los fijos, los trasladables a lunes (Ley 51 de 1983 - "Ley Emiliani") y los
 * pascuales (Jueves/Viernes Santo, Ascensión, Corpus Christi, Sagrado Corazón).
 * Un año bisiesto lo resuelve nativamente el objeto Date de JS.
 */

export interface ColombianHoliday {
  date: string; // YYYY-MM-DD (fecha observada)
  name: string;
}

/** Devuelve el siguiente lunes de una fecha (si ya es lunes, la deja igual). */
function nextMonday(d: Date): Date {
  const day = d.getDay(); // 0=Dom ... 6=Sáb
  const offset = (8 - day) % 7; // Lun=0, Mar=6, Mié=5, Jue=4, Vie=3, Sáb=2, Dom=1
  const result = new Date(d);
  result.setDate(d.getDate() + offset);
  return result;
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher). */
function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=marzo, 4=abril
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/**
 * Devuelve los 18 festivos oficiales de Colombia para el año indicado,
 * ordenados cronológicamente por fecha observada.
 */
export function getColombianHolidays(year: number): ColombianHoliday[] {
  const easter = easterSunday(year);
  const holidays: ColombianHoliday[] = [];

  // Fijos (no se trasladan)
  holidays.push({ date: toIso(new Date(year, 0, 1)), name: "Año Nuevo" });
  holidays.push({ date: toIso(new Date(year, 4, 1)), name: "Día del Trabajo" });
  holidays.push({ date: toIso(new Date(year, 6, 20)), name: "Día de la Independencia" });
  holidays.push({ date: toIso(new Date(year, 7, 7)), name: "Batalla de Boyacá" });
  holidays.push({ date: toIso(new Date(year, 11, 8)), name: "Inmaculada Concepción" });
  holidays.push({ date: toIso(new Date(year, 11, 25)), name: "Navidad" });

  // Pascuales fijos (no se trasladan)
  holidays.push({ date: toIso(addDays(easter, -3)), name: "Jueves Santo" });
  holidays.push({ date: toIso(addDays(easter, -2)), name: "Viernes Santo" });

  // Pascuales trasladables a lunes
  holidays.push({ date: toIso(nextMonday(addDays(easter, 39))), name: "Ascensión del Señor" });
  holidays.push({ date: toIso(nextMonday(addDays(easter, 60))), name: "Corpus Christi" });
  holidays.push({ date: toIso(nextMonday(addDays(easter, 68))), name: "Sagrado Corazón" });

  // Trasladables a lunes (Ley Emiliani)
  holidays.push({ date: toIso(nextMonday(new Date(year, 0, 6))), name: "Reyes Magos" });
  holidays.push({ date: toIso(nextMonday(new Date(year, 2, 19))), name: "Día de San José" });
  holidays.push({ date: toIso(nextMonday(new Date(year, 5, 29))), name: "San Pedro y San Pablo" });
  holidays.push({ date: toIso(nextMonday(new Date(year, 7, 15))), name: "Asunción de la Virgen" });
  holidays.push({ date: toIso(nextMonday(new Date(year, 9, 12))), name: "Día de la Raza" });
  holidays.push({ date: toIso(nextMonday(new Date(year, 10, 1))), name: "Todos los Santos" });
  holidays.push({ date: toIso(nextMonday(new Date(year, 10, 11))), name: "Independencia de Cartagena" });

  return holidays.sort((a, b) => a.date.localeCompare(b.date));
}

/** Set de fechas (YYYY-MM-DD) festivas para un año, para búsqueda O(1). */
export function getColombianHolidaySet(year: number): Set<string> {
  return new Set(getColombianHolidays(year).map((h) => h.date));
}

function addDays(d: Date, days: number): Date {
  const result = new Date(d);
  result.setDate(d.getDate() + days);
  return result;
}

/** Indica si una fecha (YYYY-MM-DD) es festivo oficial colombiano. */
export function isColombianHoliday(dateIso: string): boolean {
  const d = new Date(dateIso + "T00:00:00");
  if (Number.isNaN(d.getTime())) return false;
  return getColombianHolidaySet(d.getFullYear()).has(dateIso);
}
