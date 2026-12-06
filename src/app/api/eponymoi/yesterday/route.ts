import { findCurriculum, firstView, savedView } from "@/lib/classroom-curriculum";
import { fallbackPerspective } from "@/lib/discussion-perspective";
import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { addCalendarDays, getSeoulDate, getServiceDate } from "@/lib/service-date";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client, user } = authentication.value;
    const serviceDate = await getServiceDate(client, user.id);
    const yesterday = addCalendarDays(serviceDate, -1);
    const requestedQuestionId =
      new URL(request.url).searchParams.get("questionId")?.trim() || null;

    if (requestedQuestionId && !uuidPattern.test(requestedQuestionId)) {
      return Response.json(
        { error: "질문을 찾을 수 없습니다.", code: "INVALID_QUESTION_ID" },
        { status: 400 },
      );
    }

    const questionColumns =
      "id, title, scenario, question_text, is_test_question, publication_date, notification_text, philosophical_concepts, philosophical_perspectives, reference_materials";
    const questionQuery = client.from("daily_questions").select(questionColumns);
    const { data: question, error: questionError } = requestedQuestionId
      ? await questionQuery
          .eq("id", requestedQuestionId)
          .lte("publication_date", serviceDate)
          .maybeSingle()
      : await questionQuery.eq("publication_date", yesterday).maybeSingle();

    if (questionError) {
      console.error("Could not load yesterday's question:", questionError.message);
      return Response.json(
        { error: "어제의 질문을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (!question) {
      if (requestedQuestionId) {
        return Response.json(
          { error: "해당 전날 질문을 찾을 수 없습니다.", code: "QUESTION_NOT_AVAILABLE" },
          { status: 404 },
        );
      }
      return Response.json(
        {
          question: null,
          options: [],
          discussionSessionId: null,
          session: null,
          hasComparisonContext: false,
          result: null,
          posts: [],
          tombstone: null,
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const sameDay = question.publication_date === serviceDate;
    if (!sameDay && process.env.NODE_ENV !== "development" && serviceDate === getSeoulDate()) {
      const serviceClient = createServiceRoleSupabaseClient();
      const { error: aggregationError } = await serviceClient.rpc(
        "aggregate_daily_statistics",
        {
          p_question_id: question.id,
          p_service_date: serviceDate,
        },
      );

      if (aggregationError) {
        console.error("Could not aggregate yesterday's question:", aggregationError.message);
        return Response.json(
          { error: "어제 질문의 응답 집계를 완료하지 못했습니다.", code: "AGGREGATION_ERROR" },
          { status: 500 },
        );
      }
    }

    const [
      { data: session, error: sessionError },
      { data: options, error: optionsError },
      { data: statisticsRun, error: statisticsRunError },
    ] = await Promise.all([
      client
        .from("discussion_sessions")
        .select("id, current_step, completed_at")
        .eq("user_id", user.id)
        .eq("question_id", question.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      client
        .from("question_options")
        .select("id, option_text")
        .eq("question_id", question.id)
        .order("display_order"),
      client
        .from("daily_statistics_runs")
        .select("respondent_count, distribution_public, aggregated_at")
        .eq("question_id", question.id)
        .eq("data_scope", "community")
        .maybeSingle(),
    ]);

    if (sessionError || optionsError || statisticsRunError) {
      console.error(
        "Could not load yesterday's Eponymoi feed:",
        sessionError?.message ??
          optionsError?.message ??
          statisticsRunError?.message,
      );
      return Response.json(
        { error: "어제의 의견을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const { data: statistics, error: statisticsError } =
      !sameDay && statisticsRun?.distribution_public
        ? await client
            .from("daily_statistics")
            .select("option_id, response_count, response_percentage")
            .eq("question_id", question.id)
            .eq("data_scope", "community")
        : { data: [], error: null };

    if (statisticsError) {
      console.error("Could not load public daily statistics:", statisticsError.message);
      return Response.json(
        { error: "선택지별 통계를 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const optionText = new Map(
      (options ?? []).map((option) => [option.id, option.option_text]),
    );
    const statisticByOption = new Map(
      (statistics ?? []).map((statistic) => [statistic.option_id, statistic]),
    );
    const [ownResults, ownPostResults, perspectiveSelection] = await Promise.all([
      session
        ? client
            .from("discussion_results")
            .select(
              "id, initial_option_id, initial_reason, provisional_option_id, provisional_reason, final_option_id, final_statement, perspective_question, publication_consent, public_statement, reflection_note, reflection_draft, comparison_commonality, comparison_difference, related_perspectives",
            )
            .eq("discussion_session_id", session.id)
            .maybeSingle()
        : Promise.resolve(null),
      client
        .from("discussion_results")
        .select("id")
        .eq("user_id", user.id)
        .eq("question_id", question.id),
      session
        ? client
            .from("perspective_selections")
            .select("selected_post_id, selection_mode")
            .eq("discussion_session_id", session.id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);

    if (ownResults?.error || ownPostResults.error || perspectiveSelection.error) {
      console.error(
        "Could not load user's previous reasoning:",
        ownResults?.error?.message ??
          ownPostResults.error?.message ??
          perspectiveSelection.error?.message,
      );
      return Response.json(
        { error: "내 답변을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const { data: tombstone, error: tombstoneError } = ownResults?.data?.id
      ? await client
          .from("thought_bricks")
          .select("id, created_at")
          .eq("discussion_result_id", ownResults.data.id)
          .maybeSingle()
      : { data: null, error: null };

    if (tombstoneError) {
      console.error("Could not load discussion tombstone:", tombstoneError.message);
      return Response.json(
        { error: "비석을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const ownResultIds = new Set((ownPostResults.data ?? []).map((result) => result.id));
    const publicPostQuery = () =>
      client
        .from("eponymoi_posts")
        .select(
          "id, source_result_id, option_id, keywords, public_statement, public_reason, reason_publication_consent, published_at",
        )
        .eq("question_id", question.id)
        .order("published_at", { ascending: false })
        .limit(100);
    const postQueries = ownResults?.data?.provisional_option_id
      ? [
          publicPostQuery().eq("option_id", ownResults.data.provisional_option_id),
          publicPostQuery().neq("option_id", ownResults.data.provisional_option_id),
        ]
      : [publicPostQuery()];
    const postResults = sameDay ? [] : await Promise.all(postQueries);
    const postsError = postResults.find((result) => result.error)?.error;
    if (postsError) {
      console.error("Could not load public Eponymoi opinions:", postsError.message);
      return Response.json(
        { error: "어제의 의견을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const hasComparisonContext = Boolean(
      ownResults?.data?.initial_option_id &&
        ownResults.data.initial_reason?.trim() &&
        ownResults.data.provisional_option_id &&
        ownResults.data.provisional_reason?.trim(),
    );
    const visiblePosts = postResults
      .flatMap((result) => result.data ?? [])
      .filter(
        (post) =>
          !ownResultIds.has(post.source_result_id) &&
          post.public_statement.trim() &&
          optionText.has(post.option_id),
      )
      .map((post) => ({
        id: post.id,
        optionId: post.option_id,
        optionText: optionText.get(post.option_id) ?? "",
        keywords: post.keywords,
        publicStatement: post.public_statement,
        publicReason:
          post.reason_publication_consent ? post.public_reason : null,
        publishedAt: post.published_at,
      }));
    let selectedThought:
      | {
          mode: "community";
          postId: string;
          optionText: string;
          publicStatement: string;
          publicReason: string | null;
          keywords: string[];
        }
      | { mode: "reference"; perspective: string | null }
      | null = null;

    const curriculum = findCurriculum(question.question_text);
    const { data: preferences } = await client.from("user_preferences").select("conversation_tone").eq("user_id", user.id).maybeSingle();
    const selectedView = curriculum ? savedView(curriculum, ownResults?.data?.perspective_question) ?? firstView(curriculum, optionText.get(ownResults?.data?.initial_option_id ?? "")) : undefined;
    if (perspectiveSelection.data?.selection_mode === "reference") {
      selectedThought = {
        mode: "reference",
        perspective:
          selectedView?.name ?? question.philosophical_perspectives[0] ??
          question.philosophical_concepts[0] ??
          fallbackPerspective,
      };
    } else if (!sameDay && perspectiveSelection.data?.selected_post_id) {
      const { data: selectedPost, error: selectedPostError } = await client
        .from("eponymoi_posts")
        .select(
          "id, option_id, keywords, public_statement, public_reason, reason_publication_consent",
        )
        .eq("id", perspectiveSelection.data.selected_post_id)
        .eq("question_id", question.id)
        .lte("published_at", new Date().toISOString())
        .maybeSingle();

      if (selectedPostError) {
        console.error("Could not load selected public opinion:", selectedPostError.message);
        return Response.json(
          { error: "선택한 공개 의견을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
          { status: 500 },
        );
      }

      const selectedOptionText = selectedPost
        ? optionText.get(selectedPost.option_id)
        : null;
      if (
        selectedPost &&
        selectedOptionText &&
        selectedPost.public_statement.trim()
      ) {
        selectedThought = {
          mode: "community",
          postId: selectedPost.id,
          optionText: selectedOptionText,
          publicStatement: selectedPost.public_statement,
          publicReason: selectedPost.reason_publication_consent
            ? selectedPost.public_reason
            : null,
          keywords: selectedPost.keywords,
        };
      }
    }

    return Response.json(
      {
        question,
        sameDay,
        tone: preferences?.conversation_tone ?? "friendly",
        classroom: process.env.CLASSROOM_MODE === "true",
        options: (options ?? []).map((option) => ({
          id: option.id,
          optionText: option.option_text,
        })),
        discussionSessionId: session?.id ?? null,
        session,
        tombstone: tombstone
          ? { id: tombstone.id, createdAt: tombstone.created_at }
          : null,
        perspectiveSelection: perspectiveSelection.data
          ? {
              mode: perspectiveSelection.data.selection_mode,
              selectedPostId: perspectiveSelection.data.selected_post_id,
            }
          : null,
        selectedThought,
        hasComparisonContext,
        result: ownResults?.data ?? null,
        posts: visiblePosts,
        statistics: {
          respondentCount: sameDay ? null : statisticsRun?.respondent_count ?? null,
          distributionAvailable: !sameDay && Boolean(statisticsRun?.distribution_public),
          aggregatedAt: sameDay ? null : statisticsRun?.aggregated_at ?? null,
          options: (options ?? []).map((option) => {
            const statistic = statisticByOption.get(option.id);
            return {
              optionId: option.id,
              optionText: option.option_text,
              responseCount: statistic?.response_count ?? 0,
              responsePercentage: statistic?.response_percentage ?? 0,
            };
          }),
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return Response.json(
        { error: "Supabase 설정을 확인해 주세요.", code: "SUPABASE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    console.error("Unexpected yesterday Eponymoi error:", error);
    return Response.json(
      { error: "어제의 의견을 불러오지 못했습니다.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
