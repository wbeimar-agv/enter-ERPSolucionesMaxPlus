import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

async function sha256hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function bogotaDateIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Ping de ubicación cada 3 min mientras el turno está activo (flujo público). */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  let payload: { signedToken?: string; deviceToken?: string; latitude?: number; longitude?: number; accuracy?: number };
  try { payload = await req.json(); } catch { return json({ ok: false, error: "Cuerpo inválido" }); }
  const { signedToken, deviceToken, latitude, longitude, accuracy } = payload;
  if (!signedToken || !deviceToken || latitude == null || longitude == null) return json({ ok: false, error: "Faltan parámetros" });

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Validar sede.
  const { data: cp } = await supabase
    .from("attendance_checkpoints")
    .select("id, company_id, site_id, client_sites(id, latitude, longitude, geofence_radius_m)")
    .or(`signed_token.eq.${signedToken},qr_token.eq.${signedToken}`).eq("status", "activo").maybeSingle();
  if (!cp) return json({ ok: false, error: "QR inválido" });

  // Validar dispositivo.
  const hash = await sha256hex(deviceToken);
  const { data: device } = await supabase
    .from("employee_devices").select("id, employee_id, company_id").eq("device_token_hash", hash).eq("active", true).maybeSingle();
  if (!device || device.company_id !== cp.company_id) return json({ ok: false, error: "Dispositivo inválido" });

  // Encontrar turno activo (ingreso marcado, sin salida).
  const today = bogotaDateIso();
  const yesterday = addDaysIso(today, -1);
  const { data: entries } = await supabase
    .from("monthly_shift_entries")
    .select("id, day, site_id, shift_types(start_time, end_time, crosses_midnight), schedule:monthly_shift_schedules!inner(employee_id)")
    .eq("schedule.employee_id", device.employee_id).in("day", [today, yesterday]);

  const now = new Date();
  let activeEntryId: string | null = null;
  for (const e of (entries ?? []) as unknown as Array<{ id: string; day: string; shift_types: { start_time: string | null; end_time: string | null; crosses_midnight: boolean } | null; schedule: { employee_id: string } }>) {
    if (!e.shift_types?.start_time) continue;
    const s = new Date(`${e.day}T${e.shift_types.start_time}-05:00`);
    let endDay = e.day;
    if (e.shift_types.crosses_midnight || (e.shift_types.end_time && e.shift_types.start_time && e.shift_types.end_time <= e.shift_types.start_time)) endDay = addDaysIso(e.day, 1);
    const en = new Date(`${endDay}T${e.shift_types.end_time ?? "00:00:00"}-05:00`);
    if (now >= s && now <= new Date(en.getTime() + 6 * 3600000)) { activeEntryId = e.id; break; }
  }

  // Insertar ping (con idempotencia laxa: máximo un ping cada 60s por empleado).
  const since = new Date(Date.now() - 60 * 1000).toISOString();
  const { data: recent } = await supabase
    .from("attendance_pings").select("id").eq("employee_id", device.employee_id).gte("pinged_at", since).maybeSingle();
  if (recent) return json({ ok: true, deduped: true });

  const { error } = await supabase.from("attendance_pings").insert({
    employee_id: device.employee_id,
    shift_entry_id: activeEntryId,
    latitude,
    longitude,
    accuracy: accuracy ?? null,
  });
  if (error) return json({ ok: false, error: "No se pudo registrar el ping" });
  return json({ ok: true, shiftEntryId: activeEntryId });
});
