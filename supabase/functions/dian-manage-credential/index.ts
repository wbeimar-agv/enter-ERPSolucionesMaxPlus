import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

/** Mapa: nombre lógico del secreto → columna en dian_config. */
const SECRET_TO_COLUMN: Record<string, string> = {
  dian_cert_p12: "cert_secret_name",
  dian_cert_password: "cert_password_secret_name",
  dian_software_pin: "pin_secret_name",
  dian_clave_tecnica: "clave_tecnica_secret_name",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function b64ToBytes(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

function bytesToB64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

/** Obtiene o crea la llave AES-256 de la compañía. */
async function getCompanyVaultKey(
  admin: ReturnType<typeof createClient>,
  companyId: string
): Promise<CryptoKey> {
  const { data } = await admin
    .from("dian_vault_keys")
    .select("key_b64")
    .eq("company_id", companyId)
    .maybeSingle();

  let keyB64 = data?.key_b64 as string | undefined;
  if (!keyB64) {
    const raw = crypto.getRandomValues(new Uint8Array(32));
    keyB64 = bytesToB64(raw);
    await admin.from("dian_vault_keys").insert({ company_id: companyId, key_b64: keyB64 });
  }
  return crypto.subtle.importKey("raw", b64ToBytes(keyB64), { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Cifra un texto con AES-GCM; devuelve base64(IV || ciphertext). */
async function encryptValue(key: CryptoKey, plaintext: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded)
  );
  const combined = new Uint8Array(iv.length + cipher.length);
  combined.set(iv, 0);
  combined.set(cipher, iv.length);
  return bytesToB64(combined);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "No autorizado" }, 401);

  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await caller.auth.getUser();
  if (userError || !userData?.user) return json({ error: "No autorizado" }, 401);

  // Verificar rol admin y obtener company_id desde el perfil del usuario.
  const { data: profile } = await caller
    .from("profiles")
    .select("role, company_id")
    .eq("id", userData.user.id)
    .maybeSingle();

  if (!profile || profile.role !== "admin") {
    return json({ error: "Solo el administrador puede gestionar las credenciales DIAN" }, 403);
  }
  const companyId = profile.company_id as string;

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const method = req.method.toUpperCase();

  // GET → listar nombres de credenciales configuradas.
  if (method === "GET") {
    const { data: rows } = await admin
      .from("dian_credentials")
      .select("name, created_at")
      .eq("company_id", companyId);
    return json({ configured: rows ?? [] });
  }

  if (method === "DELETE") {
    const { name } = await req.json();
    const col = SECRET_TO_COLUMN[name];
    if (!col) return json({ error: "Nombre de secreto no válido" }, 400);

    await admin.from("dian_credentials").delete().eq("company_id", companyId).eq("name", name);
    const { data: cfg } = await admin
      .from("dian_config")
      .select("id")
      .eq("company_id", companyId)
      .maybeSingle();
    if (cfg) {
      await admin.from("dian_config").update({ [col]: null }).eq("id", cfg.id);
    }
    return json({ ok: true, removed: name });
  }

  if (method !== "POST") {
    return json({ error: "Método no permitido" }, 405);
  }

  // POST → cifrar y guardar la credencial.
  const { name, value } = await req.json();
  const col = SECRET_TO_COLUMN[name];
  if (!col) return json({ error: "Nombre de secreto no válido" }, 400);
  if (typeof value !== "string" || value.length === 0) {
    return json({ error: "El valor de la credencial es obligatorio" }, 400);
  }

  try {
    const vaultKey = await getCompanyVaultKey(admin, companyId);
    const encrypted = await encryptValue(vaultKey, value);

    // Upsert en dian_credentials.
    const { data: existing } = await admin
      .from("dian_credentials")
      .select("id")
      .eq("company_id", companyId)
      .eq("name", name)
      .maybeSingle();

    if (existing) {
      await admin
        .from("dian_credentials")
        .update({ value_encrypted: encrypted, updated_at: new Date().toISOString() })
        .eq("id", existing.id);
    } else {
      await admin.from("dian_credentials").insert({
        company_id: companyId,
        name,
        value_encrypted: encrypted,
      });
    }

    // Marcar la credencial como cargada en dian_config (crear fila base si no existe).
    const { data: cfg } = await admin
      .from("dian_config")
      .select("id")
      .eq("company_id", companyId)
      .maybeSingle();

    if (cfg) {
      await admin.from("dian_config").update({ [col]: name }).eq("id", cfg.id);
    } else {
      await admin.from("dian_config").insert({
        company_id: companyId,
        [col]: name,
        ambiente: 2,
        simulation_mode: true,
        ws_url_hab: "",
        ws_url_prod: "",
        qr_url_hab: "",
        qr_url_prod: "",
      });
    }

    return json({ ok: true, name });
  } catch (err) {
    return json({ error: "No se pudo guardar la credencial", detail: String(err) }, 500);
  }
});
