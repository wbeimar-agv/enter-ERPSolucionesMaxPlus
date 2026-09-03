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

interface ResolvedPerson {
  id: string;
  name: string;
  identifier: string;
}

// Resuelve una persona por su identificación (documento para empleados, NIT para
// clientes) contra la tabla correspondiente. Coincidencia exacta primero; si no
// hay, comparación normalizada (mayúsculas/sin espacios) sobre registros activos.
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

    const { token, shareToken, identifier } = await req.json();

    // ===== MODO ENLACE COMPARTIDO =====
    if (shareToken) {
      const { data: survey, error: sErr } = await admin
        .from("sgsst_surveys")
        .select("id, title, description, status, audience, share_enabled")
        .eq("share_token", shareToken)
        .maybeSingle();

      if (sErr || !survey || !survey.share_enabled) {
        return jsonResponse({ error: "No se encontró la encuesta solicitada" }, 404);
      }
      if (survey.status === "cerrada") {
        return jsonResponse({ error: "La encuesta ya está cerrada y no admite respuestas" }, 400);
      }

      if (!identifier) {
        return jsonResponse({
          needsIdentifier: true,
          shared: true,
          audience: survey.audience,
          surveyTitle: survey.title,
          surveyDescription: survey.description ?? null,
        });
      }

      const person = await resolvePerson(admin, survey.audience, identifier);
      if (!person) {
        return jsonResponse(
          { error: "La identificación no corresponde a un destinatario activo de esta encuesta" },
          400
        );
      }

      // ¿Ya respondió? Busca un destinatario existente para esta persona+encuesta.
      const personCol = survey.audience === "empleado" ? "employee_id" : "client_id";
      const { data: existing } = await admin
        .from("sgsst_survey_respondents")
        .select("id, link_disabled, submitted_at, respondent_name")
        .eq("survey_id", survey.id)
        .eq(personCol, person.id)
        .maybeSingle();

      if (existing?.link_disabled) {
        return jsonResponse({
          alreadyAnswered: true,
          shared: true,
          surveyTitle: survey.title,
          respondentName: existing.respondent_name ?? person.name,
          submittedAt: existing.submitted_at,
          audience: survey.audience,
        });
      }

      const questionsRes = await admin
        .from("sgsst_survey_questions")
        .select("*")
        .eq("survey_id", survey.id)
        .order("sort_order");
      const questions = questionsRes.data ?? [];

      let optionsByQuestion: Record<string, unknown[]> = {};
      const questionIds = (questions as { id: string }[]).map((q) => q.id);
      if (questionIds.length > 0) {
        const optionsRes = await admin
          .from("sgsst_survey_options")
          .select("*")
          .in("question_id", questionIds)
          .order("sort_order");
        const grouped: Record<string, unknown[]> = {};
        for (const opt of optionsRes.data ?? []) {
          const qId = (opt as { question_id: string }).question_id;
          (grouped[qId] = grouped[qId] || []).push(opt);
        }
        optionsByQuestion = grouped;
      }

      return jsonResponse({
        alreadyAnswered: false,
        shared: true,
        surveyTitle: survey.title,
        surveyDescription: survey.description ?? null,
        audience: survey.audience,
        respondentName: person.name,
        questions,
        optionsByQuestion,
      });
    }

    // ===== MODO ENLACE INDIVIDUAL (por destinatario) =====
    if (!token) {
      return jsonResponse({ error: "Falta el token de la encuesta" }, 400);
    }

    const { data: respondent, error: rErr } = await admin
      .from("sgsst_survey_respondents")
      .select("id, survey_id, identifier, respondent_name, link_disabled, submitted_at, audience")
      .eq("public_token", token)
      .maybeSingle();

    if (rErr || !respondent) {
      return jsonResponse({ error: "No se encontró la encuesta solicitada" }, 404);
    }

    const { data: survey } = await admin
      .from("sgsst_surveys")
      .select("title, description, status, audience")
      .eq("id", respondent.survey_id)
      .maybeSingle();

    if (respondent.link_disabled) {
      return jsonResponse({
        alreadyAnswered: true,
        surveyTitle: survey?.title ?? "Encuesta",
        respondentName: respondent.respondent_name,
        submittedAt: respondent.submitted_at,
        audience: respondent.audience,
      });
    }

    if (!identifier) {
      return jsonResponse({
        needsIdentifier: true,
        audience: respondent.audience,
        surveyTitle: survey?.title ?? "Encuesta",
      });
    }

    if (normalize(identifier) !== normalize(respondent.identifier)) {
      return jsonResponse(
        { error: "El número de identificación no coincide con el destinatario de este enlace" },
        400
      );
    }

    if (survey && survey.status === "cerrada") {
      return jsonResponse({ error: "La encuesta ya está cerrada y no admite respuestas" }, 400);
    }

    const questionsRes = await admin
      .from("sgsst_survey_questions")
      .select("*")
      .eq("survey_id", respondent.survey_id)
      .order("sort_order");
    const questions = questionsRes.data ?? [];

    let optionsByQuestion: Record<string, unknown[]> = {};
    const questionIds = (questions as { id: string }[]).map((q) => q.id);
    if (questionIds.length > 0) {
      const optionsRes = await admin
        .from("sgsst_survey_options")
        .select("*")
        .in("question_id", questionIds)
        .order("sort_order");
      const grouped: Record<string, unknown[]> = {};
      for (const opt of optionsRes.data ?? []) {
        const qId = (opt as { question_id: string }).question_id;
        (grouped[qId] = grouped[qId] || []).push(opt);
      }
      optionsByQuestion = grouped;
    }

    return jsonResponse({
      alreadyAnswered: false,
      surveyTitle: survey?.title ?? "Encuesta",
      surveyDescription: survey?.description ?? null,
      audience: respondent.audience,
      respondentName: respondent.respondent_name,
      questions,
      optionsByQuestion,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
