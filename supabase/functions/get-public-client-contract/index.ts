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
      return jsonResponse({ error: "Falta el token del contrato" }, 400);
    }

    const { data: contract, error: contractError } = await admin
      .from("client_contracts")
      .select("*")
      .eq("public_token", token)
      .maybeSingle();

    if (contractError || !contract) {
      return jsonResponse({ error: "No se encontró el contrato solicitado" }, 404);
    }

    const [clientRes, servicesRes, addonsRes, companyRes, bankAccountsRes] = await Promise.all([
      admin.from("clients").select("*").eq("id", contract.client_id).maybeSingle(),
      admin.from("client_contract_services").select("*").eq("contract_id", contract.id),
      admin.from("contract_addons").select("addon_id").eq("contract_id", contract.id),
      admin.from("company_profile").select("*").eq("company_id", contract.company_id).maybeSingle(),
      admin.from("company_bank_accounts").select("*").eq("company_id", contract.company_id),
    ]);

    let addons: { name: string; photo_url: string | null }[] = [];
    const addonIds = (addonsRes.data ?? []).map((r) => r.addon_id);
    if (addonIds.length > 0) {
      const { data: addonRows } = await admin
        .from("contract_addon_options")
        .select("id, name, photo_url")
        .in("id", addonIds);
      addons = (addonRows ?? []).map((a) => ({ name: a.name, photo_url: a.photo_url }));
    }

    let serviceTypeNames: Record<string, string> = {};
    const serviceTypeIds = (servicesRes.data ?? []).map((s) => s.service_type_id);
    if (serviceTypeIds.length > 0) {
      const { data: typeRows } = await admin.from("service_types").select("id, name").in("id", serviceTypeIds);
      serviceTypeNames = Object.fromEntries((typeRows ?? []).map((t) => [t.id, t.name]));
    }

    return jsonResponse({
      contract,
      client: clientRes.data,
      services: servicesRes.data ?? [],
      serviceTypeNames,
      addons,
      company: companyRes.data,
      bankAccounts: bankAccountsRes.data ?? [],
      signed: !!contract.counterpart_signed_at || !!contract.link_disabled,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
