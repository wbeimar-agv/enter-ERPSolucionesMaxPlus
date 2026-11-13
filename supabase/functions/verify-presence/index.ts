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
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/** Confirmación pública de presencia (verificación aleatoria por WhatsApp/SMS). */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  let payload: { verificationToken?: string; latitude?: number; longitude?: number; accuracy?: number };
  try { payload = await req.json(); } catch { return json({ error: "Cuerpo inválido" }, 400); }
  const { verificationToken, latitude, longitude, accuracy } = payload;
  if (!verificationToken || latitude == null || longitude == null) return json({ error: "Faltan parámetros" }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const hash = await sha256hex(verificationToken);
  const { data: check, error } = await supabase
    .from("presence_checks")
    .select("id, employee_id, company_id, status, expires_at, shift_entry_id, created_at")
    .eq("token_hash", hash)
    .maybeSingle();
  if (error) return json({ error: "Error de validación" }, 500);
  if (!check) return json({ error: "Enlace de verificación inválido." }, 400);
  if (check.status === "confirmada") return json({ ok: true, already: true });
  if (new Date(check.expires_at) < new Date()) return json({ error: "El enlace ya expiró. Avisa a tu supervisor." }, 400);

  // Geocerca de la sede del turno (si aplica).
  let inside: boolean | null = null;
  const { data: entry } = await supabase
    .from("monthly_shift_entries")
    .select("site_id, client_sites(latitude, longitude, geofence_radius_m)")
    .eq("id", check.shift_entry_id)
    .maybeSingle();
  const site = (entry as { client_sites: { latitude: number | null; longitude: number | null; geofence_radius_m: number } | null } | null)?.client_sites;
  if (site && site.latitude != null && site.longitude != null) {
    const dist = haversineMeters(site.latitude, site.longitude, latitude, longitude);
    inside = dist <= (site.geofence_radius_m ?? 100);
  }

  const { error: updErr } = await supabase
    .from("presence_checks")
    .update({ status: "confirmada", responded_at: new Date().toISOString(), latitude, longitude, inside_geofence: inside })
    .eq("id", check.id);
  if (updErr) return json({ error: "No se pudo confirmar" }, 500);

  return json({ ok: true, insideGeofence: inside });
});
