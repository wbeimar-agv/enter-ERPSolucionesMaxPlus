import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}

const NOVEDAD_TYPES = ["incapacidad", "permiso_remunerado", "permiso_no_remunerado", "vacaciones", "horas_extra"];

/** Portal del empleado (sin login): valida el token y devuelve los datos del empleado
 *  por pestaña. También permite crear novedades de nómina (quedan pendientes de RRHH). */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let payload: {
    portalToken?: string;
    action?: "init" | "create_novedad";
    // create_novedad
    type?: string;
    startDate?: string;
    endDate?: string | null;
    hours?: number | null;
    amount?: number | null;
    description?: string | null;
    supportUrl?: string | null;
  };
  try { payload = await req.json(); } catch { payload = {}; }
  const { portalToken, action = "init" } = payload;
  if (!portalToken) return json({ error: "Enlace inválido" }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // 1. Validar empleado.
  const { data: emp, error: empErr } = await supabase
    .from("employees")
    .select("id, company_id, full_name, document_id, photo_url, phone, email, address, birth_date, hire_date, base_salary, education_level, gender, job_position_id, status")
    .eq("portal_token", portalToken)
    .maybeSingle();
  if (empErr) return json({ error: "Error de validación" }, 500);
  if (!emp) return json({ error: "El enlace no es válido. Pide a tu supervisor un enlace nuevo." }, 400);
  if (emp.status !== "activo") return json({ error: "Tu acceso está inactivo. Contacta a recursos humanos." }, 400);

  // Cargo.
  let jobPositionName: string | null = null;
  if (emp.job_position_id) {
    const { data: jp } = await supabase.from("job_positions").select("name").eq("id", emp.job_position_id).maybeSingle();
    jobPositionName = jp?.name ?? null;
  }

  // === Acción: crear novedad de nómina (empleado autoservicio) ===
  if (action === "create_novedad") {
    const { type, startDate, endDate = null, hours = null, amount = null, description = null, supportUrl = null } = payload;
    if (!type || !NOVEDAD_TYPES.includes(type)) return json({ error: "Tipo de novedad inválido" }, 400);
    if (!startDate) return json({ error: "Indica la fecha de inicio" }, 400);
    const { data: nov, error: novErr } = await supabase.from("payroll_events").insert({
      employee_id: emp.id,
      company_id: emp.company_id,
      type,
      start_date: startDate,
      end_date: endDate,
      hours,
      amount,
      description,
      support_url: supportUrl,
      status: "pendiente",
    }).select("id").single();
    if (novErr) return json({ error: "No se pudo crear la novedad", detail: novErr.message }, 500);
    return json({ ok: true, novedadId: nov.id });
  }

  // === Acción: init — devolver todos los datos del portal ===
  const [novedadesRes, workPlansRes, dotacionRes, memosRes, contractsRes, payLinesRes] = await Promise.all([
    supabase.from("payroll_events").select("id, type, start_date, end_date, hours, amount, description, status, support_url, created_at").eq("employee_id", emp.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("work_plans").select("id, recommendations, client_id, work_plan_activities(id, days_of_week, start_time, end_time, activities(name, description))").eq("employee_id", emp.id).eq("status", "activo"),
    supabase.from("uniform_deliveries").select("id, period_label, status, scheduled_date, delivered_date, items_description").eq("employee_id", emp.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("memos").select("id, subject, issued_at, status, body").eq("employee_id", emp.id).order("issued_at", { ascending: false }).limit(20),
    supabase.from("employee_contracts").select("id, contract_number, start_date, end_date, status, position_title, is_indefinite").eq("employee_id", emp.id).order("start_date", { ascending: false }).limit(10),
    supabase.from("payroll_run_lines").select("id, run_id, net_total, gross_total, worked_days, ordinary_hours, ordinary_pay, extra_diurna_hours, extra_diurna_pay, extra_nocturna_hours, extra_nocturna_pay, recargo_nocturno_hours, recargo_nocturno_pay, dominical_festivo_hours, dominical_festivo_pay, health_deduction, pension_deduction, transport_allowance, novedades_bonuses, novedades_deductions, detail").eq("employee_id", emp.id).order("created_at", { ascending: false }),
  ]);

  // Periodos de pago (payroll_runs) para las colillas.
  const runIds = (payLinesRes.data ?? []).map((l: { run_id: string }) => l.run_id);
  let runs: { id: string; pay_period: string; month: number; year: number; status: string }[] = [];
  if (runIds.length > 0) {
    const { data: runsData } = await supabase.from("payroll_runs").select("id, pay_period, month, year, status").in("id", runIds);
    runs = (runsData ?? []) as typeof runs;
  }
  const runsMap = new Map(runs.map((r) => [r.id, r]));
  const colillas = (payLinesRes.data ?? []).map((l: Record<string, unknown>) => ({
    lineId: l.id,
    runId: l.run_id,
    period: runsMap.get(l.run_id as string)?.pay_period ?? "—",
    month: runsMap.get(l.run_id as string)?.month ?? null,
    year: runsMap.get(l.run_id as string)?.year ?? null,
    netTotal: l.net_total,
    grossTotal: l.gross_total,
    workedDays: l.worked_days,
    detail: l.detail,
  }));

  return json({
    empleado: {
      nombre: emp.full_name,
      cedula: emp.document_id,
      foto: emp.photo_url,
      telefono: emp.phone,
      correo: emp.email,
      direccion: emp.address,
      fechaNacimiento: emp.birth_date,
      fechaIngreso: emp.hire_date,
      salarioBase: emp.base_salary,
      nivelEducativo: emp.education_level,
      cargo: jobPositionName,
    },
    novedades: novedadesRes.data ?? [],
    planTrabajo: workPlansRes.data ?? [],
    dotacion: dotacionRes.data ?? [],
    memorandos: memosRes.data ?? [],
    contratos: contractsRes.data ?? [],
    colillas,
  });
});
