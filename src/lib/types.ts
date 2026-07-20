import { Tables } from "@/integrations/supabase/types";

export type AppRole = Tables<"profiles">["role"];
export type Employee = Tables<"employees">;
export type EmployeeSpecialty = Tables<"employees">["specialty"];
export type EmployeeStatus = Tables<"employees">["status"];
export type Client = Tables<"clients">;
export type ClientSite = Tables<"client_sites">;
export type Assignment = Tables<"assignments">;
export type AssignmentStatus = Tables<"assignments">["status"];
export type PayrollEvent = Tables<"payroll_events">;
export type PayrollEventType = Tables<"payroll_events">["type"];
export type PayrollEventStatus = Tables<"payroll_events">["status"];
export type Profile = Tables<"profiles">;

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  director_operativo: "Director Operativo",
  coordinador_rrhh: "Coordinador RRHH",
  supervisor: "Supervisor",
  empleado: "Empleado",
};

export const SPECIALTY_LABELS: Record<EmployeeSpecialty, string> = {
  aseo: "Aseo",
  mantenimiento: "Mantenimiento",
  limpieza: "Limpieza",
  jardineria: "Jardinería",
  plomeria: "Plomería",
  locativo_varios: "Locativos varios",
  otro: "Otro",
};

export const PAYROLL_TYPE_LABELS: Record<PayrollEventType, string> = {
  ausencia_injustificada: "Ausencia injustificada",
  incapacidad: "Incapacidad (EPS/ARL)",
  permiso_remunerado: "Permiso remunerado",
  permiso_no_remunerado: "Permiso no remunerado",
  vacaciones: "Vacaciones",
  tardanza: "Tardanza",
  horas_extra: "Horas extra",
};

export const PAYROLL_STATUS_LABELS: Record<PayrollEventStatus, string> = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
};

export const DAYS_OF_WEEK = [
  { value: "lun", label: "Lun" },
  { value: "mar", label: "Mar" },
  { value: "mie", label: "Mié" },
  { value: "jue", label: "Jue" },
  { value: "vie", label: "Vie" },
  { value: "sab", label: "Sáb" },
  { value: "dom", label: "Dom" },
] as const;

export const CAN_MANAGE_EMPLOYEES: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_CLIENTS: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_ASSIGNMENTS: AppRole[] = ["admin", "director_operativo", "supervisor"];
export const CAN_REVIEW_PAYROLL: AppRole[] = ["admin", "coordinador_rrhh", "supervisor"];
export const CAN_MANAGE_USERS: AppRole[] = ["admin"];
export const STAFF_ROLES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh", "supervisor"];
