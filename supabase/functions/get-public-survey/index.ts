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

    const { token } = await req.json();
    if (!token) {
      return jsonResponse({ error: "Falta el token de la encuesta" }, 400);
    }

    const { data: plan, error: planError } = await admin
      .from("client_loyalty_plans")
      .select("*, loyalty_types(name, interview_type_id)")
      .eq("survey_token", token)
      .maybeSingle();

    if (planError || !plan) {
      return jsonResponse({ error: "No se encontró la encuesta solicitada" }, 404);
    }

    if (plan.survey_link_disabled) {
      return jsonResponse(
        { error: "Esta encuesta ya fue respondida. ¡Gracias por tu participación anterior!" },
        400
      );
    }

    const loyaltyType = (plan as { loyalty_types?: { name?: string; interview_type_id?: string | null } })
      .loyalty_types;
    const interviewTypeId = loyaltyType?.interview_type_id ?? null;

    const [clientRes, companyRes] = await Promise.all([
      admin.from("clients").select("id, name, contact_name").eq("id", plan.client_id).maybeSingle(),
      admin.from("company_profile").select("legal_name, logo_url").eq("company_id", plan.company_id).maybeSingle(),
    ]);

    let questions: unknown[] = [];
    let optionsByQuestion: Record<string, unknown[]> = {};
    if (interviewTypeId) {
      const questionsRes = await admin
        .from("interview_questions")
        .select("*")
        .eq("interview_type_id", interviewTypeId)
        .eq("status", "activo")
        .order("sort_order");
      questions = questionsRes.data ?? [];
      const questionIds = (questions as { id: string }[]).map((q) => q.id);
      if (questionIds.length > 0) {
        const optionsRes = await admin
          .from("interview_question_options")
          .select("*")
          .in("question_id", questionIds)
          .order("sort_order");
        const grouped: Record<string, unknown[]> = {};
        for (const opt of optionsRes.data ?? []) {
          const qId = (opt as { question_id: string }).question_id;
          grouped[qId] = grouped[qId] || [];
          grouped[qId].push(opt);
        }
        optionsByQuestion = grouped;
      }
    }

    return jsonResponse({
      plan: {
        id: plan.id,
        survey_completed_at: plan.survey_completed_at,
      },
      client: clientRes.data,
      company: companyRes.data,
      loyaltyTypeName: loyaltyType?.name ?? null,
      questions,
      optionsByQuestion,
    });
  } catch (err) {
    return jsonResponse({ error: (err as Error).message }, 500);
  }
});
