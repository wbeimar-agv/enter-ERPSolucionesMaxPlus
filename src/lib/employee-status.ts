import { exportToExcel } from "@/lib/excel";
import { computeTenure } from "@/lib/date-utils";
import type { Area, CompanyProfile, Employee, JobPosition } from "@/lib/types";

/**
 * Política de visibilidad de empleados en reportes y módulos operativos:
 * por defecto solo se muestran empleados con estado "activo". Los registros
 * históricos de empleados inactivos se conservan en la base de datos y pueden
 * consultarse desde la hoja de vida del empleado o mediante el "Informe de
 * inactivos" que cada reporte puede generar cuando se requiera.
 */
export type EmployeeStatusScope = "activos" | "inactivos" | "todos";

export function isActiveEmployee(e: { status?: string | null }): boolean {
  return e.status === "activo";
}

export function filterActiveEmployees<T extends { status?: string | null }>(list: T[]): T[] {
  return list.filter(isActiveEmployee);
}

export function filterInactiveEmployees<T extends { status?: string | null }>(list: T[]): T[] {
  return list.filter((e) => !isActiveEmployee(e));
}

export function filterEmployeesByStatus<T extends { status?: string | null }>(
  list: T[],
  scope: EmployeeStatusScope
): T[] {
  if (scope === "activos") return filterActiveEmployees(list);
  if (scope === "inactivos") return filterInactiveEmployees(list);
  return list;
}

interface InactiveEmployeesReportInput {
  employees: Employee[];
  jobPositions?: Pick<JobPosition, "id" | "name">[];
  areas?: Pick<Area, "id" | "name">[];
  company?: CompanyProfile | null;
  /** Identifica el reporte/módulo desde el que se genera (ej. "nomina", "asistencia"). */
  scopeLabel?: string;
}

/**
 * Genera un libro de Excel con los empleados inactivos (retirados) de la
 * empresa/módulo. Devuelve la cantidad de empleados incluidos; 0 si no hay
 * inactivos (no descarga archivo).
 */
export async function exportInactiveEmployeesReport({
  employees,
  jobPositions = [],
  areas = [],
  company,
  scopeLabel,
}: InactiveEmployeesReportInput): Promise<number> {
  const inactive = filterInactiveEmployees(employees);
  if (inactive.length === 0) return 0;

  const jobMap = new Map(jobPositions.map((p) => [p.id, p.name]));
  const areaMap = new Map(areas.map((a) => [a.id, a.name]));

  const rows = inactive.map((e) => ({
    nombre: e.full_name,
    documento: e.document_id ?? "",
    cargo: e.job_position_id ? jobMap.get(e.job_position_id) ?? "" : "",
    area: e.area_id ? areaMap.get(e.area_id) ?? "" : "",
    fecha_ingreso: e.hire_date ?? "",
    fecha_retiro: e.termination_date ?? "",
    tiempo_empresa: computeTenure(e.hire_date),
    telefono: e.phone ?? "",
    correo: e.email ?? "",
    estado: "Inactivo",
  }));

  const suffix = scopeLabel ? `-${scopeLabel}` : "";
  await exportToExcel(
    "Empleados inactivos",
    [
      { header: "Empleado", key: "nombre", width: 30 },
      { header: "Documento", key: "documento", width: 16 },
      { header: "Cargo", key: "cargo", width: 24 },
      { header: "Área", key: "area", width: 22 },
      { header: "Fecha de ingreso", key: "fecha_ingreso", width: 16 },
      { header: "Fecha de retiro", key: "fecha_retiro", width: 16 },
      { header: "Tiempo en empresa", key: "tiempo_empresa", width: 22 },
      { header: "Teléfono", key: "telefono", width: 16 },
      { header: "Correo", key: "correo", width: 26 },
      { header: "Estado", key: "estado", width: 12 },
    ],
    rows,
    `informe-empleados-inactivos${suffix}`,
    company
  );
  return inactive.length;
}
