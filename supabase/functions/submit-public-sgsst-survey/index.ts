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

const normalize = (s: string | null | undefined) =>
  (s ?? "").trim().toUpperCase().replace(/\s+/g, "");

interface AnswerInput {
  question_id: string;
  option_id?: string | null;
  answer_text?: string | null;
}

interface ResolvedPerson {
  id: string;
  name: string;
  identifier: string;
}

async function resolvePerson(
  admin: ReturnType<typeof createClient>,
  audience: "empleado" | "cliente",
  identifier: string
): Promise<ResolvedPerson | null> {
  const norm = normalize(identifier);
  if (!norm) return null;

  if (audience === "empleado") {
    const { data: exact } = await admin
      .from("employees")
      .select("id, full_name, document_id")
      .eq("document_id", identifier)
      .eq("status", "activo")
      .maybeSingle();
    if (exact) {
      return { id: exact.id, name: exact.full_name, identifier: exact.document_id };
    }
    const { data: rows } = await admin
      .from("employees")
      .select("id, full_name, document_id")
      .eq("status", "activo")
      .limit(10000);
    const m = (rows ?? []).find((r) => normalize(r.document_id) === norm);
    return m ? { id: m.id, name: m.full_name, identifier: m.document_id } : null;
  }

  const { data: exact } = await admin
    .from("clients")
    .select("id, name, nit")
    .eq("nit", identifier)
    .eq("status", "activo")
    .maybeSingle();
  if (exact) {
    return { id: exact.id, name: exact.name, identifier: exact.nit };
  }
  const { data: rows } = await admin
    .from("clients")
    .select("id, name, nit")
    .eq("status", "activo")
    .limit(10000);
  const m = (rows ?? []).find((r) => normalize(r.nit) === norm);
  return m ? { id: m.id, name: m.name, identifier: m.nit } : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { token, shareToken, identifier, answers } = (await req.json()) as {
      token?: string;
      shareToken?: string;
      identifier?: string;
      answers: AnswerInput[];
    };

    if (!Array.isArray(answers) || answers.length === 0) {
      return jsonResponse({ error: "Faltan datos para registrar las respuestas" }, 400);
    }

    // ===== MODO ENLACE COMPARTIDO =====
    if (shareToken) {
      if (!identifier) {
        return jsonResponse({ error: "Debes ingresar tu identificación" }, 400);
      }
      const { data: survey, error: sErr } = await admin
        .from("sgsst_surveys")
        .select("id, company_id, title, status, audience, share_enabled")
        .eq("share_token", shareToken)
        .maybeSingle();

      if (sErr || !survey || !survey.share_enabled) {
        return jsonResponse({ error: "No se encontró la encuesta solicitada" }, 404);
      }
      if (survey.status === "cerrada") {
        return jsonResponse({ error: "La encuesta ya está cerrada y no admite respuestas" }, 400);
      }

      const person = await resolvePerson(admin, survey.audience, identifier);
      if (!person) {
        return jsonResponse(
          { error: "La identificación no corresponde a un destinatario activo de esta encuesta" },
          400
        );
      }

      const personCol = survey.audience === "empleado" ? "employee_id" : "client_id";
      const { data: existing } = await admin
        .from("sgsst_survey_respondents")
        .select("id, link_disabled")
        .eq("survey_id", survey.id)
        .eq(personCol, person.id)
        .maybeSingle();

      if (existing?.link_disabled) {
        return jsonResponse({ error: "Esta encuesta ya fue respondida con esta identificación" }, 400);
      }

      let respondentId = existing?.id;
      if (!respondentId) {
        const { data: created, error: cErr } = await admin
          .from("sgsst_survey_respondents")
          .insert({
            survey_id: survey.id,
            company_id: survey.company_id,
            audience: survey.audience,
            employee_id: survey.audience === "empleado" ? person.id : null,
            client_id: survey.audience === "cliente" ? person.id : null,
            identifier: person.identifier,
            respondent_name: person.name,
            public_token: crypto.randomUUID(),
          })
          .select("id")
          .single();
        if (cErr || !created) {
          return jsonResponse({ error: cErr?.message ?? "No se pudo registrar el destinatario" }, 400);
        }
        respondentId = created.id;
      }

      const optionIds = answers.map((a) => a.option_id).filter((id): id is string => !!id);
      let valueByOption: Record<string, number | null> = {};
      if (optionIds.length > 0) {
        const { data: optRows } = await admin
          .from("sgsst_survey_options")
          .select("id, option_value")
          .in("id", optionIds);
        valueByOption = Object.fromEntries(
          (optRows ?? []).map((o: { id: string; option_value: number | null }) => [o.id, o.option_value])
        );
      }

      const rows = answers
        .filter((a) => a.option_id || (a.answer_text && a.answer_text.trim()))
        .map((a) => ({
          company_id: survey.company_id,
          respondent_id: respondentId,
          survey_id: survey.id,
          question_id: a.question_id,
          option_id: a.option_id || null,
          answer_text: a.answer_text || null,
          option_value: a.option_id ? valueByOption[a.option_id] ?? null : null,
        }));

      if (rows.length === 0) {
        return jsonResponse({ error: "No se recibió ninguna respuesta válida" }, 400);
      }

      const { error: insErr } = await admin.from("sgsst_survey_answers").insert(rows);
      if (insErr) {
        return jsonResponse({ error: insErr.message }, 400);
      }

      const { error: updErr } = await admin
        .from("sgsst_survey_respondents")
        .update({ link_disabled: true, submitted_at: new Date().toISOString() })
        .eq("id", respondentId);
      if (updErr) {
        return jsonResponse({ error: updErr.message }, 400);
      }

      return jsonResponse({ success: true });
    }

    // ===== MODO ENLACE INDIVIDUAL (por destinatario) =====
    if (!token || !identifier) {
      return jsonResponse({ error: "Faltan datos para registrar las respuestas" }, 400);
    }

    const { data: respondent, error: rErr } = await admin
      .from("sgsst_survey_respondents")
      .select("id, survey_id, company_id, identifier, link_disabled")
      .eq("public_token", token)
      .maybeSingle();

    if (rErr || !respondent) {
      return jsonResponse({ error: "No se encontró la encuesta solicitada" }, 404);
    }
    if (respondent.link_disabled) {
      return jsonResponse({ error: "Este enlace ya fue utilizado y no está disponible" }, 400);
    }
    if (normalize(identifier) !== normalize(respondent.identifier)) {
      return jsonResponse(
        { error: "El número de identificación no coincide con el destinatario de este enlace" },
        400
      );
    }

    const optionIds = answers.map((a) => a.option_id).filter((id): id is string => !!id);
    let valueByOption: Record<string, number | null> = {};
    if (optionIds.length > 0) {
      const { data: optRows } = await admin
        .from("sgsst_survey_options")
        .select("id, option_value")
        .in("id", optionIds);
      valueByOption = Object.fromEntries(
        (optRows ?? []).map((o: { id: string; option_value: number | null }) => [o.id, o.option_value])
      );
    }

    const rows = answers
      .filter((a) => a.option_id || (a.answer_text && a.answer_text.trim()))
      .map((a) => ({
        company_id: respondent.company_id,
        respondent_id: respondent.id,
        survey_id: respondent.survey_id,
        question_id: a.question_id,
        option_id: a.option_id || null,
        answer_text: a.answer_text || null,
        option_value: a.option_id ? valueByOption[a.option_id] ?? null : null,
      }));

    if (rows.length === 0) {
      return jsonResponse({ error: "No se recibió ninguna respuesta válida" }, 400);
    }

    const { error: insErr } = await admin.from("sgsst_survey_answers").insert(rows);
    if (insErr) {
      return jsonResponse({ error: insErr.message }, 400);
    }

    const { error: updErr } = await admin
      .from("sgsst_survey_respondents")
      .update({ link_disabled: true, submitted_at: new Date().toISOString() })
      .eq("id", respondent.id);
    if (updErr) {
      return jsonResponse({ error: updErr.message }, 400);
    }

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
