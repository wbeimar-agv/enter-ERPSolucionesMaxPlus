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

    if (action === "set_status_by_employee") {
      // Inactiva/activa el usuario del sistema asociado a un empleado.
      // No envía user_id, así que debe resolverse ANTES del guard de user_id.
      const { employee_id, status } = body;
      if (!employee_id) return jsonResponse({ error: "Falta el empleado" }, 400);
      const { data: empProfile } = await admin
        .from("profiles")
        .select("id, company_id")
        .eq("employee_id", employee_id)
        .maybeSingle();
      if (!empProfile) return jsonResponse({ success: true, message: "El empleado no tiene usuario asociado" });
      if (empProfile.company_id !== callerProfile.company_id) {
        return jsonResponse({ error: "No autorizado" }, 403);
      }
      const banDuration = status === "inactivo" ? "876000h" : "none";
      const { error: banError } = await admin.auth.admin.updateUserById(empProfile.id, { ban_duration: banDuration });
      if (banError) return jsonResponse({ error: banError.message }, 400);
      const { error: statusError } = await admin.from("profiles").update({ status }).eq("id", empProfile.id);
      if (statusError) return jsonResponse({ error: statusError.message }, 400);
      return jsonResponse({ success: true });
    }

    if (action === "provision_company_employees") {
      // Carga los usuarios de ESTA empresa: por cada empleado de la empresa del
      // caller (tanto de la empresa principal como de la empresa especial,
      // is_special=true/false) que aún no tenga acceso, busca/cruza un usuario
      // existente por el correo derivado y lo vincula, o crea el usuario nuevo
      // con correo+clave por patrón (idéntico a src/lib/employee-access.ts)
      // usando el nombre legal de la empresa. No envía user_id, así que debe
      // resolverse ANTES del guard que valida user_id para las acciones sobre
      // un usuario concreto.
      const companyId = callerProfile.company_id;

      const [{ data: companyProfileRow }, { data: employeesData, error: empError }, { data: companyProfiles }, { data: linkedProfiles }] = await Promise.all([
        admin.from("company_profile").select("legal_name").eq("company_id", companyId).maybeSingle(),
        // Sin filtro por is_special: incluye empleados de la empresa principal y de la empresa especial.
        admin.from("employees").select("id, full_name, is_special").eq("company_id", companyId),
        admin.from("profiles").select("id, full_name, role, employee_id, company_id").eq("company_id", companyId),
        admin.from("profiles").select("employee_id").not("employee_id", "is", null),
      ]);
      if (empError) return jsonResponse({ error: empError.message }, 400);

      const companyName = companyProfileRow?.legal_name ?? "";

      // Mapa de cuentas de auth existentes por correo (minúscula) para cruzar antes de crear.
      const authUserIdByEmail = new Map<string, string>();
      {
        let page = 1;
        const perPage = 200;
        while (true) {
          const { data: pageData, error: listError } = await admin.auth.admin.listUsers({ page, perPage });
          if (listError) return jsonResponse({ error: listError.message }, 400);
          const users = pageData?.users ?? [];
          for (const u of users) {
            if (u.email) authUserIdByEmail.set(u.email.toLowerCase(), u.id);
          }
          if (users.length < perPage) break;
          page += 1;
        }
      }

      type ProfileRow = { id: string; full_name: string; role: string; employee_id: string | null; company_id: string };
      const profileById = new Map<string, ProfileRow>();
      const linked = new Set<string>(
        (linkedProfiles ?? []).map((p: { employee_id: string | null }) => p.employee_id as string)
      );
      for (const p of (companyProfiles ?? []) as ProfileRow[]) {
        profileById.set(p.id, p);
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

      const employees = (employeesData ?? []) as { id: string; full_name: string; is_special: boolean }[];
      let created = 0;
      let linkedExisting = 0;
      let skipped = 0;
      const errors: string[] = [];

      // Cruza una cuenta de auth existente con el empleado (vínculo por profile.employee_id).
      const linkExistingAccount = async (empId: string, empName: string, authUserId: string, email: string): Promise<void> => {
        let profRow = profileById.get(authUserId);
        if (!profRow) {
          const { data: anyProfile } = await admin
            .from("profiles")
            .select("id, full_name, role, employee_id, company_id")
            .eq("id", authUserId)
            .maybeSingle();
          if (anyProfile) profRow = anyProfile as ProfileRow;
        }
        if (profRow) {
          if (profRow.company_id !== companyId) {
            errors.push(`${empName}: el correo ${email} ya pertenece a otra empresa`);
            return;
          }
          if (profRow.employee_id) {
            if (profRow.employee_id === empId) {
              skipped++;
              linked.add(empId);
            } else {
              errors.push(`${empName}: el correo ${email} ya está vinculado a otro empleado`);
            }
            return;
          }
          // Vincular cuenta existente sin alterar su rol actual.
          const { error: linkError } = await admin.from("profiles").update({ employee_id: empId }).eq("id", profRow.id);
          if (linkError) {
            errors.push(`${empName}: ${linkError.message}`);
            return;
          }
          linked.add(empId);
          linkedExisting++;
          return;
        }
        // Cuenta de auth sin perfil: crear el perfil vinculado al empleado.
        const { error: insertError } = await admin.from("profiles").insert({
          id: authUserId,
          full_name: empName,
          role: "empleado",
          employee_id: empId,
          company_id: companyId,
        });
        if (insertError) {
          errors.push(`${empName}: ${insertError.message}`);
          return;
        }
        linked.add(empId);
        linkedExisting++;
      };

      for (const emp of employees) {
        if (linked.has(emp.id)) {
          skipped++;
          continue;
        }
        const email = deriveEmail(emp.full_name, companyName).toLowerCase();
        const password = derivePassword(emp.full_name);

        const existingAuthId = authUserIdByEmail.get(email);
        if (existingAuthId) {
          await linkExistingAccount(emp.id, emp.full_name, existingAuthId, email);
          continue;
        }

        const { data: createdAuth, error: createError } = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: emp.full_name,
            role: "empleado",
            employee_id: emp.id,
            company_id: companyId,
          },
        });
        if (createError) {
          errors.push(`${emp.full_name}: ${createError.message}`);
          continue;
        }
        if (createdAuth?.user?.id) authUserIdByEmail.set(email, createdAuth.user.id);
        created++;
        linked.add(emp.id);
      }

      return jsonResponse({
        created,
        linked: linkedExisting,
        skipped,
        totalEmployees: employees.length,
        specialEmployees: employees.filter((e) => e.is_special).length,
        errorCount: errors.length,
        errors: errors.slice(0, 50),
      });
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
