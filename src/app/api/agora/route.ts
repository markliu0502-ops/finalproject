import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { isAgoraModerator } from "@/lib/admin/agora";
import {
  createServiceRoleSupabaseClient,
  createUserSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const authenticatedPostColumns =
  "id, thought_brick_id, question_id, option_id, is_anonymous, author_name, is_demo, final_statement, share_reason, public_reason, published_at, is_hidden, reaction_count, user_id";

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type FeedRow = {
  id: string;
  thought_brick_id: string;
  question_id: string;
  option_id: string;
  is_anonymous: boolean;
  author_name: string | null;
  is_demo: boolean;
  final_statement: string;
  share_reason: boolean;
  public_reason: string | null;
  published_at: string;
  is_hidden: boolean;
  reaction_count: number;
  is_mine?: boolean;
  user_id?: string;
};

type ModerationReport = {
  reason:
    | "personal_information"
    | "harassment"
    | "hate_speech"
    | "spam"
    | "other";
  details: string | null;
  created_at: string;
};

export async function GET() {
  await connection();

  try {
    const client = await createUserSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser();

    if (
      authError &&
      authError.name !== "AuthSessionMissingError" &&
      authError.status !== 401
    ) {
      console.error("Could not verify Agora viewer:", authError.message);
      return errorResponse("사용자 정보를 확인하지 못했습니다.", "AUTH_ERROR", 503);
    }

    const moderator = isAgoraModerator(user?.email);
    const adminClient = moderator ? createServiceRoleSupabaseClient() : null;
    let rows: FeedRow[];

    if (adminClient) {
      const { data, error } = await adminClient
        .from("agora_posts")
        .select(authenticatedPostColumns)
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(200);
      if (error) {
        console.error("Could not load Agora moderation feed:", error.message);
        return errorResponse("아고라 게시물을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }
      rows = data ?? [];
    } else {
      const { data, error } = await client.rpc("list_agora_feed");
      if (error) {
        console.error("Could not load Agora feed:", error.message);
        return errorResponse("아고라 게시물을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }
      rows = data ?? [];
    }

    if (!rows.length) {
      return Response.json(
        {
          posts: [],
          questions: [],
          topics: [],
          isModerator: moderator,
          isAuthenticated: Boolean(user),
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const questionIds = [...new Set(rows.map((post) => post.question_id))];
    const optionIds = [...new Set(rows.map((post) => post.option_id))];
    const postIds = rows.map((post) => post.id);

    const [
      { data: questions, error: questionsError },
      { data: options, error: optionsError },
      reactionResult,
      reportResult,
    ] = await Promise.all([
      (adminClient ?? client)
        .from("daily_questions")
        .select("id, title, question_text, philosophical_concepts")
        .in("id", questionIds),
      (adminClient ?? client)
        .from("question_options")
        .select("id, option_text, display_order")
        .in("id", optionIds),
      user
        ? client
            .from("reactions")
            .select("post_id")
            .in("post_id", postIds)
        : Promise.resolve({ data: [], error: null }),
      adminClient
        ? adminClient
            .from("agora_post_reports")
            .select("post_id, reason, details, created_at")
            .eq("status", "open")
            .in("post_id", postIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const contextError =
      questionsError ?? optionsError ?? reactionResult.error ?? reportResult.error;
    if (contextError) {
      console.error("Could not load Agora feed context:", contextError.message);
      return errorResponse("아고라 게시물 정보를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const questionById = new Map(
      (questions ?? []).map((question) => [question.id, question]),
    );
    const optionById = new Map(
      (options ?? []).map((option) => [option.id, option]),
    );
    const reactedPostIds = new Set(
      (reactionResult.data ?? []).map((reaction) => reaction.post_id),
    );
    const openReportCounts = new Map<string, number>();
    const openReportsByPost = new Map<string, ModerationReport[]>();
    for (const report of reportResult.data ?? []) {
      openReportCounts.set(
        report.post_id,
        (openReportCounts.get(report.post_id) ?? 0) + 1,
      );
      const reports = openReportsByPost.get(report.post_id) ?? [];
      reports.push({
        reason: report.reason,
        details: report.details,
        created_at: report.created_at,
      });
      openReportsByPost.set(report.post_id, reports);
    }

    const topics = new Set<string>();
    const posts = [];
    for (const row of rows) {
      const question = questionById.get(row.question_id);
      const option = optionById.get(row.option_id);
      if (!question || !option) {
        console.error("Agora post is missing its question or option context:", row.id);
        return errorResponse(
          "아고라 게시물의 질문 정보를 확인하지 못했습니다.",
          "INCOMPLETE_POST_CONTEXT",
          500,
        );
      }
      for (const topic of question.philosophical_concepts) {
        topics.add(topic);
      }
      posts.push({
        id: row.id,
        questionId: row.question_id,
        questionTitle: question.title,
        questionText: question.question_text,
        topics: question.philosophical_concepts,
        optionId: row.option_id,
        optionText: option.option_text,
        optionOrder: option.display_order,
        authorName: row.is_anonymous ? null : row.author_name,
        isAnonymous: row.is_anonymous,
        isDemo: row.is_demo,
        isMine: row.is_mine ?? Boolean(user && row.user_id === user.id),
        finalStatement: row.final_statement,
        publicReason: row.share_reason ? row.public_reason : null,
        publishedAt: row.published_at,
        tombstoneId: row.thought_brick_id,
        reactionCount: row.reaction_count,
        hasReacted: reactedPostIds.has(row.id),
        isHidden: row.is_hidden,
        openReportCount: openReportCounts.get(row.id) ?? 0,
        openReports: openReportsByPost.get(row.id) ?? [],
      });
    }

    return Response.json(
      {
        posts,
        questions: [...questionById.values()].map(({ id, title }) => ({ id, title })),
        topics: [...topics].sort((a, b) => a.localeCompare(b, "ko")),
        isModerator: moderator,
        isAuthenticated: Boolean(user),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Agora feed error:", error);
    return errorResponse("아고라 게시물을 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const payload: unknown = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return errorResponse("공개 설정을 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const body = payload as Record<string, unknown>;
    const discussionSessionId = body.discussionSessionId;
    const isAnonymous = body.isAnonymous;
    const shareReason = body.shareReason;
    const confirmedNoPersonalInfo = body.confirmedNoPersonalInfo;
    if (
      typeof discussionSessionId !== "string" ||
      !uuidPattern.test(discussionSessionId) ||
      typeof isAnonymous !== "boolean" ||
      typeof shareReason !== "boolean" ||
      confirmedNoPersonalInfo !== true
    ) {
      return errorResponse("공개 설정과 개인정보 확인을 완료해 주세요.", "INVALID_REQUEST", 400);
    }

    const authorName =
      !isAnonymous && typeof body.authorName === "string"
        ? body.authorName.trim()
        : null;
    const publicReason =
      shareReason && typeof body.publicReason === "string"
        ? body.publicReason.trim()
        : null;
    if (!isAnonymous && (!authorName || authorName.length > 40)) {
      return errorResponse("공개할 닉네임은 1~40자로 입력해 주세요.", "INVALID_AUTHOR_NAME", 400);
    }
    if (shareReason && (!publicReason || publicReason.length > 500)) {
      return errorResponse("공개할 근거는 1~500자로 입력해 주세요.", "INVALID_PUBLIC_REASON", 400);
    }

    const { data, error: publishError } =
      await authentication.value.client.rpc("publish_agora_post", {
        p_discussion_session_id: discussionSessionId,
        p_is_anonymous: isAnonymous,
        p_author_name: authorName,
        p_share_reason: shareReason,
        p_public_reason: publicReason,
      });
    if (publishError) {
      if (publishError.code === "P0002") {
        return errorResponse(
          "완료된 토론을 찾지 못했거나 게시물이 관리자에 의해 숨김 처리되었습니다.",
          "DISCUSSION_NOT_PUBLISHABLE",
          409,
        );
      }
      if (publishError.code === "22023") {
        return errorResponse("공개 설정을 확인해 주세요.", "INVALID_PUBLICATION", 400);
      }
      if (publishError.code === "42501") {
        return errorResponse("공개 권한을 확인할 수 없습니다.", "FORBIDDEN", 403);
      }
      console.error("Could not publish Agora post:", publishError.message);
      return errorResponse("아고라 공개 설정을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const post = data?.[0];
    if (!post) {
      return errorResponse("공개 결과를 확인하지 못했습니다.", "EMPTY_RESULT", 500);
    }

    return Response.json(
      {
        postId: post.post_id,
        publishedAt: post.published_at,
        isHidden: post.is_hidden,
      },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Agora publish error:", error);
    return errorResponse("아고라 공개 설정을 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
