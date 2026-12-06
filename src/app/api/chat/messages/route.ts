import { offTopicReply, legacyOffTopicReply, clarificationPrefix, isNonProgressReply } from "@/lib/discussion-progress";
import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { generateChatReply } from "@/lib/llm/chat";
import { ChatProviderError } from "@/lib/llm/types";
import {
  buildPersonalizationInstructions,
  toConversationPreferences,
} from "@/lib/preferences";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const maximumMessageLength = 2000;
const maximumHistoryLength = 40;
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type StoredMessage = Database["public"]["Tables"]["messages"]["Row"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function errorResponse(
  error: string,
  code: string,
  status: number,
): Response {
  return Response.json({ error, code }, { status });
}

export async function GET(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!sessionId || !uuidPattern.test(sessionId)) {
      return errorResponse("대화방을 찾을 수 없습니다.", "INVALID_SESSION", 400);
    }

    const { data: session, error: sessionError } = await authentication.value.client
      .from("chat_sessions")
      .select("id")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify chat session:", sessionError.message);
      return errorResponse("대화방을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("대화방을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    const { data, error } = await authentication.value.client
      .from("messages")
      .select(
        "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
      )
      .eq("chat_session_id", sessionId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      console.error("Could not load chat messages:", error.message);
      return errorResponse("대화 기록을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      { messages: data },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }

    console.error("Unexpected chat history error:", error);
    return errorResponse("대화 기록을 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 16_000) {
      return errorResponse("메시지가 너무 깁니다.", "MESSAGE_TOO_LONG", 413);
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }

    if (!isRecord(payload)) {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }

    const { sessionId, message, clientMessageId } = payload;
    if (
      typeof sessionId !== "string" ||
      !uuidPattern.test(sessionId) ||
      typeof clientMessageId !== "string" ||
      !uuidPattern.test(clientMessageId) ||
      typeof message !== "string"
    ) {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }

    const content = message.trim();
    if (hasCrisisSignal(content)) return Response.json({ error: crisisSupportText, code: "CRISIS_SUPPORT" }, { status: 422 });
    if (!content) {
      return errorResponse("메시지를 입력해 주세요.", "EMPTY_MESSAGE", 400);
    }
    if (content.length > maximumMessageLength) {
      return errorResponse(
        `메시지는 ${maximumMessageLength.toLocaleString("ko-KR")}자 이내로 입력해 주세요.`,
        "MESSAGE_TOO_LONG",
        413,
      );
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("chat_sessions")
      .select("id, discussion_session_id")
      .eq("id", sessionId)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify chat session:", sessionError.message);
      return errorResponse("대화방을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("대화방을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    let completedQuestions: number | undefined;
    if (session.discussion_session_id) {
      const [{ data: discussion, error: discussionError }, { count, error: countError }] = await Promise.all([
        client.from("discussion_sessions").select("completed_at, current_step").eq("id", session.discussion_session_id).eq("user_id", user.id).maybeSingle(),
        client.from("messages").select("id", { count: "exact", head: true }).eq("chat_session_id", sessionId).eq("role", "assistant").neq("content", offTopicReply).neq("content", legacyOffTopicReply).not("content", "like", clarificationPrefix + "%"),
      ]);
      if (discussionError || countError || !discussion) return errorResponse("토론 단계를 확인하지 못했어요.", "DATABASE_ERROR", 500);
      if (discussion.completed_at || discussion.current_step >= 5) return errorResponse("대화 단계가 끝났어요. 최종 정리 화면에서 이어가 주세요.", "DISCUSSION_COMPLETED", 409);
      completedQuestions = count ?? 0;
    }
    let userMessage: StoredMessage | null = null;
    const existing = await client
      .from("messages")
      .select(
        "id, chat_session_id, role, content, client_message_id, reply_to_message_id, created_at",
      )
      .eq("chat_session_id", sessionId)
      .eq("client_message_id", clientMessageId)
      .maybeSingle();

    if (existing.error) {
      console.error("Could not check duplicate message:", existing.error.message);
      return errorResponse("메시지를 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    if (existing.data) {
      if (existing.data.content !== content || existing.data.role !== "user") {
        return errorResponse(
          "이미 사용한 전송 식별자입니다. 다시 시도해 주세요.",
          "DUPLICATE_MESSAGE",
          409,
        );
      }
      userMessage = existing.data;
    } else {
      if (completedQuestions !== undefined && completedQuestions >= 4) return errorResponse("반례 답변까지 완료했어요. 잠정 입장을 저장해 주세요.", "DIALOGUE_FINISHED", 409);
      const inserted = await client
        .from("messages")
        .insert({
          chat_session_id: sessionId,
          role: "user",
          content,
          client_message_id: clientMessageId,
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
          .eq("chat_session_id", sessionId)
          .eq("client_message_id", clientMessageId)
          .maybeSingle();

        if (duplicate.error || !duplicate.data) {
          return errorResponse(
            "메시지가 이미 전송 중입니다. 잠시 후 다시 확인해 주세요.",
            "DUPLICATE_MESSAGE",
            409,
          );
        }
        if (duplicate.data.content !== content) {
          return errorResponse(
            "이미 사용한 전송 식별자입니다. 다시 시도해 주세요.",
            "DUPLICATE_MESSAGE",
            409,
          );
        }
        userMessage = duplicate.data;
      } else if (inserted.error) {
        console.error("Could not save user message:", inserted.error.message);
        return errorResponse("메시지를 저장하지 못했습니다.", "DATABASE_ERROR", 500);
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
      console.error("Could not check existing assistant reply:", replyError.message);
      return errorResponse("대화 기록을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (savedReply) {
      return Response.json({ userMessage, assistantMessage: savedReply });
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
      .eq("chat_session_id", sessionId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(maximumHistoryLength);

    if (historyError) {
      console.error("Could not load chat context:", historyError.message);
      return errorResponse("대화 기록을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const turns = history
      .reverse()
      .map((item) => ({ role: item.role, content: item.content }));

    let reflectionContext:
      | {
          scenario: string;
          question: string;
          selectedOption: string;
          judgmentReason: string;
        }
      | undefined;

    if (session.discussion_session_id) {
      const { data: result, error: resultError } = await client
        .from("discussion_results")
        .select("question_id, initial_option_id, initial_reason")
        .eq("discussion_session_id", session.discussion_session_id)
        .maybeSingle();

      if (resultError) {
        console.error("Could not load discussion context:", resultError.message);
        return errorResponse("토론 내용을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }
      if (!result?.initial_option_id || !result.initial_reason) {
        return errorResponse(
          "처음 선택과 이유를 저장한 뒤 대화를 시작해 주세요.",
          "DISCUSSION_INCOMPLETE",
          409,
        );
      }

      const [{ data: question, error: questionError }, { data: option, error: optionError }] =
        await Promise.all([
          client
            .from("daily_questions")
            .select("scenario, question_text")
            .eq("id", result.question_id)
            .single(),
          client
            .from("question_options")
            .select("option_text")
            .eq("id", result.initial_option_id)
            .eq("question_id", result.question_id)
            .single(),
        ]);

      if (questionError || optionError || !question || !option) {
        console.error(
          "Could not load discussion prompt context:",
          questionError?.message ?? optionError?.message,
        );
        return errorResponse("토론 내용을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }

      reflectionContext = {
        scenario: question.scenario,
        question: question.question_text,
        selectedOption: option.option_text,
        judgmentReason: result.initial_reason,
      };
    }

    const { data: storedPreferences, error: preferencesError } = await client
      .from("user_preferences")
      .select(
        "interests, occupation_status, philosophy_level, conversation_tone, question_difficulty, counterargument_strength, conversation_length",
      )
      .eq("user_id", user.id)
      .maybeSingle();

    if (preferencesError) {
      console.error("Could not load conversation preferences:", preferencesError.message);
      return errorResponse("대화 설정을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const personalization = storedPreferences
      ? buildPersonalizationInstructions(
          toConversationPreferences(storedPreferences),
        )
      : undefined;

    let assistantContent: string;
    try {
      assistantContent = await generateChatReply(
        turns,
        reflectionContext,
        personalization,
        completedQuestions,
      );
    } catch (error) {
      if (error instanceof ChatProviderError) {
        return errorResponse(
          error.code === "CRISIS_SUPPORT" ? crisisSupportText : "AI 응답을 만들지 못했습니다. 잠시 후 다시 시도해 주세요.",
          error.code,
          error.status,
        );
      }
      throw error;
    }

    const assistantInsert = await serviceClient
      .from("messages")
      .insert({
        chat_session_id: sessionId,
        role: "assistant",
        content: assistantContent,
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
        return Response.json({ userMessage, assistantMessage: concurrentReply.data });
      }
    }

    if (assistantInsert.error) {
      console.error("Could not save assistant message:", assistantInsert.error.message);
      return errorResponse(
        "AI 응답은 생성했지만 대화 기록에 저장하지 못했습니다. 다시 시도해 주세요.",
        "DATABASE_ERROR",
        500,
      );
    }

    if (session.discussion_session_id && !isNonProgressReply(assistantContent)) {
      const currentStep = Math.min(4, Math.max(2, (completedQuestions ?? 0) + 2));
      const { error: stepError } = await client.from("discussion_sessions")
        .update({ current_step: currentStep })
        .eq("id", session.discussion_session_id)
        .eq("user_id", user.id)
        .lt("current_step", currentStep)
        .is("completed_at", null);
      if (stepError) console.error("Could not update dialogue stage:", stepError.code);
    }

    return Response.json(
      { userMessage, assistantMessage: assistantInsert.data },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }

    console.error("Unexpected chat request error:", error);
    return errorResponse("메시지를 처리하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
