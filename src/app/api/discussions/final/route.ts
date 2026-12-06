import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maximumStatementLength = 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }
    if (
      !isRecord(payload) ||
      typeof payload.discussionSessionId !== "string" ||
      !uuidPattern.test(payload.discussionSessionId) ||
      typeof payload.optionId !== "string" ||
      !uuidPattern.test(payload.optionId) ||
      typeof payload.statement !== "string"
    ) {
      return errorResponse("최종 생각을 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const statement = payload.statement.trim();
    if (hasCrisisSignal(statement)) return errorResponse(crisisSupportText, "CRISIS_SUPPORT", 422);
    if (!statement) {
      return errorResponse("최종 생각을 한 문장으로 적어 주세요.", "EMPTY_STATEMENT", 400);
    }
    if (statement.length > maximumStatementLength) {
      return errorResponse("최종 생각은 1,000자 이내로 적어 주세요.", "STATEMENT_TOO_LONG", 413);
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id")
      .eq("id", payload.discussionSessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify final discussion:", sessionError.message);
      return errorResponse("토론을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("토론을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    const [
      { data: option, error: optionError },
      { data: result, error: resultError },
      { data: selection, error: selectionError },
    ] = await Promise.all([
      client
        .from("question_options")
        .select("id")
        .eq("id", payload.optionId)
        .eq("question_id", session.question_id)
        .maybeSingle(),
      client
        .from("discussion_results")
        .select(
          "id, initial_option_id, initial_reason, provisional_option_id, provisional_reason, reflection_note, reflection_draft, comparison_commonality, comparison_difference",
        )
        .eq("discussion_session_id", session.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      client
        .from("perspective_selections")
        .select("discussion_session_id")
        .eq("discussion_session_id", session.id)
        .maybeSingle(),
    ]);

    const queryError = optionError ?? resultError ?? selectionError;
    if (queryError) {
      console.error("Could not validate final thought:", queryError.message);
      return errorResponse("토론 정보를 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!option) {
      return errorResponse("해당 질문의 선택지를 골라 주세요.", "INVALID_OPTION", 400);
    }
    if (
      !result?.id ||
      !result.initial_option_id ||
      !result.initial_reason?.trim() ||
      !result.provisional_option_id ||
      !result.provisional_reason?.trim()
    ) {
      return errorResponse("처음과 잠정 입장을 먼저 저장해 주세요.", "DISCUSSION_INCOMPLETE", 409);
    }
    if (
      !result.reflection_note?.trim() ||
      !result.reflection_draft?.trim() ||
      !result.comparison_commonality?.trim() ||
      !result.comparison_difference?.trim()
    ) {
      return errorResponse(
        "Reflection Agent로 생각을 정리한 뒤 최종 생각을 확인해 주세요.",
        "REFLECTION_REQUIRED",
        409,
      );
    }
    if (!selection) {
      return errorResponse(
        "실제 의견을 선택하거나 참고 관점으로 살펴본 뒤 마무리해 주세요.",
        "PERSPECTIVE_REQUIRED",
        409,
      );
    }

    const { data: completion, error: completionError } = await client.rpc(
      "complete_discussion",
      {
        p_discussion_session_id: session.id,
        p_option_id: option.id,
        p_statement: statement,
      },
    );

    if (completionError) {
      console.error("Could not complete discussion atomically:", completionError.message);
      return errorResponse("최종 생각과 사유의 탑 벽돌을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const completedDiscussion = completion?.[0];
    if (!completedDiscussion) {
      return errorResponse("완료된 토론 벽돌을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      {
        completed: true,
        completedAt: completedDiscussion.result_completed_at,
        brickId: completedDiscussion.result_brick_id,
        brickCreatedAt: completedDiscussion.result_brick_created_at,
        brickAdded: completedDiscussion.brick_added,
        finalOptionId: option.id,
        finalStatement: statement,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected final thought error:", error);
    return errorResponse("토론을 완료하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
