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

    const { token, answers } = (await req.json()) as { token: string; answers: AnswerInput[] };
    if (!token || !Array.isArray(answers) || answers.length === 0) {
      return jsonResponse({ error: "Faltan las respuestas de la encuesta" }, 400);
    }

    const { data: plan, error: planError } = await admin
      .from("client_loyalty_plans")
      .select("id, survey_link_disabled")
      .eq("survey_token", token)
      .maybeSingle();

    if (planError || !plan) {
      return jsonResponse({ error: "No se encontró la encuesta solicitada" }, 404);
    }

    if (plan.survey_link_disabled) {
      return jsonResponse({ error: "Este enlace ya fue utilizado y no está disponible" }, 400);
    }

    const optionIds = answers.map((a) => a.option_id).filter((id): id is string => !!id);
    let scoreByOption: Record<string, number> = {};
    if (optionIds.length > 0) {
      const { data: optionRows } = await admin
        .from("interview_question_options")
        .select("id, score")
        .in("id", optionIds);
      scoreByOption = Object.fromEntries((optionRows ?? []).map((o) => [o.id, o.score]));
    }

    const rows = answers
      .filter((a) => a.option_id || (a.answer_text && a.answer_text.trim()))
      .map((a) => ({
        loyalty_plan_id: plan.id,
        question_id: a.question_id,
        option_id: a.option_id || null,
        answer_text: a.answer_text || null,
        score: a.option_id ? scoreByOption[a.option_id] ?? null : null,
      }));

    if (rows.length === 0) {
      return jsonResponse({ error: "No se recibió ninguna respuesta válida" }, 400);
    }

    const { error: insertError } = await admin.from("client_survey_responses").insert(rows);
    if (insertError) {
      return jsonResponse({ error: insertError.message }, 400);
    }

    const { error: updateError } = await admin
      .from("client_loyalty_plans")
      .update({ survey_completed_at: new Date().toISOString(), survey_link_disabled: true })
      .eq("id", plan.id);
    if (updateError) {
      return jsonResponse({ error: updateError.message }, 400);
    }

    await admin.from("client_loyalty_events").insert({
      loyalty_plan_id: plan.id,
      event_type: "encuesta_respondida",
      description: "El cliente respondió la encuesta de percepción del servicio.",
    });

    return jsonResponse({ success: true });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
