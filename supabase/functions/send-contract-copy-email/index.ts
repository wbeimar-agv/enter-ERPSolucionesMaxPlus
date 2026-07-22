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
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return jsonResponse({ error: "No autorizado" }, 401);
    }
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) {
      return jsonResponse({ error: "No autorizado" }, 401);
    }

    if (!resendApiKey) {
      return jsonResponse({ error: "El envío de correo no está configurado (falta RESEND_API_KEY)." }, 400);
    }

    const { contract_id, quote_pdf_base64, contract_pdf_base64 } = await req.json();
    if (!contract_id) {
      return jsonResponse({ error: "Falta contract_id" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: contract, error: contractError } = await admin
      .from("client_contracts")
      .select("*, clients(name, contact_email)")
      .eq("id", contract_id)
      .maybeSingle();

    if (contractError || !contract) {
      return jsonResponse({ error: "No se encontró el contrato" }, 404);
    }

    const client = (contract as { clients?: { name?: string; contact_email?: string } }).clients;
    if (!client?.contact_email) {
      return jsonResponse({ error: "El cliente no tiene un correo registrado" }, 400);
    }

    const attachments: { filename: string; content: string }[] = [];
    if (quote_pdf_base64) {
      attachments.push({ filename: "cotizacion.pdf", content: quote_pdf_base64 });
    }
    if (contract_pdf_base64) {
      attachments.push({ filename: "contrato.pdf", content: contract_pdf_base64 });
    }

    const bodyHtml = `
      <div style="font-family: sans-serif; color: #14213d; line-height: 1.6;">
        <h2 style="margin-bottom: 4px;">Contrato de servicios firmado</h2>
        <p>Hola ${client.name},</p>
        <p>Adjuntamos la cotización y el contrato firmado correspondientes a nuestro acuerdo de servicios.</p>
        <p>N.º de contrato: <strong>${contract.contract_number ?? "—"}</strong></p>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Recursos Humanos <onboarding@resend.dev>",
        to: [client.contact_email],
        subject: "Copia de su contrato de servicios",
        html: bodyHtml,
        attachments,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      return jsonResponse({ error: `No se pudo enviar el correo: ${errText}` }, 502);
    }

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
