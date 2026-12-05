import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  await connection();

  try {
    const { sessionId } = await context.params;
    if (!uuidPattern.test(sessionId)) {
      return errorResponse("토론 기록을 찾을 수 없습니다.", "INVALID_SESSION", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id, current_step, created_at, completed_at")
      .eq("id", sessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not verify history session:", sessionError.message);
      return errorResponse("토론 기록을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!session) {
      return errorResponse("토론 기록을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    const [
      { data: question, error: questionError },
      { data: result, error: resultError },
      { data: selection, error: selectionError },
      { data: chatSession, error: chatSessionError },
    ] = await Promise.all([
      client
        .from("daily_questions")
        .select(
          "id, title, scenario, question_text, is_test_question, publication_date, philosophical_concepts, philosophical_perspectives, reference_materials",
        )
        .eq("id", session.question_id)
        .maybeSingle(),
      client
        .from("discussion_results")
        .select(
          "id, initial_option_id, initial_reason, provisional_option_id, provisional_reason, public_statement, final_option_id, final_statement, perspective_question, reflection_note, reflection_draft, comparison_commonality, comparison_difference, related_perspectives",
        )
        .eq("discussion_session_id", session.id)
        .eq("user_id", user.id)
        .maybeSingle(),
      client
        .from("perspective_selections")
        .select("selected_post_id, selection_mode, selected_at")
        .eq("discussion_session_id", session.id)
        .maybeSingle(),
      client
        .from("chat_sessions")
        .select("id")
        .eq("discussion_session_id", session.id)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    const contextError =
      questionError ?? resultError ?? selectionError ?? chatSessionError;
    if (contextError || !question) {
      console.error(
        "Could not load history context:",
        contextError?.message ?? "The discussion question was not found.",
      );
      return errorResponse("토론 기록을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const [
      { data: options, error: optionsError },
      { data: brick, error: brickError },
      { data: messages, error: messagesError },
      { data: agoraPosts, error: agoraPostError },
    ] = await Promise.all([
      client
        .from("question_options")
        .select("id, option_text")
        .eq("question_id", question.id)
        .order("display_order", { ascending: true }),
      result
        ? client
            .from("thought_bricks")
            .select("id, created_at")
            .eq("discussion_result_id", result.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      chatSession
        ? client
            .from("messages")
            .select("id, role, content, created_at")
            .eq("chat_session_id", chatSession.id)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      result
        ? client.rpc("get_own_agora_post", {
            p_source_result_id: result.id,
          })
        : Promise.resolve({ data: [], error: null }),
    ]);
    const agoraPost = agoraPosts?.[0] ?? null;

    if (optionsError || brickError || messagesError || agoraPostError) {
      console.error(
        "Could not load history detail:",
        optionsError?.message ??
          brickError?.message ??
          messagesError?.message ??
          agoraPostError?.message,
      );
      return errorResponse("토론 상세 내용을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const optionText = new Map(
      (options ?? []).map((option) => [option.id, option.option_text]),
    );
    let selectedThought:
      | {
          mode: "community";
          optionText: string;
          publicStatement: string;
          publicReason: string | null;
          keywords: string[];
        }
      | { mode: "reference"; perspective: string | null }
      | null = null;

    if (selection?.selection_mode === "reference") {
      selectedThought = {
        mode: "reference",
        perspective:
          question.philosophical_perspectives[0] ??
          question.philosophical_concepts[0] ??
          null,
      };
    } else if (selection?.selected_post_id) {
      const { data: post, error: postError } = await client
        .from("eponymoi_posts")
        .select(
          "option_id, keywords, public_statement, public_reason, reason_publication_consent",
        )
        .eq("id", selection.selected_post_id)
        .eq("question_id", question.id)
        .lte("published_at", new Date().toISOString())
        .maybeSingle();

      if (postError) {
        console.error("Could not load history's selected opinion:", postError.message);
        return errorResponse("선택한 공개 의견을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }

      const selectedOption = post ? optionText.get(post.option_id) : null;
      if (post && selectedOption && post.public_statement.trim()) {
        selectedThought = {
          mode: "community",
          optionText: selectedOption,
          publicStatement: post.public_statement,
          publicReason: post.reason_publication_consent ? post.public_reason : null,
          keywords: post.keywords,
        };
      }
    }

    return Response.json(
      {
        discussion: {
          id: session.id,
          currentStep: session.current_step,
          createdAt: session.created_at,
          completedAt: session.completed_at,
        },
        question,
        answers: {
          initialChoice: result?.initial_option_id
            ? optionText.get(result.initial_option_id) ?? null
            : null,
          initialReason: result?.initial_reason ?? null,
          provisionalChoice: result?.provisional_option_id
            ? optionText.get(result.provisional_option_id) ?? null
            : null,
          provisionalReason: result?.provisional_reason ?? null,
          reflectionNote: result?.reflection_note ?? null,
          finalChoice: result?.final_option_id
            ? optionText.get(result.final_option_id) ?? null
            : null,
          finalStatement: result?.final_statement ?? null,
          publicStatement: result?.public_statement ?? null,
          relatedPerspectives:
            question.is_test_question && result
              ? result.related_perspectives
              : [],
        },
        selection: selection
          ? {
              mode: selection.selection_mode,
              selectedAt: selection.selected_at,
              thought: selectedThought,
            }
          : null,
        perspectiveQuestion: result?.perspective_question ?? null,
        messages: messages ?? [],
        tombstone:
          brick && result?.final_statement
            ? {
                id: brick.id,
                createdAt: brick.created_at,
                question: question.question_text,
                statement: result.final_statement,
              }
            : null,
        agoraPost: agoraPost
          ? {
                id: agoraPost.id,
                isAnonymous: agoraPost.is_anonymous,
                authorName: agoraPost.author_name,
                shareReason: agoraPost.share_reason,
                publicReason: agoraPost.public_reason,
                publishedAt: agoraPost.published_at,
                isHidden: agoraPost.is_hidden,
              }
          : null,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected discussion history detail error:", error);
    return errorResponse("토론 상세 내용을 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { sessionId } = await context.params;
    if (!uuidPattern.test(sessionId)) {
      return errorResponse("토론 기록을 찾을 수 없습니다.", "INVALID_SESSION", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { data: deleted, error } = await authentication.value.client.rpc(
      "delete_own_discussion",
      { p_discussion_session_id: sessionId },
    );

    if (error) {
      console.error("Could not delete discussion history:", error.message);
      return errorResponse("토론 기록을 삭제하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!deleted) {
      return errorResponse("토론 기록을 찾을 수 없습니다.", "SESSION_NOT_FOUND", 404);
    }

    return Response.json(
      { deleted: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected discussion history delete error:", error);
    return errorResponse("토론 기록을 삭제하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
