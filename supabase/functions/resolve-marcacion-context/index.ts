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

/** Componentes de la hora actual en zona America/Bogota (sin DST, UTC-5). */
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
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour,
    minute: Number(get("minute")),
    second: Number(get("second")),
    dateIso: `${get("year")}-${get("month")}-${get("day")}`,
    timeStr: `${String(hour).padStart(2, "0")}:${String(get("minute"))}`,
  };
}

/** Momento absoluto (Date UTC) que corresponde a la hora de pared Bogota actual. */
function bogotaNow(): Date {
  const p = bogotaParts();
  return new Date(
    `${p.dateIso}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}:${String(p.second).padStart(2, "0")}-05:00`
  );
}

function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

function isoFromDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

interface ShiftType {
  id: string;
  start_time: string | null;
  end_time: string | null;
  crosses_midnight: boolean;
  early_arrival_minutes: number;
  entry_tolerance_minutes: number;
  no_arrival_after_minutes: number;
  exit_window_minutes: number;
  requires_handover: boolean;
  lunch_break_minutes: number;
  lunch_deducts_hours: boolean;
  applies_night_surcharge: boolean;
  applies_sunday_holiday_surcharge: boolean;
  name: string;
}

interface SiteRow {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  geofence_radius_m: number;
  requires_selfie: boolean;
  address: string | null;
}

interface ShiftEntry {
  id: string;
  day: string;
  site_id: string | null;
  attendance_status: string;
  is_replacement: boolean;
  replaced_employee_id: string | null;
  shift_types: ShiftType | null;
  client_sites: SiteRow | null;
}

/** Calcula los momentos absolutos de inicio y fin de un turno (respeta cruza-medianoche). */
function shiftWindow(entry: ShiftEntry) {
  const st = entry.shift_types;
  const startStr = st?.start_time ?? "00:00:00";
  const endStr = st?.end_time ?? "00:00:00";
  const start = new Date(`${entry.day}T${startStr}-05:00`);
  let endDay = entry.day;
  const crosses = !!st?.crosses_midnight || (endStr <= startStr && endStr !== startStr);
  if (crosses) endDay = addDaysIso(entry.day, 1);
  const end = new Date(`${endDay}T${endStr}-05:00`);
  return { start, end, crosses, endDayIso: endDay };
}

