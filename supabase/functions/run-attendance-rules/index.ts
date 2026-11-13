import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function bogotaParts(d = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  });
  const parts = fmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = Number(get("hour")) % 24;
  return {
    dateIso: `${get("year")}-${get("month")}-${get("day")}`,
    timeStr: `${String(hour).padStart(2, "0")}:${get("minute")}`,
  };
}
function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function minutesBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

/** Cliente con la sesión del usuario que invoca (RLS aplica; scope por empresa). */
function userClient(req: Request) {
  const authHeader = req.headers.get("Authorization") ?? "";
  const anonKey = req.headers.get("apikey") ?? "";
  return createClient(SUPABASE_URL, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: authHeader } },
  });
}

interface ShiftType {
  start_time: string | null; end_time: string | null; crosses_midnight: boolean;
  entry_tolerance_minutes: number; no_arrival_after_minutes: number; exit_window_minutes: number;
}
interface Entry {
  id: string; day: string; site_id: string | null; attendance_status: string;
  employee_id: string;
  shift_types: ShiftType | null;
  schedule: { employee_id: string };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let payload: { date?: string };
  try { payload = await req.json(); } catch { payload = {}; }
  const targetDate = payload.date ?? bogotaParts().dateIso;
  const now = new Date();
  const yesterday = addDaysIso(targetDate, -1);

  const supabase = userClient(req);

  // Entradas del día objetivo y de ayer (cruza-medianoche).
  const { data: entriesRaw, error } = await supabase
    .from("monthly_shift_entries")
    .select(
      "id, day, site_id, attendance_status, shift_types(start_time, end_time, crosses_midnight, entry_tolerance_minutes, no_arrival_after_minutes, exit_window_minutes), schedule:monthly_shift_schedules!inner(employee_id)"
    )
    .in("day", [targetDate, yesterday]);
  if (error) return json({ error: "Error leyendo turnos", detail: error.message }, 500);

  const entries = (entriesRaw ?? []) as unknown as Entry[];
  const nowBogota = new Date(`${bogotaParts().dateIso}T${bogotaParts().timeStr}:00-05:00`);

  // Empleados excusados (vacaciones/incapacidad/permiso) para la fecha.
  const empIds = Array.from(new Set(entries.map((e) => e.schedule.employee_id)));
  const { data: events } = await supabase
    .from("payroll_events")
    .select("employee_id, type, start_date, end_date, status")
    .in("employee_id", empIds)
    .in("type", ["vacaciones", "incapacidad", "permiso_remunerado", "permiso_no_remunerado"])
    .in("status", ["aprobado", "pendiente"]);
  const excused = new Set<string>();
  for (const ev of events ?? []) {
    const start = ev.start_date ?? "";
    const end = ev.end_date ?? ev.start_date ?? "";
    if (targetDate >= start && targetDate <= end) excused.add(ev.employee_id);
  }

  const created: string[] = [];
  let noLlegada = 0, salidaNoMarcada = 0, ingresoNoMarcado = 0, excepciones = 0;

  for (const e of entries) {
    if (!e.shift_types) continue;
    const st = e.shift_types;
    const start = new Date(`${e.day}T${st.start_time ?? "00:00:00"}-05:00`);
    let endDay = e.day;
    if (st.crosses_midnight || (st.end_time && st.start_time && st.end_time <= st.start_time)) endDay = addDaysIso(e.day, 1);
    const end = new Date(`${endDay}T${st.end_time ?? "00:00:00"}-05:00`);

    // Empleado excusado → marcar excepción, sin novedad de falta.
    if (excused.has(e.schedule.employee_id)) {
      if (e.attendance_status === "PROGRAMADO") {
        await supabase.from("monthly_shift_entries").update({ attendance_status: "EXCEPCION" }).eq("id", e.id);
        excepciones++;
      }
      continue;
    }

    // Solo evaluar reglas si el turno ya inició (start + tolerancia < ahora) o ya debió terminar.
    const startPlusTol = new Date(start.getTime() + (st.entry_tolerance_minutes ?? 10) * 60000);
    if (nowBogota < startPlusTol) continue;

    // Registros del turno.
    const { data: recs } = await supabase
      .from("attendance_records")
      .select("id, type, marked_at, result")
      .eq("employee_id", e.schedule.employee_id)
      .gte("marked_at", new Date(start.getTime() - 2 * 3600000).toISOString())
      .lte("marked_at", new Date(end.getTime() + 12 * 3600000).toISOString());
    const records = recs ?? [];
    const ingreso = records.find((r) => r.type === "ingreso");
    const salida = records.find((r) => r.type === "salida");

    // Novedad existente para no duplicar.
    const { data: existNov } = await supabase
      .from("attendance_novelties")
      .select("type")
      .eq("shift_entry_id", e.id);

    const has = (t: string) => (existNov ?? []).some((n) => n.type === t);
    const insertNovedad = async (type: string, minutes: number | null, notes: string, status = "abierta") => {
      if (has(type)) return;
      const { error: ie } = await supabase.from("attendance_novelties").insert({
        shift_entry_id: e.id,
        employee_id: e.schedule.employee_id,
        type,
        minutes,
        status,
        notes,
      });
      if (!ie) { created.push(type); }
    };

    // 1. No llegada (> inicio + no_arrival_after_minutes sin ingreso).
    if (!ingreso && nowBogota > new Date(start.getTime() + (st.no_arrival_after_minutes ?? 60) * 60000)) {
      const lateMin = minutesBetween(start, nowBogota);
      await insertNovedad("no_llegada", lateMin, `No marcó ingreso ${lateMin} min después del inicio (${st.start_time}).`);
      await supabase.from("monthly_shift_entries").update({ attendance_status: "NO_LLEGÓ" }).eq("id", e.id);
      noLlegada++;
    }

    // 2. Salida sin ingreso.
    if (salida && !ingreso) {
      await insertNovedad("ingreso_no_marcado", null, "Marcó salida sin ingreso registrado.");
      ingresoNoMarcado++;
    }

    // 3. Ingreso sin salida (> fin + exit_window).
    if (ingreso && !salida && nowBogota > new Date(end.getTime() + (st.exit_window_minutes ?? 15) * 60000)) {
      const minPast = minutesBetween(end, nowBogota);
      await insertNovedad("salida_no_marcada", minPast, `No marcó salida ${minPast} min después del fin (${st.end_time}).`);
      salidaNoMarcada++;
    }
  }

  return json({
    ok: true,
    date: targetDate,
    evaluated: entries.length,
    excused: excepciones,
    noLlegada,
    salidaNoMarcada,
    ingresoNoMarcado,
    created,
    bogotaTime: bogotaParts().timeStr,
  });
});
