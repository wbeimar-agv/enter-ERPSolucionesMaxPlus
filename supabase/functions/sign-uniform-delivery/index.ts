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

    const { token, signature_data, signed_by_name, photo_base64 } = await req.json();

    if (!token || !signature_data || !signed_by_name) {
      return jsonResponse({ error: "Faltan datos de la firma" }, 400);
    }

    // Look up the delivery by public token.
    const { data: delivery, error: deliveryError } = await admin
      .from("uniform_deliveries")
      .select("id, status, link_disabled, signed_at, inventory_item_id, quantity")
      .eq("public_token", token)
      .maybeSingle();

    if (deliveryError || !delivery) {
      return jsonResponse({ error: "No se encontró el recibido de dotación" }, 404);
    }

    if (delivery.link_disabled || delivery.signed_at) {
      return jsonResponse({ error: "Este enlace ya fue utilizado y no está disponible" }, 400);
    }

    // Upload photo to storage if provided.
    let photoUrl: string | null = null;
    if (photo_base64) {
      const path = `${delivery.id}-${Date.now()}.jpg`;
      const bytes = Uint8Array.from(atob(photo_base64), (c) => c.charCodeAt(0));
      const { error: uploadError } = await admin.storage
        .from("uniform-deliveries")
        .upload(path, bytes, { contentType: "image/jpeg", upsert: true });
      if (uploadError) {
        return jsonResponse({ error: `No se pudo subir la foto: ${uploadError.message}` }, 400);
      }
      const { data: publicUrlData } = admin.storage.from("uniform-deliveries").getPublicUrl(path);
      photoUrl = publicUrlData.publicUrl;
    }

    // Update the delivery record.
    const { error: updateError } = await admin
      .from("uniform_deliveries")
      .update({
        status: "entregada",
        delivered_date: new Date().toISOString().slice(0, 10),
        signature_data,
        signed_by_name,
        signed_at: new Date().toISOString(),
        photo_url: photoUrl,
        link_disabled: true,
      })
      .eq("id", delivery.id);

    if (updateError) {
      return jsonResponse({ error: updateError.message }, 400);
    }

    // Subtract inventory stock for all items in the join table.
    const { data: deliveryItems } = await admin
      .from("uniform_delivery_items")
      .select("id, inventory_item_id, quantity")
      .eq("delivery_id", delivery.id);

    const items = (deliveryItems ?? []) as { id: string; inventory_item_id: string; quantity: number }[];

    // Also check the legacy single-item fields for backward compatibility.
    if (delivery.inventory_item_id && items.length === 0) {
      items.push({
        id: "legacy",
        inventory_item_id: delivery.inventory_item_id,
        quantity: delivery.quantity ?? 1,
      });
    }

    const stockWarnings: string[] = [];

    await Promise.all(
      items.map(async (it) => {
        const { data: currentItem } = await admin
          .from("inventory_items")
          .select("stock_quantity, name")
          .eq("id", it.inventory_item_id)
          .maybeSingle();

        const currentStock = (currentItem as { stock_quantity?: number; name?: string } | null)?.stock_quantity ?? 0;
        const itemName = (currentItem as { name?: string } | null)?.name ?? "elemento";
        const newStock = Math.max(0, currentStock - it.quantity);

        const { error: stockError } = await admin
          .from("inventory_items")
          .update({ stock_quantity: newStock, updated_at: new Date().toISOString() })
          .eq("id", it.inventory_item_id);

        if (stockError) {
          stockWarnings.push(itemName);
        }
      })
    );

    if (stockWarnings.length > 0) {
      return jsonResponse({
        success: true,
        warning: `El recibido se firmó pero no se pudo descontar el stock de: ${stockWarnings.join(", ")}`,
      });
    }

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
