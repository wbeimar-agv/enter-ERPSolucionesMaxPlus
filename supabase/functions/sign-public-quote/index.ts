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

    const { token, signature_data, signed_by_name, photo_base64, photo_ext } = await req.json();
    if (!token || !signature_data || !signed_by_name) {
      return jsonResponse({ error: "Faltan datos de la firma" }, 400);
    }

    const { data: quote, error: quoteError } = await admin
      .from("quotes")
      .select("id, status, link_disabled")
      .eq("public_token", token)
      .maybeSingle();

    if (quoteError || !quote) {
      return jsonResponse({ error: "No se encontró la cotización solicitada" }, 404);
    }

    if (quote.status === "convertida") {
      return jsonResponse({ error: "Esta cotización ya fue convertida en contrato" }, 400);
    }

    if (quote.link_disabled) {
      return jsonResponse({ error: "Este enlace ya fue utilizado y no está disponible" }, 400);
    }

    let photoUrl: string | null = null;
    if (photo_base64) {
      const ext = (photo_ext || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `${quote.id}-${Date.now()}.${ext}`;
      const bytes = Uint8Array.from(atob(photo_base64), (c) => c.charCodeAt(0));
      const { error: uploadError } = await admin.storage
        .from("quote-evidence")
        .upload(path, bytes, { contentType: `image/${ext === "jpg" ? "jpeg" : ext}`, upsert: true });
      if (uploadError) {
        return jsonResponse({ error: `No se pudo subir la foto: ${uploadError.message}` }, 400);
      }
      const { data: publicUrlData } = admin.storage.from("quote-evidence").getPublicUrl(path);
      photoUrl = publicUrlData.publicUrl;
    }

    const { error: updateError } = await admin
      .from("quotes")
      .update({
        client_signature_data: signature_data,
        client_signed_by_name: signed_by_name,
        client_signed_at: new Date().toISOString(),
        client_photo_url: photoUrl,
        status: "aprobada",
        approved_at: new Date().toISOString(),
        link_disabled: true,
      })
      .eq("id", quote.id);

    if (updateError) {
      return jsonResponse({ error: updateError.message }, 400);
    }

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
