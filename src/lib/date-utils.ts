/**
 * Calcula el tiempo que un empleado lleva en la empresa desde su fecha de
 * vinculación (hire_date) hasta ahora, desglosado en años, días y horas.
 *
 * El cálculo es por aniversario: primero se cuentan los años completos
 * transcurridos desde la fecha de ingreso, y con el remanente se calculan
 * los días y horas restantes. Así "1 año, 2 días, 5 horas" significa que
 * pasó un aniversario completo y van 2 días y 5 horas del siguiente año.
 *
 * @param hireDateStr Fecha de ingreso (ISO "YYYY-MM-DD" o timestamp completo).
 * @returns Texto "X años, Y días, Z horas" o "—" si no hay fecha válida.
 */
export function computeTenure(hireDateStr: string | null | undefined): string {
  if (!hireDateStr) return "—";
  const hire = new Date(hireDateStr);
  if (isNaN(hire.getTime())) return "—";
  const now = new Date();
  if (now.getTime() < hire.getTime()) return "0 años, 0 días, 0 horas";

  // Años completos por aniversario.
  let years = now.getFullYear() - hire.getFullYear();
  const anniversary = new Date(hire);
  anniversary.setFullYear(hire.getFullYear() + years);
  if (anniversary.getTime() > now.getTime()) {
    years -= 1;
    anniversary.setFullYear(hire.getFullYear() + years);
  }

  const msPerDay = 86400000;
  const msPerHour = 3600000;
  const remainingMs = now.getTime() - anniversary.getTime();
  const days = Math.floor(remainingMs / msPerDay);
  const hours = Math.floor((remainingMs % msPerDay) / msPerHour);

  return `${years} ${years === 1 ? "año" : "años"}, ${days} días, ${hours} horas`;
}

/**
 * Calcula la edad a partir de la fecha de nacimiento hasta ahora, desglosada
 * en años, días y horas (por aniversario, igual que computeTenure).
 *
 * @param birthDateStr Fecha de nacimiento (ISO "YYYY-MM-DD" o timestamp).
 * @returns Texto "X años, Y días, Z horas" o "—" si no hay fecha válida.
 */
export function computeAge(birthDateStr: string | null | undefined): string {
  if (!birthDateStr) return "—";
  const birth = new Date(birthDateStr);
  if (isNaN(birth.getTime())) return "—";
  const now = new Date();
  if (now.getTime() < birth.getTime()) return "0 años, 0 días, 0 horas";

  let years = now.getFullYear() - birth.getFullYear();
  const anniversary = new Date(birth);
  anniversary.setFullYear(birth.getFullYear() + years);
  if (anniversary.getTime() > now.getTime()) {
    years -= 1;
    anniversary.setFullYear(birth.getFullYear() + years);
  }

  const msPerDay = 86400000;
  const msPerHour = 3600000;
  const remainingMs = now.getTime() - anniversary.getTime();
  const days = Math.floor(remainingMs / msPerDay);
  const hours = Math.floor((remainingMs % msPerDay) / msPerHour);

  return `${years} ${years === 1 ? "año" : "años"}, ${days} días, ${hours} horas`;
}
