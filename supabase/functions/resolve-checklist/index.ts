import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

async function sha256hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function bogotaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function weekdayEs(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  return ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"][d.getDay()];
}

interface WorkPlanActivity {
  id: string;
  days_of_week: string[];
  start_time: string | null;
  end_time: string | null;
  activities: { name: string; description: string | null; instructions_pdf_url: string | null } | null;
}
interface EntryRow {
  id: string;
  day: string;
  site_id: string | null;
  shift_types: { start_time: string | null; end_time: string | null; crosses_midnight: boolean } | null;
  schedule: { employee_id: string };
  client_sites: { latitude: number | null; longitude: number | null; geofence_radius_m: number } | null;
}

/** Resuelve el checklist de actividades del turno (plan de trabajo) y permite marcarlas. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let payload: {
    signedToken?: string;
    deviceToken?: string;
    action?: "resolve" | "complete";
    activityId?: string;
    activityName?: string;
    shiftEntryId?: string;
    photoUrl?: string | null;
    notes?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  };
  try { payload = await req.json(); } catch { return json({ error: "Cuerpo inválido" }, 400); }
  const { signedToken, deviceToken, action = "resolve" } = payload;
  if (!signedToken || !deviceToken) return json({ error: "Faltan parámetros" }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Validar sede.
  const { data: cp } = await supabase
    .from("attendance_checkpoints")
    .select("id, company_id, site_id, client_sites(latitude, longitude, geofence_radius_m)")
    .or(`signed_token.eq.${signedToken},qr_token.eq.${signedToken}`).eq("status", "activo").maybeSingle();
  if (!cp) return json({ error: "QR inválido" }, 400);

  // Validar dispositivo.
  const hash = await sha256hex(deviceToken);
  const { data: device } = await supabase
    .from("employee_devices").select("id, employee_id, company_id").eq("device_token_hash", hash).eq("active", true).maybeSingle();
  if (!device || device.company_id !== cp.company_id) return json({ error: "Dispositivo inválido" }, 400);

  // Encontrar turno activo.
  const today = bogotaToday();
  const yesterday = addDaysIso(today, -1);
  const { data: entriesRaw } = await supabase
    .from("monthly_shift_entries")
    .select("id, day, site_id, shift_types(start_time, end_time, crosses_midnight), schedule:monthly_shift_schedules!inner(employee_id), client_sites(latitude, longitude, geofence_radius_m)")
    .eq("schedule.employee_id", device.employee_id).in("day", [today, yesterday]);
  const entries = (entriesRaw ?? []) as unknown as EntryRow[];
  const now = new Date();
  let activeEntry: EntryRow | null = null;
  for (const e of entries) {
    if (!e.shift_types?.start_time) continue;
    const s = new Date(`${e.day}T${e.shift_types.start_time}-05:00`);
    let endDay = e.day;
    if (e.shift_types.crosses_midnight || (e.shift_types.end_time && e.shift_types.start_time && e.shift_types.end_time <= e.shift_types.start_time)) endDay = addDaysIso(e.day, 1);
    const en = new Date(`${endDay}T${e.shift_types.end_time ?? "00:00:00"}-05:00`);
    if (now >= s && now <= new Date(en.getTime() + 6 * 3600000)) { activeEntry = e; break; }
  }

  if (!activeEntry) {
    return json({ error: "No tienes un turno activo ahora para registrar el checklist." }, 400);
  }

  // Plan de trabajo del empleado (con cliente de la sede si aplica).
  const { data: emp } = await supabase.from("employees").select("job_position_id").eq("id", device.employee_id).maybeSingle();
  // Buscar planes del empleado; preferimos el que coincida con el job_position/cliente de la sede.
  const wpQuery = supabase.from("work_plans").select("id, client_id, job_position_id").eq("employee_id", device.employee_id).eq("status", "activo");
  const { data: plansRaw } = await wpQuery;
  const plans = (plansRaw ?? []) as { id: string; client_id: string | null; job_position_id: string | null }[];
  const planId: string | null = plans.length > 0 ? plans[0].id : null;

  // Día de la semana para filtrar actividades.
  const wd = weekdayEs(activeEntry.day);

  // Actividades del plan de trabajo para hoy.
  let activities: WorkPlanActivity[] = [];
  if (planId) {
    const { data: actsRaw } = await supabase
      .from("work_plan_activities")
      .select("id, days_of_week, start_time, end_time, activities(name, description, instructions_pdf_url)")
      .eq("work_plan_id", planId);
    activities = ((actsRaw ?? []) as unknown as WorkPlanActivity[]).filter((a) =>
      !a.days_of_week || a.days_of_week.length === 0 || a.days_of_week.includes(wd)
    );
  }

  // Completions ya registradas para el turno.
  const { data: existing } = await supabase
    .from("shift_checklist_completions")
    .select("id, work_plan_activity_id, activity_name, status, completed_at, photo_url, notes")
    .eq("shift_entry_id", activeEntry.id)
    .eq("employee_id", device.employee_id);
  const completions = existing ?? [];

  // Si action=complete: marcar una actividad.
  if (action === "complete") {
    const { activityId, activityName, photoUrl = null, notes = null, latitude = null, longitude = null } = payload;
    if (!activityName) return json({ error: "Falta nombre de actividad" }, 400);

    // Geocerca.
    let inside: boolean | null = null;
    const site = activeEntry.client_sites;
    if (site && site.latitude != null && site.longitude != null && latitude != null && longitude != null) {
      const dist = haversineMeters(site.latitude, site.longitude, latitude, longitude);
      inside = dist <= (site.geofence_radius_m ?? 100);
    }

    // ¿Ya existe para esa actividad+turno? Upsert.
    const existingRow = completions.find((c) => c.work_plan_activity_id === activityId && c.work_plan_activity_id != null);
    if (existingRow) {
      const { error } = await supabase
        .from("shift_checklist_completions")
        .update({ status: "completado", completed_at: new Date().toISOString(), photo_url: photoUrl, notes, lat: latitude, lng: longitude, inside_geofence: inside })
        .eq("id", existingRow.id);
      if (error) return json({ error: "No se pudo actualizar" }, 500);
    } else {
      const { error } = await supabase.from("shift_checklist_completions").insert({
        employee_id: device.employee_id,
        shift_entry_id: activeEntry.id,
        work_plan_activity_id: activityId ?? null,
        activity_name: activityName,
        status: "completado",
        completed_at: new Date().toISOString(),
        photo_url: photoUrl,
        notes,
        lat: latitude,
        lng: longitude,
        inside_geofence: inside,
      });
      if (error) return json({ error: "No se pudo registrar" }, 500);
    }
  }

  // Construir el checklist consolidado.
  const items = activities.map((a) => {
    const comp = completions.find((c) => c.work_plan_activity_id === a.id);
    return {
      activityId: a.id,
      name: a.activities?.name ?? "Actividad",
      description: a.activities?.description ?? null,
      instructionsUrl: a.activities?.instructions_pdf_url ?? null,
      startTime: a.start_time,
      endTime: a.end_time,
      status: comp?.status ?? "pendiente",
      completedAt: comp?.completed_at ?? null,
      photoUrl: comp?.photo_url ?? null,
    };
  });

  const total = items.length;
  const done = items.filter((i) => i.status === "completado").length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return json({
    ok: true,
    shiftEntryId: activeEntry.id,
    planId,
    items,
    total,
    done,
    pct,
  });
});
