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
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function bogotaParts(d = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hour = Number(get("hour")) % 24;
  return {
    dateIso: `${get("year")}-${get("month")}-${get("day")}`,
    timeStr: `${String(hour).padStart(2, "0")}:${get("minute")}`,
  };
}
function bogotaNow(): Date {
  const p = bogotaParts();
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
  const parts = fmt.formatToParts(new Date());
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? "00";
  const h = Number(get("hour")) % 24;
  return new Date(`${p.dateIso}T${String(h).padStart(2, "0")}:${get("minute")}:${get("second")}-05:00`);
}
function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function minutesBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 60000);
}
function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

interface ShiftType {
  id: string; name: string;
  start_time: string | null; end_time: string | null; crosses_midnight: boolean;
  early_arrival_minutes: number; entry_tolerance_minutes: number; no_arrival_after_minutes: number;
  exit_window_minutes: number; requires_handover: boolean;
  lunch_break_minutes: number; lunch_deducts_hours: boolean;
}
interface ShiftEntry {
  id: string; day: string; site_id: string | null; attendance_status: string;
  shift_types: ShiftType | null;
  client_sites: { id: string; name: string; latitude: number | null; longitude: number | null; geofence_radius_m: number; requires_selfie: boolean } | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
  let payload: {
    signedToken?: string;
    deviceToken?: string;
    planBCedula?: string;
    type?: string;
    latitude?: number | null;
    longitude?: number | null;
    accuracy?: number | null;
    selfieUrl?: string | null;
    idempotencyKey?: string;
    exitReason?: string | null;
    exitReasonNotes?: string | null;
  };
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "Cuerpo inválido" });
  }
  const {
    signedToken, deviceToken, planBCedula, type: requestedType,
    latitude = null, longitude = null, accuracy = null,
    selfieUrl = null, idempotencyKey,
    exitReason = null, exitReasonNotes = null,
  } = payload;

  if (!signedToken || !requestedType || !idempotencyKey) return json({ ok: false, error: "Faltan parámetros" });
  // "auto" solo se permite en Plan B (cédula): el servidor decide ingreso/salida por secuencia.
  const autoType = requestedType === "auto" && !!planBCedula;
  if (!autoType && requestedType !== "ingreso" && requestedType !== "salida") {
    return json({ ok: false, error: "Tipo de marcación inválido" });
  }
  let type: string = requestedType;
  if (!deviceToken && !planBCedula) return json({ ok: false, error: "Se requiere dispositivo o cédula (Plan B)" });

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // 1. Validar sede.
  const { data: checkpoint } = await supabase
    .from("attendance_checkpoints")
    .select("id, client_id, company_id, site_id, name, client_sites(id, name, latitude, longitude, geofence_radius_m, requires_selfie, address, active)")
    .or(`signed_token.eq.${signedToken},qr_token.eq.${signedToken}`)
    .eq("status", "activo")
    .maybeSingle();
  if (!checkpoint) return json({ ok: false, error: "QR no válido o revocado" });
  const site = (checkpoint.client_sites as ShiftEntry["client_sites"] | null) ?? null;
  if (site && site.active === false) return json({ ok: false, error: "Sede inactiva" });

  const companyId = checkpoint.company_id;
  const clientId = checkpoint.client_id;
  const siteId = site?.id ?? checkpoint.site_id ?? null;

  // 2. Resolver empleado (dispositivo o cédula Plan B).
  let employeeId: string;
  let deviceId: string | null = null;
  let method = "dispositivo_registrado";
  let isPlanB = false;

  if (planBCedula) {
    const { data: emp } = await supabase
      .from("employees")
      .select("id, company_id")
      .eq("company_id", companyId)
      .eq("document_id", planBCedula.trim())
      .maybeSingle();
    if (!emp) return json({ ok: false, error: "Cédula no encontrada en esta empresa" });
    employeeId = emp.id;
    method = "plan_b_cedula";
    isPlanB = true;
  } else {
    const deviceHash = await sha256hex(deviceToken!);
    const { data: device } = await supabase
      .from("employee_devices")
      .select("id, employee_id, company_id")
      .eq("device_token_hash", deviceHash)
      .eq("active", true)
      .maybeSingle();
    if (!device) return json({ ok: false, error: "Dispositivo no registrado" });
    if (device.company_id !== companyId) return json({ ok: false, error: "QR no corresponde a tu empresa" });
    employeeId = device.employee_id;
    deviceId = device.id;
  }

  // 3. Idempotencia: si ya existe una marcación con esa clave, devolverla.
  const { data: existing } = await supabase
    .from("attendance_records")
    .select("id, type, result, result_reason, marked_at")
    .eq("idempotency_key", idempotencyKey)
    .eq("employee_id", employeeId)
    .maybeSingle();
  if (existing) return json({ ok: true, duplicate: true, record: existing });

  // 4. Buscar el turno activo (mismo cálculo que resolve).
  const now = bogotaNow();
  const todayIso = bogotaParts().dateIso;
  const yesterdayIso = addDaysIso(todayIso, -1);
  const { data: entries } = await supabase
    .from("monthly_shift_entries")
    .select(
      "id, day, site_id, attendance_status, shift_types(id, name, start_time, end_time, crosses_midnight, early_arrival_minutes, entry_tolerance_minutes, no_arrival_after_minutes, exit_window_minutes, requires_handover, lunch_break_minutes, lunch_deducts_hours), client_sites(id, name, latitude, longitude, geofence_radius_m, requires_selfie), schedule:monthly_shift_schedules!inner(employee_id)"
    )
    .eq("schedule.employee_id", employeeId)
    .in("day", [todayIso, yesterdayIso]);

  const allEntries = (entries ?? []) as unknown as ShiftEntry[];
  let chosen: ShiftEntry | null = null;
  let start = now, end = now, crosses = false;
  for (const e of allEntries) {
    if (!e.shift_types) continue;
    const st = e.shift_types;
    const s = new Date(`${e.day}T${st.start_time ?? "00:00:00"}-05:00`);
    let endDay = e.day;
    if (st.crosses_midnight || (st.end_time && st.start_time && st.end_time <= st.start_time)) endDay = addDaysIso(e.day, 1);
    const en = new Date(`${endDay}T${st.end_time ?? "00:00:00"}-05:00`);
    const winStart = new Date(s.getTime() - (st.early_arrival_minutes ?? 10) * 60000);
    const winEnd = new Date(en.getTime() + (st.exit_window_minutes ?? 15) * 60000);
    if (now >= winStart && now <= winEnd) {
      chosen = e; start = s; end = en; crosses = st.crosses_midnight || (st.end_time! <= st.start_time!);
      break;
    }
  }
  if (!chosen) {
    // Sin turno activo: registrar como pendiente (fuera de programación).
    chosen = null;
  }

  const st = chosen?.shift_types ?? null;
  const markedDate = chosen?.day ?? todayIso; // asociar al día de inicio del turno

  // 4.1 Plan B (cédula) con tipo automático: primer escaneo del turno/día = ingreso,
  // siguiente = salida. Si ya tiene ingreso y salida del día, se bloquea una nueva
  // marcación con un mensaje claro.
  if (autoType) {
    let recs: { type?: string }[] = [];
    if (chosen && st) {
      const lookStart = new Date(start.getTime() - 2 * 60 * 60 * 1000).toISOString();
      const lookEnd = new Date(end.getTime() + 6 * 60 * 60 * 1000).toISOString();
      const { data } = await supabase
        .from("attendance_records")
        .select("type")
        .eq("employee_id", employeeId)
        .gte("marked_at", lookStart)
        .lte("marked_at", lookEnd)
        .order("marked_at", { ascending: false });
      recs = (data ?? []) as { type?: string }[];
    } else {
      const dayStart = new Date(`${todayIso}T00:00:00-05:00`).toISOString();
      const dayEnd = new Date(`${addDaysIso(todayIso, 1)}T00:00:00-05:00`).toISOString();
      const { data } = await supabase
        .from("attendance_records")
        .select("type")
        .eq("employee_id", employeeId)
        .gte("marked_at", dayStart)
        .lt("marked_at", dayEnd)
        .order("marked_at", { ascending: false });
      recs = (data ?? []) as { type?: string }[];
    }
    const hasIngreso = recs.some((r) => r.type === "ingreso");
    const hasSalida = recs.some((r) => r.type === "salida");
    if (hasIngreso && hasSalida) {
      return json({
        ok: false,
        alreadyCompleted: true,
        error: "Ya generaste tu ingreso y tu salida hoy. No puedes volver a marcar en el día.",
      });
    }
    type = hasIngreso ? "salida" : "ingreso";
  }

  // 5. Geocerca (solo si hay GPS y sede con coordenadas).
  let distanceToSite: number | null = null;
  let insideGeofence: boolean | null = null;
  let result = "valida";
  let resultReason: string | null = null;

  if (site && site.latitude != null && site.longitude != null && latitude != null && longitude != null) {
    distanceToSite = haversineMeters(site.latitude, site.longitude, latitude, longitude);
    insideGeofence = distanceToSite <= (site.geofence_radius_m ?? 100);
    if ((accuracy ?? 999) > 150) {
      result = "pendiente";
      resultReason = "GPS_IMPRECISO";
    } else if (!insideGeofence) {
      result = "pendiente";
      resultReason = "FUERA_DE_GEOCERCA";
    }
  } else if (!isPlanB && (latitude == null || longitude == null)) {
    result = "pendiente";
    resultReason = "SIN_GPS";
  }
  if (isPlanB) {
    result = "pendiente";
    resultReason = "PLAN_B_CEDULA";
  }

  // 6. Reglas por tipo de marcación.
  if (type === "ingreso") {
    if (chosen && st) {
      const diffMin = minutesBetween(start, now);
      if (diffMin < -(st.early_arrival_minutes ?? 10)) {
        return json({ ok: false, error: "Todavía no es hora de ingresar. Espera hasta " + bogotaParts().timeStr + " aprox." });
      }
      // Verificar que no tenga ya un ingreso para este turno.
      const { data: prevIn } = await supabase
        .from("attendance_records")
        .select("id, marked_at")
        .eq("employee_id", employeeId)
        .eq("type", "ingreso")
        .gte("marked_at", new Date(start.getTime() - 2 * 3600000).toISOString())
        .lte("marked_at", new Date(end.getTime() + 6 * 3600000).toISOString())
        .maybeSingle();
      if (prevIn) return json({ ok: true, duplicate: true, record: prevIn, message: "Ya marcaste ingreso" });
    }
  } else {
    // SALIDA
    if (chosen && st) {
      // Verificar ingreso previo para el turno.
      const { data: prevIn } = await supabase
        .from("attendance_records")
        .select("id, marked_at")
        .eq("employee_id", employeeId)
        .eq("type", "ingreso")
        .gte("marked_at", new Date(start.getTime() - 2 * 3600000).toISOString())
        .lte("marked_at", new Date(end.getTime() + 6 * 3600000).toISOString())
        .maybeSingle();
      if (!prevIn) return json({ ok: false, error: "Primero debes marcar tu ingreso." });

      // Verificar salida previa.
      const { data: prevOut } = await supabase
        .from("attendance_records")
        .select("id, marked_at")
        .eq("employee_id", employeeId)
        .eq("type", "salida")
        .gte("marked_at", new Date(start.getTime() - 2 * 3600000).toISOString())
        .lte("marked_at", new Date(end.getTime() + 6 * 3600000).toISOString())
        .maybeSingle();
      if (prevOut) return json({ ok: true, duplicate: true, record: prevOut, message: "Ya marcaste salida" });

      const diffEndMin = minutesBetween(end, now);
      const exitWin = st.exit_window_minutes ?? 15;
      const tooEarly = diffEndMin > exitWin;

      if (tooEarly && !exitReason) {
        return json({ ok: false, error: "Necesitas esperar hasta la hora de salida. Si debes salir antes, usa el botón 'Necesito salir antes'." });
      }
    }
  }

  // 7. Insertar marcación.
  const recordInsert: Record<string, unknown> = {
    employee_id: employeeId,
    checkpoint_id: checkpoint.id,
    client_id: clientId,
    company_id: companyId,
    type,
    marked_at: now.toISOString(),
    marked_date: markedDate,
    site_id: siteId,
    device_timestamp: now.toISOString(),
    latitude,
    longitude,
    gps_accuracy_m: accuracy,
    distance_to_site_m: distanceToSite,
    inside_geofence: insideGeofence,
    selfie_url: selfieUrl,
    method,
    result,
    result_reason: resultReason,
    device_id: deviceId,
    idempotency_key: idempotencyKey,
  };
  const { data: inserted, error: insErr } = await supabase
    .from("attendance_records")
    .insert(recordInsert)
    .select("id, type, result, result_reason, marked_at")
    .single();
  if (insErr) return json({ ok: false, error: "No se pudo registrar la marcación", detail: insErr.message });

  // 8. Novedades + actualizar estado del turno.
  const novelties: string[] = [];

  if (chosen && st) {
    if (type === "ingreso") {
      const diffMin = minutesBetween(start, now);
      if (diffMin > (st.entry_tolerance_minutes ?? 10)) {
        await supabase.from("attendance_novelties").insert({
          company_id: companyId,
          shift_entry_id: chosen.id,
          employee_id: employeeId,
          type: "tardanza",
          minutes: diffMin,
          status: "abierta",
          notes: `Ingreso ${diffMin} min después del inicio (${st.start_time}).`,
        });
        novelties.push("tardanza");
      }
      await supabase
        .from("monthly_shift_entries")
        .update({ attendance_status: "EN_CURSO" })
        .eq("id", chosen.id);
    } else {
      const diffEndMin = minutesBetween(end, now);
      // Salida anticipada (con motivo).
      if (diffEndMin > (st.exit_window_minutes ?? 15) && exitReason) {
        await supabase.from("attendance_novelties").insert({
          company_id: companyId,
          shift_entry_id: chosen.id,
          employee_id: employeeId,
          type: "salida_anticipada",
          minutes: Math.abs(diffEndMin),
          status: "abierta",
          notes: `Motivo: ${exitReason}${exitReasonNotes ? " — " + exitReasonNotes : ""}`,
        });
        novelties.push("salida_anticipada");
      }
      // Horas extra (>0 y especialmente >120 min).
      if (diffEndMin < 0) {
        const extraMin = Math.abs(diffEndMin);
        if (extraMin > 0) {
          const isExcess = extraMin > 120;
          await supabase.from("attendance_novelties").insert({
            company_id: companyId,
            shift_entry_id: chosen.id,
            employee_id: employeeId,
            type: "horas_extra",
            minutes: extraMin,
            status: isExcess ? "abierta" : "justificada",
            notes: isExcess ? `Exceso: ${extraMin} min superan el máximo de 2 h.` : `${extraMin} min extra.`,
          });
          novelties.push("horas_extra");
        }
      }
      // Fuera de geocerca.
      if (result === "pendiente" && resultReason === "FUERA_DE_GEOCERCA") {
        await supabase.from("attendance_novelties").insert({
          company_id: companyId,
          shift_entry_id: chosen.id,
          employee_id: employeeId,
          type: "fuera_de_geocerca",
          minutes: null,
          status: "abierta",
          notes: `Marcación a ${distanceToSite != null ? Math.round(distanceToSite) + " m" : "?"} de la sede.`,
        });
        novelties.push("fuera_de_geocerca");
      }
      await supabase
        .from("monthly_shift_entries")
        .update({ attendance_status: "CUMPLIDO" })
        .eq("id", chosen.id);
    }
  }

  return json({
    ok: true,
    record: inserted,
    novelties,
    bogotaTime: bogotaParts().timeStr,
    bogotaDate: markedDate,
    result,
    resultReason,
  });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ ok: false, error: "Error interno del servidor", detail: msg });
  }
});