function minutesBetween(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 60000);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
  let payload: { signedToken?: string; deviceToken?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ ok: false, error: "Cuerpo inválido" });
  }
  const { signedToken, deviceToken } = payload;
  if (!signedToken) return json({ ok: false, error: "Falta el token del QR" });

  const supabase = createClient(SUPABASE_URL ?? "", SERVICE_ROLE_KEY ?? "", {
    auth: { persistSession: false },
  });

  // 1. Validar sede por el token del QR (firmado o legacy qr_token).
  const { data: checkpoint, error: cpErr } = await supabase
    .from("attendance_checkpoints")
    .select(
      "id, client_id, company_id, site_id, name, status, client_sites(id, name, latitude, longitude, geofence_radius_m, requires_selfie, address, active)"
    )
    .or(`signed_token.eq.${signedToken},qr_token.eq.${signedToken}`)
    .eq("status", "activo")
    .maybeSingle();
  if (cpErr) return json({ ok: false, error: "Error validando el QR" });
  if (!checkpoint) return json({ ok: false, error: "Este QR no es válido o fue revocado. Pide un QR nuevo de tu sede." });

  const site = (checkpoint.client_sites as SiteRow | null) ?? null;
  if (site && site.active === false) {
    return json({ ok: false, error: "Esta sede está inactiva." });
  }

  const baseResponse = {
    site: site
      ? {
          id: site.id,
          name: site.name,
          latitude: site.latitude,
          longitude: site.longitude,
          geofenceRadiusM: site.geofence_radius_m,
          requiresSelfie: site.requires_selfie,
          address: site.address,
        }
      : null,
    checkpointId: checkpoint.id,
    clientId: checkpoint.client_id,
    companyName: null as string | null,
    serverTime: bogotaNow().toISOString(),
    bogotaDate: bogotaParts().dateIso,
    bogotaTime: bogotaParts().timeStr,
  };

  // 2. Si no hay token de dispositivo, devolver contexto de la sede (Plan B / registro).
  if (!deviceToken) {
    return json({ ...baseResponse, requiresDevice: true });
  }

  // 3. Validar dispositivo del empleado.
  const deviceHash = await sha256hex(deviceToken);
  const { data: device, error: devErr } = await supabase
    .from("employee_devices")
    .select("id, employee_id, company_id, employees(id, full_name, photo_url, job_position_id, document_id)")
    .eq("device_token_hash", deviceHash)
    .eq("active", true)
    .maybeSingle();
  if (devErr) return json({ ok: false, error: "Error validando el dispositivo" });
  if (!device) {
    return json({ ...baseResponse, ok: false, requiresDevice: true, deviceInvalid: true });
  }

  // Mismo tenant entre sede y dispositivo.
  if (device.company_id !== checkpoint.company_id) {
    return json({ ok: false, error: "Este QR no corresponde a tu empresa." });
  }

  const employee = device.employees as { id: string; full_name: string; photo_url: string | null; job_position_id: string | null; document_id: string } | null;
  if (!employee) return json({ ok: false, error: "Empleado no encontrado" });

  // 4. Buscar el turno de hoy (y de ayer por cruza-medianoche) para el empleado.
  const now = bogotaNow();
  const todayIso = bogotaParts().dateIso;
  const yesterdayIso = addDaysIso(todayIso, -1);

  const { data: entries } = await supabase
    .from("monthly_shift_entries")
    .select(
      "id, day, site_id, attendance_status, is_replacement, replaced_employee_id, shift_types(id, name, start_time, end_time, crosses_midnight, early_arrival_minutes, entry_tolerance_minutes, no_arrival_after_minutes, exit_window_minutes, requires_handover, lunch_break_minutes, lunch_deducts_hours, applies_night_surcharge, applies_sunday_holiday_surcharge), client_sites(id, name, latitude, longitude, geofence_radius_m, requires_selfie, address), schedule:monthly_shift_schedules!inner(employee_id)"
    )
    .eq("schedule.employee_id", employee.id)
    .in("day", [todayIso, yesterdayIso]);

  const allEntries = (entries ?? []) as unknown as ShiftEntry[];

  // Elegir el turno activo (ventana contiene "ahora") o el próximo de hoy.
  let activeEntry: ShiftEntry | null = null;
  let activeWindow: { start: Date; end: Date; crosses: boolean; endDayIso: string } | null = null;
  let nextEntry: ShiftEntry | null = null;
  let nextStart: Date | null = null;

  for (const e of allEntries) {
    if (!e.shift_types) continue;
    const w = shiftWindow(e);
    const earlyMin = e.shift_types.early_arrival_minutes ?? 10;
    const exitWin = e.shift_types.exit_window_minutes ?? 15;
    const winStart = new Date(w.start.getTime() - earlyMin * 60000);
    const winEnd = new Date(w.end.getTime() + exitWin * 60000);
    if (now >= winStart && now <= winEnd) {
      activeEntry = e;
      activeWindow = { start: w.start, end: w.end, crosses: w.crosses, endDayIso: w.endDayIso };
      break;
    }
    // próximo turno de hoy (aún no inicia)
    if (e.day === todayIso && w.start > now && (!nextStart || w.start < nextStart)) {
      nextEntry = e;
      nextStart = w.start;
    }
  }

  const chosenEntry = activeEntry ?? nextEntry;
  const chosenWindow = activeWindow ?? (nextEntry ? shiftWindow(nextEntry) : null);

  // 5. Estado de marcación (ingreso/salida ya registrados para el turno).
  let state: Record<string, unknown> = { hasShift: false };
  if (chosenEntry && chosenWindow) {
    const st = chosenEntry.shift_types!;
    const lookStart = new Date(chosenWindow.start.getTime() - 2 * 3600000);
    const lookEnd = new Date(chosenWindow.end.getTime() + 6 * 3600000);
    const { data: recs } = await supabase
      .from("attendance_records")
      .select("id, type, marked_at, result, result_reason, latitude, longitude")
      .eq("employee_id", employee.id)
      .gte("marked_at", lookStart.toISOString())
      .lte("marked_at", lookEnd.toISOString())
      .order("marked_at", { ascending: true });

    const records = recs ?? [];
    const ingreso = records.find((r) => r.type === "ingreso");
    const salida = records.find((r) => r.type === "salida");

    // Clasificación de tiempo para ingreso.
    let entryTiming = "ontime";
    if (!ingreso) {
      const diffMin = minutesBetween(chosenWindow.start, now);
      const earlyMin = st.early_arrival_minutes ?? 10;
      const tolMin = st.entry_tolerance_minutes ?? 10;
      if (diffMin < -earlyMin) entryTiming = "too_early";
      else if (diffMin > tolMin) entryTiming = "late";
      else entryTiming = "ontime";
    }

    // Estado de bloqueo de salida.
    const diffEndMin = minutesBetween(chosenWindow.end, now);
    const exitWin = st.exit_window_minutes ?? 15;
    let exitLocked = diffEndMin > exitWin; // falta más de exitWin para terminar
    let exitReason = exitLocked ? "before_end" : null;

    // Relevo (requires_handover): salida habilitada solo si el relevo marcó ingreso.
    let handoverWaiting = false;
    let handoverName: string | null = null;
    if (st.requires_handover && !salida) {
      // Buscar el relevo: entradas en la misma sede cuyo inicio esté cerca del fin de este turno.
      const relevoDays = [chosenWindow.endDayIso, addDaysIso(chosenWindow.endDayIso, 1), addDaysIso(chosenWindow.endDayIso, -1)];
      const { data: relEntries } = await supabase
        .from("monthly_shift_entries")
        .select(
          "id, day, site_id, schedule:monthly_shift_schedules!inner(employee_id), shift_types(start_time, end_time, crosses_midnight), employees!inner(full_name)"
        )
        .eq("site_id", chosenEntry.site_id)
        .in("day", relevoDays)
        .neq("schedule.employee_id", employee.id);

      let relevoEmpId: string | null = null;
      let relevoStart: Date | null = null;
      for (const re of (relEntries ?? []) as unknown as Array<{
        day: string;
        shift_types: { start_time: string | null; end_time: string | null; crosses_midnight: boolean } | null;
        schedule: { employee_id: string };
        employees: { full_name: string };
      }>) {
        if (!re.shift_types?.start_time) continue;
        const rs = new Date(`${re.day}T${re.shift_types.start_time}-05:00`);
        const delta = Math.abs(minutesBetween(chosenWindow.end, rs));
        if (delta <= 60 && rs > chosenWindow.start) {
          relevoEmpId = re.schedule.employee_id;
          relevoStart = rs;
          handoverName = re.employees?.full_name ?? null;
          break;
        }
      }
      if (relevoEmpId && relevoStart) {
        const { data: relIngreso } = await supabase
          .from("attendance_records")
          .select("id")
          .eq("employee_id", relevoEmpId)
          .eq("type", "ingreso")
          .gte("marked_at", new Date(relevoStart.getTime() - 60 * 60000).toISOString())
          .lte("marked_at", new Date(relevoStart.getTime() + 4 * 3600000).toISOString())
          .maybeSingle();
        if (!relIngreso) {
          handoverWaiting = true;
          exitLocked = true;
          exitReason = "waiting_handover";
        }
      } else {
        // No hay relevo programado; permitir salida pero marcar novedad (puesto sin relevo).
        handoverWaiting = false;
      }
    }

    state = {
      hasShift: true,
      shiftEntryId: chosenEntry.id,
      shiftName: st.name,
      startTime: chosenWindow.start.toISOString(),
      endTime: chosenWindow.end.toISOString(),
      crossesMidnight: chosenWindow.crosses,
      requiresHandover: st.requires_handover,
      requiresSelfie: chosenEntry.client_sites?.requires_selfie ?? site?.requires_selfie ?? true,
      entrySiteId: chosenEntry.site_id,
      hasIngreso: !!ingreso,
      ingresoTime: ingreso?.marked_at ?? null,
      ingresoResult: ingreso?.result ?? null,
      hasSalida: !!salida,
      salidaTime: salida?.marked_at ?? null,
      salidaResult: salida?.result ?? null,
      entryTiming,
      exitLocked,
      exitReason,
      handoverWaiting,
      handoverName,
      attendanceStatus: chosenEntry.attendance_status,
    };
  }

  return json({
    ...baseResponse,
    ok: true,
    requiresDevice: false,
    employee: {
      id: employee.id,
      fullName: employee.full_name,
      photoUrl: employee.photo_url,
    },
    shift: chosenEntry && chosenWindow
      ? state
      : { hasShift: false },
    employeeId: employee.id,
  });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ ok: false, error: "Error interno del servidor", detail: msg });
  }
});
