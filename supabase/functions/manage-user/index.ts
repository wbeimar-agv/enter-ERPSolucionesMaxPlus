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

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerProfile } = await admin
      .from("profiles")
      .select("role, company_id")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.role !== "admin") {
      return jsonResponse({ error: "No tienes permisos para gestionar usuarios" }, 403);
    }

    const body = await req.json();
    const { action } = body;

    if (action === "list_emails") {
      const { data: companyProfiles, error: profilesError } = await admin
        .from("profiles")
        .select("id")
        .eq("company_id", callerProfile.company_id);

      if (profilesError) {
        return jsonResponse({ error: profilesError.message }, 400);
      }

      const ids = new Set((companyProfiles ?? []).map((p) => p.id));
      const emails: Record<string, string> = {};

      let page = 1;
      const perPage = 200;
      while (ids.size > Object.keys(emails).length) {
        const { data: pageData, error: listError } = await admin.auth.admin.listUsers({ page, perPage });
        if (listError) {
          return jsonResponse({ error: listError.message }, 400);
        }
        if (!pageData?.users?.length) break;
        for (const u of pageData.users) {
          if (ids.has(u.id)) emails[u.id] = u.email ?? "";
        }
        if (pageData.users.length < perPage) break;
        page += 1;
      }

      return jsonResponse({ emails });
    }

    const { user_id } = body;
    if (!user_id) {
      return jsonResponse({ error: "Falta el usuario" }, 400);
    }

    const { data: targetProfile } = await admin
      .from("profiles")
      .select("id, company_id")
      .eq("id", user_id)
      .maybeSingle();

    if (!targetProfile || targetProfile.company_id !== callerProfile.company_id) {
      return jsonResponse({ error: "Usuario no encontrado" }, 404);
    }

    if (action === "update") {
      const { full_name, email, employee_id, password } = body;
      if (!full_name || !email) {
        return jsonResponse({ error: "Faltan campos requeridos" }, 400);
      }

      // Actualiza correo y, si se envía una nueva clave (>= 6 caracteres), también
      // la contraseña de la cuenta de auth del empleado correspondiente.
      const authUpdate: { email: string; password?: string } = { email };
      if (typeof password === "string" && password.trim().length >= 6) {
        authUpdate.password = password.trim();
      }

      const { error: authUpdateError } = await admin.auth.admin.updateUserById(user_id, authUpdate);
      if (authUpdateError) {
        return jsonResponse({ error: authUpdateError.message }, 400);
      }

      const { error: profileUpdateError } = await admin
        .from("profiles")
        .update({ full_name, employee_id: employee_id || null })
        .eq("id", user_id);

      if (profileUpdateError) {
        return jsonResponse({ error: profileUpdateError.message }, 400);
      }

      return jsonResponse({ success: true });
    }

    if (action === "set_status") {
      const { status } = body;
      if (!["activo", "inactivo"].includes(status)) {
        return jsonResponse({ error: "Estado inválido" }, 400);
      }
      if (user_id === userData.user.id) {
        return jsonResponse({ error: "No puedes inactivar tu propia cuenta" }, 400);
      }

      const { error: banError } = await admin.auth.admin.updateUserById(user_id, {
        ban_duration: status === "inactivo" ? "876000h" : "none",
      });
      if (banError) {
        return jsonResponse({ error: banError.message }, 400);
      }

      const { error: statusError } = await admin.from("profiles").update({ status }).eq("id", user_id);
      if (statusError) {
        return jsonResponse({ error: statusError.message }, 400);
      }

      return jsonResponse({ success: true });
    }

    if (action === "delete") {
      if (user_id === userData.user.id) {
        return jsonResponse({ error: "No puedes eliminar tu propia cuenta" }, 400);
      }

      const { error: deleteError } = await admin.auth.admin.deleteUser(user_id);
      if (deleteError) {
        return jsonResponse({ error: deleteError.message }, 400);
      }

      return jsonResponse({ success: true });
    }

    return jsonResponse({ error: "Acción no soportada" }, 400);
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
