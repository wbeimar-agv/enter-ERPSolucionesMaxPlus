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
    action?: "init" | "create_novedad" | "create_bitacora" | "get_turnos";
    // create_novedad
    type?: string;
    startDate?: string;
    endDate?: string | null;
    hours?: number | null;
    amount?: number | null;
    description?: string | null;
    supportUrl?: string | null;
    // create_bitacora
    evidenceUrl?: string | null;
    // get_turnos
    year?: number;
    month?: number;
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

  // === Acción: crear bitácora (empleado autoservicio) ===
  // Toma automáticamente el cliente donde está asignado y el tipo de bitácora
  // asociado a su cargo. Solo requiere una foto (evidencia) y un texto.
  if (action === "create_bitacora") {
    const { description = null, evidenceUrl = null } = payload;
    if (!description || !description.trim()) return json({ error: "Describe la novedad de la bitácora" }, 400);
    // Cliente asignado (asignación activa más reciente).
    const { data: assign } = await supabase
      .from("assignments")
      .select("id, client_id, clients(name)")
      .eq("employee_id", emp.id)
      .eq("status", "activa")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!assign) return json({ error: "No tienes un cliente asignado actualmente." }, 400);
    // Tipo de bitácora: primero el asociado al cargo del empleado, luego cualquiera activo de la empresa.
    let logbookTypeId: string | null = null;
    if (emp.job_position_id) {
      const { data: jpType } = await supabase
        .from("logbook_types")
        .select("id")
        .eq("company_id", emp.company_id)
        .eq("registrant_job_position_id", emp.job_position_id)
        .eq("status", "activo")
        .limit(1)
        .maybeSingle();
      logbookTypeId = jpType?.id ?? null;
    }
    if (!logbookTypeId) {
      const { data: anyType } = await supabase
        .from("logbook_types")
        .select("id")
        .eq("company_id", emp.company_id)
        .eq("status", "activo")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      logbookTypeId = anyType?.id ?? null;
    }
    if (!logbookTypeId) return json({ error: "No hay tipo de bitácora configurado para tu cargo." }, 400);
    const { data: bit, error: bitErr } = await supabase.from("logbook_entries").insert({
      employee_id: emp.id,
      client_id: assign.client_id,
      company_id: emp.company_id,
      logbook_type_id: logbookTypeId,
      description: description.trim(),
      evidence_before_url: evidenceUrl,
      evidence_before_type: evidenceUrl ? "foto" : null,
      title: `${emp.full_name} · ${jobPositionName ?? "—"}`,
      status: "pendiente",
      reported_at: new Date().toISOString(),
    }).select("id").single();
    if (bitErr) return json({ error: "No se pudo registrar la bitácora", detail: bitErr.message }, 500);
    return json({ ok: true, bitacoraId: bit.id });
  }

  // === Acción: get_turnos — devolver el cuadro de turnos de un mes/año ===
  if (action === "get_turnos") {
    const year = Number(payload.year);
    const month = Number(payload.month);
    if (!year || !month || month < 1 || month > 12) return json({ error: "Mes o año inválido" }, 400);
    const { data: schedule } = await supabase
      .from("monthly_shift_schedules")
      .select("id")
      .eq("employee_id", emp.id)
      .eq("year", year)
      .eq("month", month)
      .maybeSingle();
    if (!schedule) return json({ entries: [] });
    const { data: entriesData } = await supabase
      .from("monthly_shift_entries")
      .select("day, shift_types(code, name, start_time, end_time), client_sites(name)")
      .eq("schedule_id", schedule.id)
      .order("day", { ascending: true });
    const entries = ((entriesData ?? []) as Array<Record<string, unknown>>).map((e) => ({
      day: e.day as string,
      shiftCode: (e.shift_types as { code: string | null } | null)?.code ?? null,
      shiftName: (e.shift_types as { name: string | null } | null)?.name ?? null,
      startTime: (e.shift_types as { start_time: string | null } | null)?.start_time ?? null,
      endTime: (e.shift_types as { end_time: string | null } | null)?.end_time ?? null,
      siteName: (e.client_sites as { name: string | null } | null)?.name ?? null,
    }));
    return json({ entries });
  }

  // === Acción: init — devolver todos los datos del portal ===
  const [novedadesRes, workPlansRes, dotacionRes, memosRes, contractsRes, payLinesRes, shiftRes, recsRes, assignRes, bitacorasRes] = await Promise.all([
    supabase.from("payroll_events").select("id, type, start_date, end_date, hours, amount, description, status, support_url, created_at").eq("employee_id", emp.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("work_plans").select("id, recommendations, client_id, work_plan_activities(id, days_of_week, start_time, end_time, activities(name, description))").eq("employee_id", emp.id).eq("status", "activo"),
    supabase.from("uniform_deliveries").select("id, period_label, status, scheduled_date, delivered_date, items_description, quantity, signed_by_name, signed_at").eq("employee_id", emp.id).order("created_at", { ascending: false }).limit(20),
    supabase.from("memos").select("id, subject, issued_at, status, body").eq("employee_id", emp.id).order("issued_at", { ascending: false }).limit(20),
    supabase.from("employee_contracts").select("id, contract_number, start_date, end_date, status, position_title, is_indefinite, uploaded_pdf_url, uploaded_pdf_name").eq("employee_id", emp.id).order("start_date", { ascending: false }).limit(10),
    supabase.from("payroll_run_lines").select("id, run_id, net_total, gross_total, worked_days, ordinary_hours, ordinary_pay, extra_diurna_hours, extra_diurna_pay, extra_nocturna_hours, extra_nocturna_pay, recargo_nocturno_hours, recargo_nocturno_pay, dominical_festivo_hours, dominical_festivo_pay, health_deduction, pension_deduction, transport_allowance, novedades_bonuses, novedades_deductions, detail").eq("employee_id", emp.id).order("created_at", { ascending: false }),
    // Turnos de los últimos 30 días (para marcaciones).
    supabase.from("monthly_shift_entries").select("id, day, site_id, attendance_status, shift_types(name, start_time, end_time, crosses_midnight, entry_tolerance_minutes, exit_window_minutes), client_sites(name), schedule:monthly_shift_schedules!inner(employee_id)").eq("schedule.employee_id", emp.id).gte("day", new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)).order("day", { ascending: false }).limit(60),
    // Marcaciones de los últimos 30 días.
    supabase.from("attendance_records").select("id, type, marked_at, result, result_reason, site_id, client_sites(name)").eq("employee_id", emp.id).gte("marked_at", new Date(Date.now() - 30 * 86400000).toISOString()).order("marked_at", { ascending: false }),
    // Cliente asignado (asignación activa más reciente) para bitácora del portal.
    supabase.from("assignments").select("client_id, clients(name)").eq("employee_id", emp.id).eq("status", "activa").order("created_at", { ascending: false }).limit(1),
    // Bitácoras registradas por el empleado desde el portal.
    supabase.from("logbook_entries").select("id, title, description, status, evidence_before_url, reported_at, clients(name), logbook_types(name)").eq("employee_id", emp.id).order("reported_at", { ascending: false }).limit(30),
  ]);

  // Consolidar marcaciones por turno con indicadores.
  const shifts = (shiftRes.data ?? []) as unknown as Array<{
    id: string; day: string; attendance_status: string; site_id: string | null;
    shift_types: { name: string; start_time: string | null; end_time: string | null; crosses_midnight: boolean; entry_tolerance_minutes: number; exit_window_minutes: number } | null;
    client_sites: { name: string } | null;
  }>;
  const records = (recsRes.data ?? []) as unknown as Array<{ id: string; type: string; marked_at: string; result: string; result_reason: string | null; site_id: string | null; client_sites: { name: string } | null }>;

  function addDaysIso(iso: string, n: number): string {
    const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function minutesBetween(a: Date, b: Date): number { return Math.round((b.getTime() - a.getTime()) / 60000); }

  const marcaciones = shifts.map((s) => {
    const st = s.shift_types;
    const start = st?.start_time ? new Date(`${s.day}T${st.start_time}-05:00`) : null;
    let end: Date | null = null;
    if (st?.end_time) {
      let endDay = s.day;
      if (st.crosses_midnight || st.end_time <= (st.start_time ?? "")) endDay = addDaysIso(s.day, 1);
      end = new Date(`${endDay}T${st.end_time}-05:00`);
    }
    const winStart = start ? new Date(start.getTime() - 2 * 3600000) : null;
    const winEnd = end ? new Date(end.getTime() + 6 * 3600000) : null;
    const shiftRecs = records.filter((r) => {
      const t = new Date(r.marked_at).getTime();
      return winStart && winEnd ? t >= winStart.getTime() && t <= winEnd.getTime() : false;
    });
    const ingreso = shiftRecs.find((r) => r.type === "ingreso");
    const salida = shiftRecs.find((r) => r.type === "salida");

    // Indicadores.
    let indicador = "cumplido";
    let detalle = "";
    if (!ingreso) { indicador = "no_marcado"; detalle = "No registró ingreso"; }
    else if (start) {
      const tardanzaMin = minutesBetween(start, new Date(ingreso.marked_at));
      const tol = st?.entry_tolerance_minutes ?? 10;
      if (tardanzaMin > tol) { indicador = "tardanza"; detalle = `${tardanzaMin} min tarde`; }
    }
    if (ingreso && salida && end) {
      const diffEnd = minutesBetween(end, new Date(salida.marked_at));
      if (diffEnd > (st?.exit_window_minutes ?? 15)) { indicador = "salida_temprano"; detalle = `${Math.abs(diffEnd)} min antes`; }
    } else if (ingreso && !salida) {
      // turno ya debió terminar sin salida
      if (end && new Date() > new Date(end.getTime() + (st?.exit_window_minutes ?? 15) * 60000)) { indicador = "salida_no_marcada"; detalle = "No registró salida"; }
    }

    return {
      day: s.day,
      sede: s.client_sites?.name ?? "—",
      turno: st?.name ?? "—",
      inicio: st?.start_time ?? null,
      fin: st?.end_time ?? null,
      ingreso: ingreso?.marked_at ?? null,
      salida: salida?.marked_at ?? null,
      estado: s.attendance_status,
      indicador,
      detalle,
    };
  });

  // KPIs de marcaciones.
  const marcKpis = {
    total: marcaciones.length,
    tardanzas: marcaciones.filter((m) => m.indicador === "tardanza").length,
    noMarcados: marcaciones.filter((m) => m.indicador === "no_marcado").length,
    salidasTemprano: marcaciones.filter((m) => m.indicador === "salida_temprano").length,
    salidasNoMarcadas: marcaciones.filter((m) => m.indicador === "salida_no_marcada").length,
    cumplidos: marcaciones.filter((m) => m.indicador === "cumplido").length,
  };

  // Periodos de pago (payroll_runs) para las colillas.
  const runIds = (payLinesRes.data ?? []).map((l: { run_id: string }) => l.run_id);
  let runs: { id: string; pay_period: string; month: number; year: number; status: string }[] = [];
  if (runIds.length > 0) {
    const { data: runsData } = await supabase.from("payroll_runs").select("id, pay_period, month, year, status").in("id", runIds);
    runs = (runsData ?? []) as typeof runs;
  }
  const runsMap = new Map(runs.map((r) => [r.id, r]));
  const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
  const colillas = (payLinesRes.data ?? []).map((l: Record<string, unknown>) => {
    const run = runsMap.get(l.run_id as string);
    // Determinar quincena desde pay_period (formatos comunes: "...q1", "-1", "primera", etc.).
    const pp = (run?.pay_period ?? "").toLowerCase();
    let quincena = "";
    if (pp.includes("q1") || pp.includes("primera") || pp.includes("-1") || pp.includes("1") || pp.includes("quincena 1") || pp.includes("primer")) quincena = "Primera quincena";
    else if (pp.includes("q2") || pp.includes("segunda") || pp.includes("-2") || pp.includes("2") || pp.includes("quincena 2") || pp.includes("segund")) quincena = "Segunda quincena";
    else quincena = run?.pay_period ?? "—";
    const mes = run?.month ? MONTHS[run.month - 1] ?? String(run.month) : "—";
    return {
      lineId: l.id,
      runId: l.run_id,
      period: run?.pay_period ?? "—",
      quincena,
      mes,
      year: run?.year ?? null,
      month: run?.month ?? null,
      netTotal: l.net_total,
      grossTotal: l.gross_total,
      workedDays: l.worked_days,
      detail: l.detail,
    };
  });

  // Bitácora: cliente asignado + bitácoras registradas por el empleado.
  const assignRow = ((assignRes.data ?? []) as Array<{ client_id: string; clients: { name: string } | null }>)[0];
  const bitacoraClient = assignRow ? { id: assignRow.client_id, name: assignRow.clients?.name ?? null } : null;
  const bitacoras = ((bitacorasRes.data ?? []) as Array<{ id: string; title: string | null; description: string | null; status: string; evidence_before_url: string | null; reported_at: string; clients: { name: string } | null; logbook_types: { name: string } | null }>).map((b) => ({
    id: b.id,
    title: b.title,
    description: b.description,
    status: b.status,
    evidenceUrl: b.evidence_before_url,
    reportedAt: b.reported_at,
    clientName: b.clients?.name ?? null,
    typeName: b.logbook_types?.name ?? null,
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
    marcaciones,
    marcKpis,
    bitacoraClient,
    bitacoras,
  });
});
