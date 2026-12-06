import { findCurriculum, firstView, comparisonQuestion } from "@/lib/classroom-curriculum";
import { hasCrisisSignal } from "@/lib/llm/safety";
import { fallbackPerspective } from "@/lib/discussion-perspective";
import { getServiceDate } from "@/lib/service-date";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { generatePerspectiveQuestion } from "@/lib/agents/perspective";
import { ChatProviderError } from "@/lib/llm/types";
import { toConversationPreferences } from "@/lib/preferences";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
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
      return Response.json(
        { error: "요청 형식이 올바르지 않습니다.", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }

    if (
      !isRecord(payload) ||
      typeof payload.discussionSessionId !== "string" ||
      !uuidPattern.test(payload.discussionSessionId) ||
      (payload.mode !== "community" && payload.mode !== "reference")
    ) {
      return Response.json(
        { error: "선택한 의견과 토론 정보를 확인해 주세요.", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }

    const mode = payload.mode;
    let selectedPostId: string | null = null;
    if (mode === "community") {
      if (
        typeof payload.selectedPostId !== "string" ||
        !uuidPattern.test(payload.selectedPostId)
      ) {
        return Response.json(
          { error: "선택한 의견과 토론 정보를 확인해 주세요.", code: "INVALID_REQUEST" },
          { status: 400 },
        );
      }
      selectedPostId = payload.selectedPostId;
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id, completed_at")
      .eq("id", payload.discussionSessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify perspective session:", sessionError.message);
      return Response.json(
        { error: "토론을 확인하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (!session) {
      return Response.json(
        { error: "토론을 찾을 수 없습니다.", code: "SESSION_NOT_FOUND" },
        { status: 404 },
      );
    }

    if (session.completed_at) return Response.json({ error: "이미 완료한 토론입니다." }, { status: 409 });
    const { data: result, error: resultError } = await client
      .from("discussion_results")
      .select(
        "id, initial_option_id, initial_reason, provisional_option_id, provisional_reason",
      )
      .eq("discussion_session_id", session.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (resultError) {
      console.error("Could not load user's reasoning:", resultError.message);
      return Response.json(
        { error: "내 판단 근거를 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (
      !result?.initial_option_id ||
      !result.initial_reason?.trim() ||
      !result.provisional_option_id ||
      !result.provisional_reason?.trim()
    ) {
      return Response.json(
        { error: "처음과 잠정 입장을 먼저 저장해 주세요.", code: "DISCUSSION_INCOMPLETE" },
        { status: 409 },
      );
    }

    const { data: question, error: questionError } = await client
      .from("daily_questions")
      .select(
        "scenario, question_text, publication_date, philosophical_concepts, philosophical_perspectives, reference_materials",
      )
      .eq("id", session.question_id)
      .single();

    let post:
      | {
          id: string;
          source_result_id: string;
          option_id: string;
          public_statement: string;
          public_reason: string | null;
          reason_publication_consent: boolean;
          published_at: string;
        }
      | null = null;
    if (mode === "community") {
      if (!question || question.publication_date >= await getServiceDate(client, user.id)) return Response.json({ error: "실제 공개 의견은 다음 날부터 볼 수 있어요." }, { status: 409 });
      if (!selectedPostId) {
        return Response.json(
          { error: "선택한 의견을 확인해 주세요.", code: "INVALID_REQUEST" },
          { status: 400 },
        );
      }
      const { data, error: postError } = await client
        .from("eponymoi_posts")
        .select(
          "id, source_result_id, option_id, public_statement, public_reason, reason_publication_consent, published_at",
        )
        .eq("id", selectedPostId)
        .eq("question_id", session.question_id)
        .maybeSingle();

      if (postError) {
        console.error("Could not load selected public opinion:", postError.message);
        return Response.json(
          { error: "선택한 의견을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
          { status: 500 },
        );
      }
      if (!data || data.published_at > new Date().toISOString()) {
        return Response.json(
          { error: "공개된 의견을 찾을 수 없습니다.", code: "POST_NOT_FOUND" },
          { status: 404 },
        );
      }

      const { data: ownPostResult, error: ownPostError } = await client
        .from("discussion_results")
        .select("id")
        .eq("id", data.source_result_id)
        .maybeSingle();

      if (ownPostError) {
        console.error("Could not check selected opinion owner:", ownPostError.message);
        return Response.json(
          { error: "선택한 의견을 확인하지 못했습니다.", code: "DATABASE_ERROR" },
          { status: 500 },
        );
      }
      if (ownPostResult) {
        return Response.json(
          { error: "다른 사용자가 공개한 의견을 선택해 주세요.", code: "OWN_POST" },
          { status: 400 },
        );
      }
      post = data;
    }
    let referencePerspective =
      question?.philosophical_perspectives[0] ??
      question?.philosophical_concepts[0] ??
      fallbackPerspective;

    const optionIds = [
      result.initial_option_id,
      result.provisional_option_id,
      ...(post ? [post.option_id] : []),
    ];
    const { data: options, error: optionsError } = await client
      .from("question_options")
      .select("id, option_text")
      .eq("question_id", session.question_id)
      .in("id", optionIds);

    if (questionError || optionsError || !question || !options) {
      console.error(
        "Could not load perspective comparison context:",
        questionError?.message ?? optionsError?.message,
      );
      return Response.json(
        { error: "비교에 필요한 정보를 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const optionText = new Map(options.map((option) => [option.id, option.option_text]));
    const initialChoice = optionText.get(result.initial_option_id);
    const provisionalChoice = optionText.get(result.provisional_option_id);
    const selectedChoice = post ? optionText.get(post.option_id) : null;

    if (!initialChoice || !provisionalChoice || (post && !selectedChoice)) {
      return Response.json(
        { error: "비교할 선택지를 찾을 수 없습니다.", code: "OPTION_NOT_FOUND" },
        { status: 409 },
      );
    }

    const curriculum = findCurriculum(question.question_text);
    const selectedView = mode === "reference" && curriculum
      ? typeof payload.viewId === "string"
        ? curriculum.views.find(v => v.id === payload.viewId)
        : firstView(curriculum, initialChoice)
      : undefined;
    if (mode === "reference" && curriculum && !selectedView) return Response.json({ error: "이 질문에 등록된 관점을 선택해 주세요." }, { status: 400 });
    if (selectedView) referencePerspective = selectedView.name;

    const selection = await client
      .from("perspective_selections")
      .upsert(
        {
          discussion_session_id: session.id,
          question_id: session.question_id,
          selected_post_id: post?.id ?? null,
          selection_mode: mode,
          selected_at: new Date().toISOString(),
        },
        { onConflict: "discussion_session_id" },
      )
      .select("selected_post_id, selection_mode, selected_at")
      .single();

    if (selection.error) {
      console.error("Could not save perspective selection:", selection.error.message);
      return Response.json(
        { error: "선택한 의견을 저장하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const { data: storedPreferences, error: preferencesError } = await client
      .from("user_preferences")
      .select(
        "interests, occupation_status, philosophy_level, conversation_tone, question_difficulty, counterargument_strength, conversation_length",
      )
      .eq("user_id", user.id)
      .maybeSingle();

    if (preferencesError) {
      console.error("Could not load perspective preferences:", preferencesError.message);
      return Response.json(
        { error: "대화 설정을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const perspectiveContext = {
      question: {
        scenario: question.scenario,
        text: question.question_text,
      },
      user: {
        initialChoice,
        initialReason: hasCrisisSignal(result.initial_reason) ? "이전 민감한 답변은 비교에서 제외" : result.initial_reason,
        provisionalChoice,
        provisionalReason: hasCrisisSignal(result.provisional_reason) ? "이전 민감한 답변은 비교에서 제외" : result.provisional_reason,
      },
      preferences: storedPreferences
        ? toConversationPreferences(storedPreferences)
        : undefined,
    };
    const perspective =
      mode === "community" && post && selectedChoice
        ? await generatePerspectiveQuestion({
            ...perspectiveContext,
            mode: "community",
            selectedPerson: {
              choice: selectedChoice,
              publicStatement: post.public_statement,
              publicReason:
                post.reason_publication_consent ? post.public_reason : null,
            },
          })
        : selectedView
          ? { comparisonType: "reference_perspective" as const, question: comparisonQuestion(selectedView, storedPreferences?.conversation_tone) }
          : await generatePerspectiveQuestion({
            ...perspectiveContext,
            mode: "reference",
            reference: {
              concepts: question.philosophical_concepts,
              perspectives: referencePerspective ? [referencePerspective] : [],
              materials: question.reference_materials,
            },
          });

    const { error: perspectiveQuestionError } = await client
      .from("discussion_results")
      .update({ perspective_question: perspective.question, reflection_note: null, reflection_draft: null, comparison_commonality: null, comparison_difference: null, related_perspectives: [] })
      .eq("id", result.id)
      .eq("user_id", user.id);

    if (perspectiveQuestionError) {
      console.error(
        "Could not save perspective question:",
        perspectiveQuestionError.message,
      );
      return Response.json(
        { error: "비교 질문을 저장하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const { error: stepError } = await client.from("discussion_sessions").update({ current_step: 5 })
      .eq("id", session.id).eq("user_id", user.id).lt("current_step", 5).is("completed_at", null);
    if (stepError) console.error("Could not update perspective stage:", stepError.code);
    return Response.json(
      {
        selectedPostId: selection.data.selected_post_id,
        source: selection.data.selection_mode,
        referencePerspective:
          selection.data.selection_mode === "reference"
            ? referencePerspective
            : null,
        selectedAt: selection.data.selected_at,
        ...perspective,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof ChatProviderError) {
      return Response.json(
        { error: error.code === "CRISIS_SUPPORT" ? error.message : "두 생각을 비교하는 질문을 만들지 못했습니다.", code: error.code },
        { status: error.status },
      );
    }
    if (error instanceof SupabaseConfigurationError) {
      return Response.json(
        { error: "Supabase 설정을 확인해 주세요.", code: "SUPABASE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    console.error("Unexpected perspective request error:", error);
    return Response.json(
      { error: "두 생각을 비교하는 질문을 만들지 못했습니다.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
