import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function bogotaToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function bogotaClock(): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}

interface SiteRow {
  id: string;
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}
interface EntryRow {
  id: string;
  day: string;
  site_id: string | null;
  attendance_status: string;
  schedule: { employee_id: string };
  shift_types: { name: string; start_time: string | null; end_time: string | null; crosses_midnight: boolean } | null;
  employees: { full_name: string; photo_url: string | null } | null;
}

/** Portal del cliente (solo lectura): valida el token y devuelve las sedes del cliente
 *  con el estado de asistencia de hoy. Un cliente solo ve sus propias sedes y empleados. */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let payload: { portalToken?: string; date?: string };
  try { payload = await req.json(); } catch { payload = {}; }
  const { portalToken, date } = payload;
  if (!portalToken) return json({ error: "Enlace inválido" }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // 1. Validar cliente por su token de portal.
  const { data: client, error: cErr } = await supabase
    .from("clients")
    .select("id, company_id, name, contact_name, contact_email, photo_url, status")
    .eq("portal_token", portalToken)
    .maybeSingle();
  if (cErr) return json({ error: "Error de validación" }, 500);
  if (!client) return json({ error: "El enlace del portal no es válido. Solicita un enlace nuevo a tu proveedor." }, 400);

  const targetDate = date ?? bogotaToday();
  const yesterday = addDaysIso(targetDate, -1);

  // 2. Sedes del cliente (solo las activas).
  const { data: sitesRaw } = await supabase
    .from("client_sites")
    .select("id, name, address, latitude, longitude")
    .eq("client_id", client.id)
    .eq("active", true)
    .order("name");
  const sites = (sitesRaw ?? []) as SiteRow[];
  const siteIds = sites.map((s) => s.id);

  // 3. Turnos de hoy (y ayer por cruza-medianoche) en las sedes del cliente.
  let entries: EntryRow[] = [];
  if (siteIds.length > 0) {
    const { data: entriesRaw } = await supabase
      .from("monthly_shift_entries")
      .select(
        "id, day, site_id, attendance_status, schedule:monthly_shift_schedules!inner(employee_id), shift_types(name, start_time, end_time, crosses_midnight), employees(full_name, photo_url)"
      )
      .in("site_id", siteIds)
      .in("day", [targetDate, yesterday]);
    entries = (entriesRaw ?? []) as unknown as EntryRow[];
  }

  // 4. Marcaciones de hoy para esos empleados.
  const empIds = Array.from(new Set(entries.map((e) => e.schedule.employee_id)));
  let records: { employee_id: string; type: string; marked_at: string; result: string }[] = [];
  if (empIds.length > 0) {
    const since = new Date(`${yesterday}T00:00:00-05:00`).toISOString();
    const until = new Date(`${addDaysIso(targetDate, 1)}T23:59:59-05:00`).toISOString();
    const { data: recsRaw } = await supabase
      .from("attendance_records")
      .select("employee_id, type, marked_at, result")
      .in("employee_id", empIds)
      .gte("marked_at", since)
      .lte("marked_at", until)
      .order("marked_at");
    records = (recsRaw ?? []) as typeof records;
  }
  const empIngreso = new Set(records.filter((r) => r.type === "ingreso").map((r) => r.employee_id));
  const empSalida = new Set(records.filter((r) => r.type === "salida").map((r) => r.employee_id));
  const ingresoTime = new Map(records.filter((r) => r.type === "ingreso").map((r) => [r.employee_id, r.marked_at]));
  const salidaTime = new Map(records.filter((r) => r.type === "salida").map((r) => [r.employee_id, r.marked_at]));

  // 5. Consolidar por sede.
  const bySite = sites.map((s) => {
    const se = entries.filter((e) => e.site_id === s.id);
    const personal = se.map((e) => ({
      nombre: e.employees?.full_name ?? "—",
      foto: e.employees?.photo_url ?? null,
      turno: e.shift_types?.name ?? "—",
      inicio: e.shift_types?.start_time ?? null,
      fin: e.shift_types?.end_time ?? null,
      ingreso: ingresoTime.get(e.schedule.employee_id) ?? null,
      salida: salidaTime.get(e.schedule.employee_id) ?? null,
      estado: e.attendance_status,
    }));
    const programados = personal.length;
    const ingresaron = personal.filter((p) => p.ingreso).length;
    const cumplieron = personal.filter((p) => p.ingreso && p.salida).length;
    const ausentes = programados - ingresaron;
    let status: "ok" | "warning" | "alert" | "idle" = "idle";
    if (programados > 0) {
      if (ausentes === 0) status = "ok";
      else if (ausentes <= Math.ceil(programados * 0.3)) status = "warning";
      else status = "alert";
    }
    return { id: s.id, nombre: s.name, direccion: s.address, programados, ingresaron, cumplieron, ausentes, status, personal };
  });

  // KPIs generales del cliente.
  const totalProgramados = bySite.reduce((a, s) => a + s.programados, 0);
  const totalIngresaron = bySite.reduce((a, s) => a + s.ingresaron, 0);
  const totalCumplieron = bySite.reduce((a, s) => a + s.cumplieron, 0);
  const efectividad = totalProgramados > 0 ? Math.round((totalCumplieron / totalProgramados) * 100) : 0;

  return json({
    cliente: {
      nombre: client.name,
      contacto: client.contact_name,
      correo: client.contact_email,
      logo: client.photo_url,
    },
    fecha: targetDate,
    bogotaTime: bogotaClock(),
    kpis: {
      sedes: sites.length,
      programados: totalProgramados,
      ingresaron: totalIngresaron,
      cumplieron: totalCumplieron,
      efectividad,
    },
    sedes: bySite,
  });
});
