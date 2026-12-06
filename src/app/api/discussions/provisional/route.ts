import { offTopicReply, legacyOffTopicReply, clarificationPrefix } from "@/lib/discussion-progress";
import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { extractPublicStatementKeywords } from "@/lib/agents/agora-analysis";
import { ChatProviderError } from "@/lib/llm/types";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maximumReasonLength = 2000;
const maximumStatementLength = 300;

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
      typeof payload.reason !== "string" ||
      typeof payload.publicationConsent !== "boolean" ||
      typeof payload.statisticsConsent !== "boolean" ||
      (payload.publicStatement !== null &&
        typeof payload.publicStatement !== "string")
    ) {
      return errorResponse("잠정 입장 정보를 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const reason = payload.reason.trim();
    if (hasCrisisSignal(reason)) return Response.json({ error: crisisSupportText, code: "CRISIS_SUPPORT" }, { status: 422 });
    const publicStatement =
      typeof payload.publicStatement === "string"
        ? payload.publicStatement.trim()
        : "";

    if (!reason) {
      return errorResponse("잠정 입장을 선택한 이유를 적어 주세요.", "EMPTY_REASON", 400);
    }
    if (reason.length > maximumReasonLength) {
      return errorResponse("이유는 2,000자 이내로 적어 주세요.", "REASON_TOO_LONG", 413);
    }
    if (hasCrisisSignal(publicStatement)) return Response.json({ error: crisisSupportText, code: "CRISIS_SUPPORT" }, { status: 422 });
    if (payload.publicationConsent && !publicStatement) {
      return errorResponse(
        "공개에 동의하려면 공개할 한 문장을 직접 작성해 주세요.",
        "PUBLIC_STATEMENT_REQUIRED",
        400,
      );
    }
    if (publicStatement.length > maximumStatementLength) {
      return errorResponse("공개 문장은 300자 이내로 적어 주세요.", "STATEMENT_TOO_LONG", 413);
    }

    let keywords: string[] = [];
    if (payload.publicationConsent) {
      try {
        keywords = await extractPublicStatementKeywords(publicStatement);
      } catch (error) {
        if (error instanceof ChatProviderError) {
          return errorResponse(
            "키워드를 확인하지 못해 의견을 아직 공개하지 않았습니다. 잠시 후 다시 시도해 주세요.",
            error.code,
            error.status,
          );
        }
        throw error;
      }
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id, current_step, completed_at")
      .eq("id", payload.discussionSessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify provisional discussion:", sessionError.message);
      return errorResponse("토론을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("토론을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    if (session.completed_at || session.current_step >= 5) return errorResponse("이미 다음 단계로 이동한 토론입니다.", "DISCUSSION_COMPLETED", 409);
    const { data: chat, error: chatError } = await client.from("chat_sessions").select("id").eq("discussion_session_id", session.id).eq("user_id", user.id).maybeSingle();
    if (chatError || !chat) return errorResponse("대화 기록을 확인해 주세요.", "DISCUSSION_INCOMPLETE", 409);
    const { count, error: countError } = await client.from("messages").select("id", { count: "exact", head: true }).eq("chat_session_id", chat.id).eq("role", "assistant").neq("content", offTopicReply).neq("content", legacyOffTopicReply).not("content", "like", clarificationPrefix + "%");
    if (countError || (count ?? 0) < 4) return errorResponse("반례에 대한 답변까지 마친 뒤 저장해 주세요.", "DISCUSSION_INCOMPLETE", 409);

    const [{ data: option, error: optionError }, { data: existing, error: resultError }] =
      await Promise.all([
        client
          .from("question_options")
          .select("id")
          .eq("id", payload.optionId)
          .eq("question_id", session.question_id)
          .maybeSingle(),
        client
          .from("discussion_results")
          .select("id, initial_option_id, initial_reason")
          .eq("discussion_session_id", session.id)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

    if (optionError || resultError) {
      console.error(
        "Could not verify provisional answer:",
        optionError?.message ?? resultError?.message,
      );
      return errorResponse("답변을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!option) {
      return errorResponse("해당 질문의 선택지를 골라 주세요.", "INVALID_OPTION", 400);
    }
    if (!existing?.id || !existing.initial_option_id || !existing.initial_reason) {
      return errorResponse(
        "처음 선택과 판단 이유를 먼저 저장해 주세요.",
        "INITIAL_ANSWER_REQUIRED",
        409,
      );
    }

    const saved = await client
      .from("discussion_results")
      .update({
        provisional_option_id: option.id,
        provisional_reason: reason,
        public_statement: payload.publicationConsent ? publicStatement : null,
        statistics_consent: payload.statisticsConsent,
        publication_consent: payload.publicationConsent,
        reason_publication_consent: false,
        public_reason: null,
      })
      .eq("id", existing.id)
      .eq("user_id", user.id)
      .select("id")
      .single();

    if (saved.error) {
      console.error("Could not save provisional answer:", saved.error.message);
      return errorResponse("잠정 입장을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const updatedSession = await client
      .from("discussion_sessions")
      .update({ current_step: 4 })
      .eq("id", session.id)
      .eq("user_id", user.id)
      .select("id")
      .single();

    if (updatedSession.error) {
      console.error("Could not update provisional discussion step:", updatedSession.error.message);
      return errorResponse("토론 단계를 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    if (payload.publicationConsent) {
      const serviceClient = createServiceRoleSupabaseClient();
      const post = await serviceClient.from("eponymoi_posts").upsert(
        {
          question_id: session.question_id,
          source_result_id: saved.data.id,
          option_id: option.id,
          public_statement: publicStatement,
          public_reason: null,
          reason_publication_consent: false,
          keywords,
        },
        { onConflict: "source_result_id" },
      );

      if (post.error) {
        console.error("Could not publish consented Eponymoi opinion:", post.error.message);
        return errorResponse("동의한 의견을 공개하지 못했습니다.", "PUBLICATION_ERROR", 500);
      }
    }

    return Response.json(
      { resultId: saved.data.id, currentStep: 4, published: payload.publicationConsent },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof ChatProviderError) {
      return errorResponse(
        "키워드를 확인하지 못해 의견을 아직 공개하지 않았습니다. 잠시 후 다시 시도해 주세요.",
        error.code,
        error.status,
      );
    }
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }

    console.error("Unexpected provisional answer error:", error);
    return errorResponse("잠정 입장을 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
