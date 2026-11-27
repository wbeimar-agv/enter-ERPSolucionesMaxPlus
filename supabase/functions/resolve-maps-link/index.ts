// Resuelve un short link de Google Maps (maps.app.goo.gl / goo.gl) siguiendo la
// redirección y devolviendo la URL final, de la cual el cliente extrae las
// coordenadas. Solo se aceptan dominios de Google Maps (anti-SSRF). Sin API key.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  let payload: { url?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "Cuerpo inválido" }, 400);
  }

  const url = payload?.url?.trim();
  if (!url) return json({ error: "Falta url" }, 400);

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return json({ error: "URL inválida" }, 400);
  }

  const host = parsed.hostname.toLowerCase();
  // Solo short links de Google Maps: el cliente ya parsea las URLs completas.
  const okHost = host === "maps.app.goo.gl" || host === "goo.gl" || host === "share.google";
  if (!okHost) {
    return json({ error: "Solo se resuelven short links de Google Maps (maps.app.goo.gl / share.google)" }, 400);
  }

  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      headers: { "User-Agent": "EnterMapsResolver/1.0 (+https)" },
    });
    return json({ resolved: res.url, status: res.status });
  } catch (e) {
    return json({ error: "No se pudo resolver el link", detail: String(e) }, 502);
  }
});
