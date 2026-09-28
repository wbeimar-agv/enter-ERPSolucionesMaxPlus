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
      .select("role, company_id, is_platform_admin")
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

    if (action === "list_all_profiles") {
      // Vista multi-empresa (solo super-admin de plataforma): lista TODOS los
      // perfiles con correo, empleado vinculado, cargo y empresa ya resueltos,
      // sin depender del RLS por empresa del caller.
      if (!callerProfile.is_platform_admin) {
        return jsonResponse({ error: "Solo un super-admin de plataforma puede listar todos los usuarios" }, 403);
      }

      const [profilesRes, employeesRes, jobPositionsRes, companyProfilesRes] = await Promise.all([
        admin.from("profiles").select("id, full_name, role, employee_id, company_id, status, access_profile_id, is_platform_admin, created_at"),
        admin.from("employees").select("id, full_name, job_position_id"),
        admin.from("job_positions").select("id, name"),
        admin.from("company_profile").select("company_id, legal_name"),
      ]);
      if (profilesRes.error) return jsonResponse({ error: profilesRes.error.message }, 400);
      if (employeesRes.error) return jsonResponse({ error: employeesRes.error.message }, 400);
      if (jobPositionsRes.error) return jsonResponse({ error: jobPositionsRes.error.message }, 400);
      if (companyProfilesRes.error) return jsonResponse({ error: companyProfilesRes.error.message }, 400);

      // Correos: paginar auth.admin.listUsers y mapear id -> email.
      const emails: Record<string, string> = {};
      let page = 1;
      const perPage = 1000;
      for (;;) {
        const { data: pageData, error: listError } = await admin.auth.admin.listUsers({ page, perPage });
        if (listError) return jsonResponse({ error: listError.message }, 400);
        const users = pageData?.users ?? [];
        if (!users.length) break;
        for (const u of users) emails[u.id] = u.email ?? "";
        if (users.length < perPage) break;
        page += 1;
      }

      const empMap = new Map<string, { full_name: string; job_position_id: string | null }>(
        ((employeesRes.data as { id: string; full_name: string; job_position_id: string | null }[]) ?? []).map((e) => [
          e.id,
          { full_name: e.full_name, job_position_id: e.job_position_id },
        ])
      );
      const jpMap = new Map<string, string>(
        ((jobPositionsRes.data as { id: string; name: string }[]) ?? []).map((j) => [j.id, j.name])
      );
      const compMap = new Map<string, string>(
        ((companyProfilesRes.data as { company_id: string; legal_name: string | null }[]) ?? []).map((c) => [
          c.company_id,
          c.legal_name ?? "",
        ])
      );

      const rows = ((profilesRes.data as {
        id: string;
        full_name: string;
        role: string;
        employee_id: string | null;
        company_id: string;
        status: string;
        access_profile_id: string | null;
        is_platform_admin: boolean;
        created_at: string;
      }[]) ?? []).map((p) => {
        const emp = p.employee_id ? empMap.get(p.employee_id) : null;
        return {
          id: p.id,
          full_name: p.full_name,
          role: p.role,
          employee_id: p.employee_id,
          company_id: p.company_id,
          status: p.status,
          access_profile_id: p.access_profile_id,
          is_platform_admin: p.is_platform_admin,
          created_at: p.created_at,
          email: emails[p.id] ?? "",
          employeeName: emp?.full_name ?? "",
          jobPositionName: emp?.job_position_id ? (jpMap.get(emp.job_position_id) ?? "") : "",
          companyName: compMap.get(p.company_id) ?? "",
        };
      });

      return jsonResponse({ rows });
    }

    if (action === "provision_all_employees") {
      // Carga masiva de usuarios para TODAS las empresas (super-admin de plataforma).
      // Crea, por cada empleado sin acceso, un usuario con correo+clave por patrón
      // (idéntico a src/lib/employee-access.ts) usando el nombre de su empresa.
      // IMPORTANTE: esta acción NO envía user_id, por lo que debe resolverse ANTES
      // del guard que valida user_id para las acciones sobre un usuario concreto.
      if (!callerProfile.is_platform_admin) {
        return jsonResponse({ error: "Solo un super-admin de plataforma puede ejecutar esta acción" }, 403);
      }

      const sanitize = (v: string) =>
        v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const splitName = (fullName: string) => {
        const tokens = fullName.trim().split(/\s+/).filter(Boolean);
        const n = tokens.length;
        return {
          firstName: tokens[0] ?? "",
          firstSurname: n === 2 ? tokens[1] : n >= 3 ? tokens[n - 2] : "",
          secondSurname: n >= 3 ? tokens[n - 1] : "",
        };
      };
      const deriveEmail = (fullName: string, companyName: string) => {
        const { firstName, firstSurname, secondSurname } = splitName(fullName);
        const local =
          sanitize(firstName) +
          (firstSurname ? sanitize(firstSurname)[0] : "") +
          (secondSurname ? sanitize(secondSurname)[0] : "");
        return `${local}@${sanitize(companyName) || "empresa"}.com`;
      };
      const derivePassword = (fullName: string) => {
        const fn = sanitize(splitName(fullName).firstName);
        if (!fn) return "Usuario@123";
        return fn[0].toUpperCase() + fn.slice(1).toLowerCase() + "@123";
      };

      const [{ data: employeesData, error: empError }, { data: companyProfiles, error: cpError }, { data: linkedProfiles }] = await Promise.all([
        admin.from("employees").select("id, full_name, company_id"),
        admin.from("company_profile").select("company_id, legal_name"),
        admin.from("profiles").select("employee_id").not("employee_id", "is", null),
      ]);
      if (empError) return jsonResponse({ error: empError.message }, 400);
      if (cpError) return jsonResponse({ error: cpError.message }, 400);

      const companyLegalName = new Map<string, string>(
        (companyProfiles ?? []).map((c: { company_id: string; legal_name: string | null }) => [c.company_id, c.legal_name ?? ""])
      );
      const linked = new Set<string>(
        (linkedProfiles ?? []).map((p: { employee_id: string | null }) => p.employee_id as string)
      );

      let created = 0;
      let skipped = 0;
      const errors: string[] = [];
      const byCompany: Record<string, number> = {};

      for (const emp of (employeesData ?? []) as { id: string; full_name: string; company_id: string }[]) {
        if (linked.has(emp.id)) {
          skipped++;
          continue;
        }
        const companyName = companyLegalName.get(emp.company_id) ?? "";
        const email = deriveEmail(emp.full_name, companyName);
        const password = derivePassword(emp.full_name);
        const { error: createError } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: emp.full_name,
            role: "empleado",
            employee_id: emp.id,
            company_id: emp.company_id,
          },
        });
        if (createError) {
          errors.push(`${emp.full_name}: ${createError.message}`);
          continue;
        }
        created++;
        linked.add(emp.id);
        byCompany[emp.company_id] = (byCompany[emp.company_id] ?? 0) + 1;
      }

      return jsonResponse({ created, skipped, errorCount: errors.length, errors: errors.slice(0, 50), byCompany });
    }

    // A partir de aquí, todas las acciones operan sobre un usuario concreto.
    const { user_id } = body;
    if (!user_id) {
      return jsonResponse({ error: "Falta el usuario" }, 400);
    }

    const { data: targetProfile } = await admin
      .from("profiles")
      .select("id, company_id")
      .eq("id", user_id)
      .maybeSingle();

    // El super-admin de plataforma puede gestionar usuarios de cualquier empresa.
    if (!targetProfile || (targetProfile.company_id !== callerProfile.company_id && !callerProfile.is_platform_admin)) {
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
