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

    const { loyalty_plan_id } = await req.json();
    if (!loyalty_plan_id) {
      return jsonResponse({ error: "Falta loyalty_plan_id" }, 400);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: plan, error: planError } = await admin
      .from("client_loyalty_plans")
      .select("*, clients(name, contact_email), company_profile:company_id(legal_name)")
      .eq("id", loyalty_plan_id)
      .maybeSingle();

    if (planError || !plan) {
      return jsonResponse({ error: "No se encontró el plan de fidelización" }, 404);
    }

    const client = (plan as { clients?: { name?: string; contact_email?: string } }).clients;
    if (!client?.contact_email) {
      return jsonResponse({ error: "El cliente no tiene un correo registrado" }, 400);
    }

    const origin = req.headers.get("origin") || req.headers.get("referer") || "";
    const baseUrl = origin ? new URL(origin).origin : "";
    const surveyUrl = `${baseUrl}/encuesta/${plan.survey_token}`;

    const bodyHtml = `
      <div style="font-family: sans-serif; color: #14213d; line-height: 1.6;">
        <h2 style="margin-bottom: 4px;">Encuesta de percepción del servicio</h2>
        <p>Hola ${client.name},</p>
        <p>Nos gustaría conocer tu opinión sobre nuestro servicio. Por favor responde esta breve encuesta:</p>
        <p><a href="${surveyUrl}" style="display:inline-block;padding:10px 18px;background:#12433F;color:#ffffff;border-radius:6px;text-decoration:none;">Responder encuesta</a></p>
        <p>O copia este enlace en tu navegador: ${surveyUrl}</p>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Atención al cliente <onboarding@resend.dev>",
        to: [client.contact_email],
        subject: "Encuesta de percepción del servicio",
        html: bodyHtml,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      return jsonResponse({ error: `No se pudo enviar el correo: ${errText}` }, 502);
    }

    await admin
      .from("client_loyalty_plans")
      .update({ survey_sent_at: new Date().toISOString() })
      .eq("id", loyalty_plan_id);

    await admin.from("client_loyalty_events").insert({
      loyalty_plan_id,
      event_type: "encuesta_enviada",
      description: `Se envió la encuesta de percepción al correo ${client.contact_email}.`,
    });

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
