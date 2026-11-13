import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

/** SHA-256 hex de una cadena (para hashear el token de registro antes de buscarlo). */
async function sha256hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Token aleatorio de 64 hex (32 bytes) para el dispositivo. */
function randomToken(): string {
  return crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extra },
  });
}

/**
 * Registro del celular del empleado (flujo público, sin JWT).
 * - step "init": valida el enlace de un solo uso y devuelve nombre/foto del empleado.
 * - step "complete": activa el dispositivo, registra el consentimiento y devuelve el
 *   token del dispositivo (lo guarda el cliente en localStorage + cookie de respaldo).
 *
 * El enlace de registro lo genera un supervisor en la ficha del empleado: inserta una
 * fila pendiente en employee_devices con registration_token_hash + vencimiento (30 min).
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let payload: { regToken?: string; step?: string; photoUrl?: string | null };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Cuerpo inválido" }, 400);
  }

  const { regToken, step, photoUrl } = payload;
  if (!regToken || !step) return json({ error: "Faltan parámetros" }, 400);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false },
  });
  const tokenHash = await sha256hex(regToken);

  const { data: device, error } = await supabase
    .from("employee_devices")
    .select("id, employee_id, company_id, registered_by, employees(full_name, photo_url)")
    .eq("registration_token_hash", tokenHash)
    .eq("active", false)
    .gt("registration_expires_at", new Date().toISOString())
    .maybeSingle();

  if (error) return json({ error: "Error de validación", detail: error.message }, 500);
  if (!device) return json({ error: "El enlace no es válido o ya expiró. Pide a tu supervisor un nuevo enlace." }, 400);

  const employee = device.employees as { full_name: string; photo_url: string | null } | null;

  if (step === "init") {
    return json({
      employeeName: employee?.full_name ?? "Empleado",
      employeePhoto: employee?.photo_url ?? null,
    });
  }

  if (step === "complete") {
    const deviceToken = randomToken();
    const deviceTokenHash = await sha256hex(deviceToken);

    const { error: updErr } = await supabase
      .from("employee_devices")
      .update({
        device_token_hash: deviceTokenHash,
        active: true,
        registered_at: new Date().toISOString(),
        reference_photo_url: photoUrl ?? null,
        registration_token_hash: null,
        registration_expires_at: null,
      })
      .eq("id", device.id);
    if (updErr) return json({ error: "No se pudo registrar el dispositivo", detail: updErr.message }, 500);

    await supabase.from("data_consents").insert({
      employee_id: device.employee_id,
      company_id: device.company_id,
      accepted: true,
      policy_version: "1.0",
      method: "audio_toque",
    });

    return json({ ok: true, deviceToken, employeeName: employee?.full_name ?? "Empleado" });
  }

  return json({ error: "Paso inválido" }, 400);
});
