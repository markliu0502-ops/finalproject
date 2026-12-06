import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { generateCounterargumentQuestion } from "@/lib/agents/counterargument";
import { ChatProviderError } from "@/lib/llm/types";
import { toConversationPreferences } from "@/lib/preferences";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const requestMessage = "다른 상황에서도 내 판단 기준을 살펴보고 싶어요.";
type StoredMessage = Database["public"]["Tables"]["messages"]["Row"];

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
      typeof payload.clientMessageId !== "string" ||
      !uuidPattern.test(payload.clientMessageId)
    ) {
      return errorResponse("토론 정보를 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id")
      .eq("id", payload.discussionSessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify counterargument session:", sessionError.message);
      return errorResponse("토론을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("토론을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    const { data: result, error: resultError } = await client
      .from("discussion_results")
      .select("initial_option_id, initial_reason")
      .eq("discussion_session_id", session.id)
      .maybeSingle();

    if (resultError) {
      console.error("Could not load initial judgment:", resultError.message);
      return errorResponse("처음 답변을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!result?.initial_option_id || !result.initial_reason) {
      return errorResponse(
        "먼저 선택과 판단 이유를 저장해 주세요.",
        "INITIAL_ANSWER_REQUIRED",
        409,
      );
    }

    const [{ data: question, error: questionError }, { data: option, error: optionError }] =
      await Promise.all([
        client
          .from("daily_questions")
          .select("scenario, counterexample")
          .eq("id", session.question_id)
          .single(),
        client
          .from("question_options")
          .select("option_text")
          .eq("id", result.initial_option_id)
          .eq("question_id", session.question_id)
          .single(),
      ]);

    if (questionError || optionError || !question || !option) {
      console.error(
        "Could not load counterargument context:",
        questionError?.message ?? optionError?.message,
      );
      return errorResponse("질문 정보를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const { data: chatSession, error: chatSessionError } = await client
      .from("chat_sessions")
      .select("id")
      .eq("discussion_session_id", session.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (chatSessionError) {
      console.error("Could not load discussion chat:", chatSessionError.message);
      return errorResponse("대화방을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!chatSession) {
      return errorResponse(
        "먼저 이 토론의 AI 대화를 시작해 주세요.",
        "CHAT_SESSION_REQUIRED",
        409,
      );
    }

    let userMessage: StoredMessage | null = null;
    const existing = await client
      .from("messages")
      .select(
        "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
      )
      .eq("chat_session_id", chatSession.id)
      .eq("client_message_id", payload.clientMessageId)
      .maybeSingle();

    if (existing.error) {
      console.error("Could not check duplicate counterargument:", existing.error.message);
      return errorResponse("요청을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (existing.data) {
      if (existing.data.role !== "user" || existing.data.content !== requestMessage) {
        return errorResponse("이미 사용한 전송 식별자입니다.", "DUPLICATE_MESSAGE", 409);
      }
      userMessage = existing.data;
    } else {
      const inserted = await client
        .from("messages")
        .insert({
          chat_session_id: chatSession.id,
          role: "user",
          content: requestMessage,
          client_message_id: payload.clientMessageId,
        })
        .select(
          "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
        )
        .single();

      if (inserted.error?.code === "23505") {
        const duplicate = await client
          .from("messages")
          .select(
            "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
          )
          .eq("chat_session_id", chatSession.id)
          .eq("client_message_id", payload.clientMessageId)
          .maybeSingle();

        if (duplicate.error || !duplicate.data) {
          return errorResponse(
            "요청이 이미 처리 중입니다. 잠시 후 다시 확인해 주세요.",
            "DUPLICATE_MESSAGE",
            409,
          );
        }
        if (duplicate.data.content !== requestMessage) {
          return errorResponse("이미 사용한 전송 식별자입니다.", "DUPLICATE_MESSAGE", 409);
        }
        userMessage = duplicate.data;
      } else if (inserted.error) {
        console.error("Could not save counterargument request:", inserted.error.message);
        return errorResponse("요청을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
      } else {
        userMessage = inserted.data;
      }
    }

    const { data: savedReply, error: replyError } = await client
      .from("messages")
      .select(
        "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
      )
      .eq("reply_to_message_id", userMessage.id)
      .maybeSingle();

    if (replyError) {
      console.error("Could not check saved counterargument:", replyError.message);
      return errorResponse("대화 기록을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (savedReply) {
      return Response.json(
        { userMessage, assistantMessage: savedReply },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    let serviceClient;
    try {
      serviceClient = createServiceRoleSupabaseClient();
    } catch (error) {
      if (error instanceof SupabaseConfigurationError) {
        return errorResponse(
          "서버의 Supabase 서비스 키를 설정해 주세요.",
          "SUPABASE_NOT_CONFIGURED",
          503,
        );
      }
      throw error;
    }

    const { data: history, error: historyError } = await client
      .from("messages")
      .select("role, content")
      .eq("chat_session_id", chatSession.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(40);

    if (historyError) {
      console.error("Could not load counterargument history:", historyError.message);
      return errorResponse("대화 기록을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const { data: storedPreferences, error: preferencesError } = await client
      .from("user_preferences")
      .select(
        "interests, occupation_status, philosophy_level, conversation_tone, question_difficulty, counterargument_strength, conversation_length",
      )
      .eq("user_id", user.id)
      .maybeSingle();

    if (preferencesError) {
      console.error("Could not load counterargument preferences:", preferencesError.message);
      return errorResponse("대화 설정을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const preferences = storedPreferences
      ? toConversationPreferences(storedPreferences)
      : undefined;

    let questionText: string;
    try {
      questionText = await generateCounterargumentQuestion({
        scenario: question.scenario,
        reviewedCounterexample: question.counterexample,
        selectedOption: option.option_text,
        judgmentReason: result.initial_reason,
        previousAssistantMessages: history
          .filter((message) => message.role === "assistant")
          .map((message) => message.content)
          .slice(0, 8),
        preferences,
      });
    } catch (error) {
      if (error instanceof ChatProviderError) {
        return errorResponse(
          error.code === "CRISIS_SUPPORT" ? error.message : "다른 상황에서 생각을 살펴보지 못했습니다.",
          error.code,
          error.status,
        );
      }
      throw error;
    }

    const assistantInsert = await serviceClient
      .from("messages")
      .insert({
        chat_session_id: chatSession.id,
        role: "assistant",
        content: questionText,
        reply_to_message_id: userMessage.id,
      })
      .select(
        "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
      )
      .single();

    if (assistantInsert.error?.code === "23505") {
      const concurrentReply = await client
        .from("messages")
        .select(
          "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
        )
        .eq("reply_to_message_id", userMessage.id)
        .single();

      if (!concurrentReply.error) {
        return Response.json(
          { userMessage, assistantMessage: concurrentReply.data },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      }
    }

    if (assistantInsert.error) {
      console.error("Could not save counterargument reply:", assistantInsert.error.message);
      return errorResponse("질문을 대화 기록에 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      { userMessage, assistantMessage: assistantInsert.data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof ChatProviderError) {
      return errorResponse(error.code === "CRISIS_SUPPORT" ? error.message : "다른 상황에서 생각을 살펴보지 못했습니다.", error.code, error.status);
    }
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }

    console.error("Unexpected counterargument request error:", error);
    return errorResponse(
      "다른 상황에서 생각을 살펴보지 못했습니다.",
      "INTERNAL_ERROR",
      500,
    );
  }
}
