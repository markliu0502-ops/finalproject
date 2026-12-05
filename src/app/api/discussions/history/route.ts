import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function GET() {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client, user } = authentication.value;
    const { data: sessions, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id, current_step, created_at, completed_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (sessionError) {
      console.error("Could not load discussion history:", sessionError.message);
      return errorResponse("토론 히스토리를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!sessions.length) {
      return Response.json(
        { discussions: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const sessionIds = sessions.map((session) => session.id);
    const questionIds = [...new Set(sessions.map((session) => session.question_id))];
    const [
      { data: questions, error: questionError },
      { data: results, error: resultError },
    ] = await Promise.all([
      client
        .from("daily_questions")
        .select("id, title, scenario, question_text, is_test_question")
        .in("id", questionIds),
      client
        .from("discussion_results")
        .select(
          "id, discussion_session_id, question_id, initial_option_id, initial_reason, provisional_option_id, provisional_reason, final_option_id, final_statement, related_perspectives",
        )
        .in("discussion_session_id", sessionIds),
    ]);

    if (questionError || resultError) {
      console.error(
        "Could not load discussion history details:",
        questionError?.message ?? resultError?.message,
      );
      return errorResponse("토론 히스토리를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const resultIds = (results ?? []).map((result) => result.id);
    const [
      { data: options, error: optionError },
      { data: bricks, error: brickError },
    ] = await Promise.all([
      client
        .from("question_options")
        .select("id, option_text")
        .in("question_id", questionIds),
      resultIds.length
        ? client
            .from("thought_bricks")
            .select("id, discussion_result_id, created_at")
            .in("discussion_result_id", resultIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (optionError || brickError) {
      console.error(
        "Could not load discussion history options:",
        optionError?.message ?? brickError?.message,
      );
      return errorResponse("토론 히스토리의 선택지를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const questionById = new Map((questions ?? []).map((question) => [question.id, question]));
    const resultBySessionId = new Map(
      (results ?? []).map((result) => [result.discussion_session_id, result]),
    );
    const optionText = new Map((options ?? []).map((option) => [option.id, option.option_text]));
    const brickByResultId = new Map(
      (bricks ?? []).map((brick) => [brick.discussion_result_id, brick]),
    );

    const discussions = sessions.map((session) => {
      const question = questionById.get(session.question_id);
      const result = resultBySessionId.get(session.id);
      const brick = result ? brickByResultId.get(result.id) : null;

      return {
        id: session.id,
        createdAt: session.created_at,
        completedAt: session.completed_at,
        currentStep: session.current_step,
        question: question
          ? {
              title: question.title,
              scenario: question.scenario,
              text: question.question_text,
              isTestQuestion: question.is_test_question,
            }
          : null,
        initialChoice: result?.initial_option_id
          ? optionText.get(result.initial_option_id) ?? null
          : null,
        initialReason: result?.initial_reason ?? null,
        finalChoice: result?.final_option_id
          ? optionText.get(result.final_option_id) ?? null
          : null,
        finalStatement: result?.final_statement ?? null,
        relatedPerspectives:
          question?.is_test_question && result
            ? result.related_perspectives
            : [],
        tombstone: brick
          ? { id: brick.id, createdAt: brick.created_at }
          : null,
      };
    });

    return Response.json(
      { discussions },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected discussion history error:", error);
    return errorResponse("토론 히스토리를 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
