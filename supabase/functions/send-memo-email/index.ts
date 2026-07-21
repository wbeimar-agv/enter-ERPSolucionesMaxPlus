import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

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
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!resendApiKey) {
      return new Response(
        JSON.stringify({ error: "El envío de correo no está configurado (falta RESEND_API_KEY)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const { memo_id } = await req.json();
    if (!memo_id) {
      return new Response(JSON.stringify({ error: "Falta memo_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: memo, error: memoError } = await admin
      .from("memos")
      .select("*, employees(full_name, email)")
      .eq("id", memo_id)
      .maybeSingle();

    if (memoError || !memo) {
      return new Response(JSON.stringify({ error: "No se encontró el memorando" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const employee = (memo as { employees?: { full_name?: string; email?: string } }).employees;
    if (!employee?.email) {
      return new Response(JSON.stringify({ error: "El empleado no tiene un correo registrado" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const bodyHtml = `
      <div style="font-family: sans-serif; color: #14213d; line-height: 1.6;">
        <h2 style="margin-bottom: 4px;">${memo.subject}</h2>
        <p style="white-space: pre-wrap;">${memo.body}</p>
        ${
          memo.signed_at
            ? `<p style="color:#0f766e;">Firmado por ${memo.signed_by_name ?? employee.full_name} el ${new Date(memo.signed_at).toLocaleString("es-CO")}.</p>`
            : ""
        }
        ${
          memo.descargos_text
            ? `<hr/><p><strong>Descargos presentados por el colaborador:</strong></p><p style="white-space: pre-wrap;">${memo.descargos_text}</p>`
            : ""
        }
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
        to: [employee.email],
        subject: `Memorando: ${memo.subject}`,
        html: bodyHtml,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      return new Response(JSON.stringify({ error: `No se pudo enviar el correo: ${errText}` }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    await admin.from("memos").update({ email_sent_at: new Date().toISOString() }).eq("id", memo_id);

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
