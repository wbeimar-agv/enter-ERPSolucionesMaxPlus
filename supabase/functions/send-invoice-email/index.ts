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
    if (!authHeader) return jsonResponse({ error: "No autorizado" }, 401);
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await callerClient.auth.getUser();
    if (userError || !userData?.user) return jsonResponse({ error: "No autorizado" }, 401);

    if (!resendApiKey) {
      return jsonResponse({ error: "El envío de correo no está configurado (falta RESEND_API_KEY)." }, 400);
    }

    const { invoice_id, pdf_base64, to_email } = await req.json();
    if (!invoice_id) return jsonResponse({ error: "Falta invoice_id" }, 400);

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: invoice, error: invError } = await admin
      .from("invoices")
      .select("*, clients(name, contact_email)")
      .eq("id", invoice_id)
      .maybeSingle();

    if (invError || !invoice) return jsonResponse({ error: "No se encontró la factura" }, 404);

    const client = (invoice as { clients?: { name?: string; contact_email?: string } }).clients;
    const email = to_email || client?.contact_email;
    if (!email) return jsonResponse({ error: "El cliente no tiene un correo registrado" }, 400);

    const attachments: { filename: string; content: string }[] = [];
    if (pdf_base64) {
      attachments.push({ filename: `factura-${invoice.number ?? invoice.id.slice(0, 8)}.pdf`, content: pdf_base64 });
    }

    const bodyHtml = `
      <div style="font-family: sans-serif; color: #14213d; line-height: 1.6;">
        <h2 style="margin-bottom: 4px;">Factura electrónica de venta</h2>
        <p>Hola ${client?.name ?? ""},</p>
        <p>Adjuntamos la representación gráfica de su factura electrónica.</p>
        <p>N.º de factura: <strong>${invoice.number ?? "—"}</strong></p>
        <p>Total: <strong>$${Math.round(invoice.total_pagar).toLocaleString("es-CO")} COP</strong></p>
        <p>CUFE: ${invoice.cufe ?? "—"}</p>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "Facturación <onboarding@resend.dev>",
        to: [email],
        subject: `Factura electrónica ${invoice.number ?? ""}`,
        html: bodyHtml,
        attachments,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text();
      return jsonResponse({ error: `No se pudo enviar el correo: ${errText}` }, 502);
    }

    // Registrar entrega
    await admin.from("invoices").update({ delivered_at: new Date().toISOString() }).eq("id", invoice_id);

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
