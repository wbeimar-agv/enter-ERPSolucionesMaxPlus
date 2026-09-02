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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { token, identifier, answers } = (await req.json()) as {
      token: string;
      identifier: string;
      answers: AnswerInput[];
    };
    if (!token || !identifier || !Array.isArray(answers) || answers.length === 0) {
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
