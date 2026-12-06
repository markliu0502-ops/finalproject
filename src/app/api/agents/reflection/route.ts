import { findCurriculum, firstView, savedView } from "@/lib/classroom-curriculum";
import { fallbackPerspective } from "@/lib/discussion-perspective";
import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import {
  generateReflection,
  type ReflectionInput,
} from "@/lib/agents/reflection";
import { ChatProviderError } from "@/lib/llm/types";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maximumReflectionLength = 2000;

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
      typeof payload.reflectionNote !== "string"
    ) {
      return errorResponse("생각을 정리할 정보를 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const reflectionNote = payload.reflectionNote.trim();
    if (hasCrisisSignal(reflectionNote)) return Response.json({ error: crisisSupportText, code: "CRISIS_SUPPORT" }, { status: 422 });
    if (!reflectionNote) {
      return errorResponse(
        "새롭게 고려한 점이나 기존 생각을 유지한 이유를 적어 주세요.",
        "EMPTY_REFLECTION",
        400,
      );
    }
    if (reflectionNote.length > maximumReflectionLength) {
      return errorResponse(
        "새롭게 고려한 내용은 2,000자 이내로 적어 주세요.",
        "REFLECTION_TOO_LONG",
        413,
      );
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id, completed_at")
      .eq("id", payload.discussionSessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify reflection session:", sessionError.message);
      return errorResponse("토론을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("토론을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }
    if (session.completed_at) {
      return errorResponse("이미 완료한 토론입니다.", "DISCUSSION_COMPLETED", 409);
    }

    const [
      { data: result, error: resultError },
      { data: selection, error: selectionError },
      { data: question, error: questionError },
      { data: chatSession, error: chatSessionError },
    ] = await Promise.all([
      client
        .from("discussion_results")
        .select(
          "id, initial_option_id, initial_reason, provisional_option_id, provisional_reason, perspective_question",
        )
        .eq("discussion_session_id", session.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      client
        .from("perspective_selections")
        .select("selected_post_id, selection_mode")
        .eq("discussion_session_id", session.id)
        .maybeSingle(),
      client
        .from("daily_questions")
        .select(
          "scenario, question_text, is_test_question, philosophical_concepts, philosophical_perspectives",
        )
        .eq("id", session.question_id)
        .single(),
      client
        .from("chat_sessions")
        .select("id")
        .eq("discussion_session_id", session.id)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    const contextError =
      resultError ?? selectionError ?? questionError ?? chatSessionError;
    if (contextError) {
      console.error("Could not load reflection context:", contextError.message);
      return errorResponse("생각을 정리할 정보를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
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
    if (!selection || !question || !chatSession) {
      return errorResponse(
        "선택한 의견과 대화 기록을 먼저 확인해 주세요.",
        "REFLECTION_CONTEXT_INCOMPLETE",
        409,
      );
    }

    let selectedPost:
      | {
          option_id: string;
          public_statement: string;
          public_reason: string | null;
          reason_publication_consent: boolean;
          published_at: string;
        }
      | null = null;
    if (selection.selection_mode === "community") {
      if (!selection.selected_post_id) {
        return errorResponse("선택한 공개 의견을 찾을 수 없습니다.", "POST_NOT_FOUND", 404);
      }

      const { data, error: postError } = await client
        .from("eponymoi_posts")
        .select(
          "option_id, public_statement, public_reason, reason_publication_consent, published_at",
        )
        .eq("id", selection.selected_post_id)
        .eq("question_id", session.question_id)
        .maybeSingle();

      if (postError) {
        console.error("Could not load selected reflection opinion:", postError.message);
        return errorResponse("선택한 공개 의견을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }
      if (!data || data.published_at > new Date().toISOString()) {
        return errorResponse("공개된 의견을 찾을 수 없습니다.", "POST_NOT_FOUND", 404);
      }
      selectedPost = data;
    }

    const optionIds = [
      result.initial_option_id,
      result.provisional_option_id,
      ...(selectedPost ? [selectedPost.option_id] : []),
    ];
    const [
      { data: options, error: optionsError },
      { data: messages, error: messagesError },
    ] = await Promise.all([
      client
        .from("question_options")
        .select("id, option_text")
        .eq("question_id", session.question_id)
        .in("id", optionIds),
      client
        .from("messages")
        .select("role, content")
        .eq("chat_session_id", chatSession.id)
        .eq("role", "user")
        .order("created_at", { ascending: true })
        .limit(40),
    ]);

    if (optionsError || messagesError) {
      console.error(
        "Could not load reflection answers:",
        optionsError?.message ?? messagesError?.message,
      );
      return errorResponse("답변을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const optionText = new Map(
      (options ?? []).map((option) => [option.id, option.option_text]),
    );
    const initialChoice = optionText.get(result.initial_option_id);
    const provisionalChoice = optionText.get(result.provisional_option_id);
    const selectedChoice = selectedPost
      ? optionText.get(selectedPost.option_id)
      : null;

    if (!initialChoice || !provisionalChoice) {
      return errorResponse("비교할 선택지를 찾을 수 없습니다.", "OPTION_NOT_FOUND", 409);
    }

    const curriculum = findCurriculum(question.question_text);
    const selectedView = curriculum ? savedView(curriculum, result.perspective_question) ?? firstView(curriculum, initialChoice) : undefined;
    const referencePerspective =
      selectedView?.name ?? question.philosophical_perspectives[0] ??
      question.philosophical_concepts[0] ??
      fallbackPerspective;
    let selectedThought: ReflectionInput["selectedThought"];
    if (selectedPost) {
      if (!selectedChoice) {
        return errorResponse(
          "선택한 의견의 답변을 찾을 수 없습니다.",
          "OPTION_NOT_FOUND",
          409,
        );
      }
      selectedThought = {
        mode: "community",
        choice: selectedChoice,
        publicStatement: selectedPost.public_statement,
        publicReason: selectedPost.reason_publication_consent
          ? selectedPost.public_reason
          : null,
      };
    } else {
      selectedThought = {
        mode: "reference",
        perspective: selectedView ? selectedView.name + " · " + selectedView.school + " · 재구성된 관점: " + selectedView.description : referencePerspective,
      };
    }

    const reflection = await generateReflection({
      question: {
        scenario: question.scenario,
        text: question.question_text,
        isTestQuestion: question.is_test_question && !curriculum,
        concepts: question.philosophical_concepts,
        perspectives: question.philosophical_perspectives,
      },
      initial: {
        choice: initialChoice,
        reason: hasCrisisSignal(result.initial_reason) ? "이전 민감한 답변은 비교에서 제외" : result.initial_reason,
      },
      provisional: {
        choice: provisionalChoice,
        reason: hasCrisisSignal(result.provisional_reason) ? "이전 민감한 답변은 비교에서 제외" : result.provisional_reason,
      },
      selectedThought,
      reflectionNote,
      userReplies: (messages ?? []).map((message) => message.content).filter(content => !hasCrisisSignal(content)),
    });

    const { error: updateError } = await client
      .from("discussion_results")
      .update({
        perspective_question: result.perspective_question,
        reflection_note: reflectionNote,
        reflection_draft: reflection.finalThought,
        comparison_commonality: reflection.commonality,
        comparison_difference: reflection.difference,
        related_perspectives: reflection.relatedPerspectives,
      })
      .eq("id", result.id)
      .eq("user_id", user.id);

    if (updateError) {
      console.error("Could not save reflection draft:", updateError.message);
      return errorResponse("정리된 생각을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      reflection,
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof ChatProviderError) {
      return errorResponse(error.code === "CRISIS_SUPPORT" ? error.message : "최종 생각을 정리하지 못했습니다.", error.code, error.status);
    }
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected reflection request error:", error);
    return errorResponse("최종 생각을 정리하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
