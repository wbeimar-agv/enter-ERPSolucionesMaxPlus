import { supabase } from "@/integrations/supabase/client";

function bogotaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

export interface AssignEmployeeClientParams {
  employeeId: string;
  /** Cliente destino; null o "" deja al empleado sin cliente fijo. */
  clientId: string | null;
  createdBy?: string | null;
  /** Fecha de inicio para una asignación nueva (por defecto hoy en Bogotá). */
  startDate?: string;
}

export interface AssignEmployeeClientResult {
  error: string | null;
  assignmentId: string | null;
}

/**
 * Asigna (o deja sin cliente) a un empleado usando la tabla `assignments`.
 * Es la lógica compartida entre el módulo de Empleados y la matriz de Turnos:
 * - Si el empleado ya tiene una asignación activa se actualiza su cliente.
 * - Si no tiene y se elige un cliente, se crea la asignación activa.
 * - Si se deja sin cliente, la asignación activa se finaliza (conserva histórico).
 * - Sincroniza el `client_id` del plan de trabajo del empleado.
 */
export async function assignEmployeeToClient({
  employeeId,
  clientId,
  createdBy = null,
  startDate,
}: AssignEmployeeClientParams): Promise<AssignEmployeeClientResult> {
  const normalizedClientId = clientId && clientId.trim() ? clientId : null;
  const today = startDate ?? bogotaToday();

  // Asignación activa más reciente (igual que en Turnos).
  const { data: current, error: currentError } = await supabase
    .from("assignments")
    .select("id")
    .eq("employee_id", employeeId)
    .eq("status", "activa")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (currentError) return { error: currentError.message, assignmentId: null };

  let assignmentId: string | null = current?.id ?? null;

  if (normalizedClientId) {
    if (current) {
      const { error } = await supabase
        .from("assignments")
        .update({ client_id: normalizedClientId })
        .eq("id", current.id);
      if (error) return { error: error.message, assignmentId: null };
    } else {
      const { data: inserted, error } = await supabase
        .from("assignments")
        .insert({
          employee_id: employeeId,
          client_id: normalizedClientId,
          start_date: today,
          status: "activa",
          service_type: "aseo",
          created_by: createdBy,
        })
        .select("id")
        .single();
      if (error) return { error: error.message, assignmentId: null };
      assignmentId = inserted?.id ?? null;
    }
  } else if (current) {
    // Dejar sin cliente: finalizar la asignación activa sin borrar el histórico.
    const { error } = await supabase
      .from("assignments")
      .update({ status: "finalizada", end_date: today })
      .eq("id", current.id);
    if (error) return { error: error.message, assignmentId: null };
    assignmentId = null;
  }

  // Sincronizar el client_id del plan de trabajo del empleado.
  const { error: wpError } = await supabase
    .from("work_plans")
    .update({ client_id: normalizedClientId })
    .eq("employee_id", employeeId);
  if (wpError) return { error: wpError.message, assignmentId };

  return { error: null, assignmentId };
}
