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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { token, identifier } = await req.json();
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
