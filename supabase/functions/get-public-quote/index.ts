import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { token } = await req.json();
    if (!token) {
      return jsonResponse({ error: "Falta el token de la cotización" }, 400);
    }

    const { data: quote, error: quoteError } = await admin
      .from("quotes")
      .select("*")
      .eq("public_token", token)
      .maybeSingle();

    if (quoteError || !quote) {
      return jsonResponse({ error: "No se encontró la cotización solicitada" }, 404);
    }

    if (quote.link_disabled) {
      return jsonResponse(
        { error: "Esta cotización ya fue firmada. Solicita un nuevo enlace a la empresa si necesitas actualizarla." },
        400
      );
    }

    const [clientRes, servicesRes, addonsRes, companyRes] = await Promise.all([
      admin.from("clients").select("*").eq("id", quote.client_id).maybeSingle(),
      admin.from("quote_services").select("*").eq("quote_id", quote.id),
      admin.from("quote_addons").select("addon_id").eq("quote_id", quote.id),
      admin.from("company_profile").select("*").eq("company_id", quote.company_id).maybeSingle(),
    ]);

    let addonOptions: { id: string; name: string; duration_id: string | null }[] = [];
    let durations: { id: string; name: string }[] = [];
    const addonIds = (addonsRes.data ?? []).map((r) => r.addon_id);
    if (addonIds.length > 0) {
      const { data: addonRows } = await admin
        .from("contract_addon_options")
        .select("id, name, duration_id")
        .in("id", addonIds);
      addonOptions = addonRows ?? [];
      const durationIds = addonOptions.map((a) => a.duration_id).filter((d): d is string => !!d);
      if (durationIds.length > 0) {
        const { data: durationRows } = await admin
          .from("addon_durations")
          .select("id, name")
          .in("id", durationIds);
        durations = durationRows ?? [];
      }
    }

    let serviceTypeNames: Record<string, string> = {};
    const serviceTypeIds = (servicesRes.data ?? []).map((s) => s.service_type_id);
    if (serviceTypeIds.length > 0) {
      const { data: typeRows } = await admin.from("service_types").select("id, name").in("id", serviceTypeIds);
      serviceTypeNames = Object.fromEntries((typeRows ?? []).map((t) => [t.id, t.name]));
    }

    return jsonResponse({
      quote,
      client: clientRes.data,
      services: servicesRes.data ?? [],
      serviceTypeNames,
      addonOptions,
      durations,
      company: companyRes.data,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
