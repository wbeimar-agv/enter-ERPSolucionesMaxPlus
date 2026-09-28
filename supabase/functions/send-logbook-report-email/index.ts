import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface LogbookPendingRow {
  id: string;
  title: string | null;
  description: string | null;
  reported_at: string;
  evidence_before_url: string | null;
  evidence_before_type: string | null;
  status: string;
  last_report_sent_at: string | null;
  logbook_types: { name: string; report_frequency_days: number } | null;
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

    const { client_id } = await req.json();
    if (!client_id) {
      return new Response(JSON.stringify({ error: "Falta client_id" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: client, error: clientError } = await admin
      .from("clients")
      .select("id, name, contact_email")
      .eq("id", client_id)
      .maybeSingle();

    if (clientError || !client) {
      return new Response(JSON.stringify({ error: "No se encontró el cliente" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!client.contact_email) {
      return new Response(
        JSON.stringify({ error: "El cliente no tiene un correo de contacto registrado" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Pendientes no validadas del cliente, con la frecuencia de su tipo.
    const { data: entries, error: entriesError } = await admin
      .from("logbook_entries")
      .select(
        "id, title, description, reported_at, evidence_before_url, evidence_before_type, status, last_report_sent_at, logbook_types(name, report_frequency_days)"
      )
      .eq("client_id", client_id)
      .neq("status", "validada")
      .order("reported_at", { ascending: true });

    if (entriesError) {
      return new Response(JSON.stringify({ error: entriesError.message }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const now = Date.now();
    const vencidas = (entries as LogbookPendingRow[] | null ?? []).filter((e) => {
      const freq = e.logbook_types?.report_frequency_days ?? 7;
      if (!e.last_report_sent_at) return true;
      const due = new Date(e.last_report_sent_at).getTime() + freq * 86400000;
      return due < now;
    });

    if (vencidas.length === 0) {
      return new Response(
        JSON.stringify({ success: true, sent: 0, skipped: "no_hay_pendientes_vencidos" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!resendApiKey) {
      return new Response(
        JSON.stringify({ error: "El envío de correo no está configurado (falta RESEND_API_KEY)." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const sentAt = new Date();
    const sentAtLabel = sentAt.toLocaleString("es-CO");

    const rowsHtml = vencidas
      .map((e, idx) => {
        const reported = new Date(e.reported_at).toLocaleString("es-CO");
        const typeName = e.logbook_types?.name ?? "—";
        const evidence = e.evidence_before_url
          ? `<p style="margin:4px 0 0;"><a href="${e.evidence_before_url}" target="_blank" rel="noopener">Ver evidencia (${e.evidence_before_type ?? "archivo"})</a></p>`
          : "";
        return `
          <tr>
            <td style="padding:10px 8px;vertical-align:top;border-bottom:1px solid #eee;">
              <strong>#${idx + 1}. ${e.title || (e.description ? e.description.slice(0, 80) : "") || "Novedad"}</strong><br/>
              <span style="color:#475569;">Tipo: ${typeName}</span><br/>
              <span style="color:#475569;">Reportada: ${reported}</span><br/>
              <span style="color:#475569;">Estado: ${e.status}</span>
              ${e.description ? `<p style="margin:6px 0 0;white-space:pre-wrap;">${e.description}</p>` : ""}
              ${evidence}
            </td>
          </tr>`;
      })
      .join("");

    const bodyHtml = `
      <div style="font-family:sans-serif;color:#14213d;line-height:1.55;">
        <h2 style="margin-bottom:4px;">Informe de novedades pendientes</h2>
        <p style="color:#475569;">Cliente: <strong>${client.name}</strong><br/>Fecha de envío: ${sentAtLabel}</p>
        <p>Las siguientes novedades registradas en la bitácora del cliente continúan pendientes de resolución/validación:</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px;">${rowsHtml}</table>
        <p style="margin-top:16px;color:#64748b;font-size:12px;">Este informe se genera automáticamente según la periodicidad configurada en cada tipo de bitácora.</p>
      </div>`;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Novedades de Bitácora <onboarding@resend.dev>",
        to: [client.contact_email],
        subject: `Informe de novedades pendientes — ${client.name}`,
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

    const sentIso = sentAt.toISOString();
    await admin
      .from("logbook_entries")
      .update({ last_report_sent_at: sentIso })
      .in(
        "id",
        vencidas.map((e) => e.id)
      );

    return new Response(JSON.stringify({ success: true, sent: vencidas.length }), {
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