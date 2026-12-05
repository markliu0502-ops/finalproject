import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ userId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  await connection();

  try {
    const { userId } = await context.params;
    if (!uuidPattern.test(userId)) {
      return errorResponse("친구 프로필을 찾을 수 없습니다.", "INVALID_USER_ID", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client } = authentication.value;
    const [
      { data: profiles, error: profileError },
      { data: discussions, error: discussionsError },
    ] = await Promise.all([
      client.rpc("get_friend_profile", { p_target_id: userId }),
      client.rpc("get_friend_public_posts", { p_target_id: userId }),
    ]);

    if (profileError?.code === "P0002" || discussionsError?.code === "P0002") {
      return errorResponse(
        "친구가 아니거나 차단 관계인 사용자입니다.",
        "FRIEND_PROFILE_UNAVAILABLE",
        404,
      );
    }
    if (profileError || discussionsError) {
      console.error(
        "Could not load friend profile:",
        profileError?.message ?? discussionsError?.message,
      );
      return errorResponse("친구 프로필을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const profile = profiles?.[0];
    if (!profile) {
      return errorResponse(
        "친구가 아니거나 차단 관계인 사용자입니다.",
        "FRIEND_PROFILE_UNAVAILABLE",
        404,
      );
    }

    const stage = profile.public_brick_count >= 15
      ? 3
      : profile.public_brick_count >= 5
        ? 2
        : profile.public_brick_count > 0
          ? 1
          : 0;
    const stageLabel = [
      "공개된 벽돌이 아직 없어요",
      "생각의 씨앗",
      "사유를 쌓는 중",
      "사유의 탑을 세우는 중",
    ][stage];

    return Response.json(
      {
        profile: {
          userId: profile.user_id,
          displayName: profile.display_name,
          avatarStyle: profile.avatar_style,
          publicBrickCount: profile.public_brick_count,
          characterStage: stage,
          characterStageLabel: stageLabel,
        },
        publicDiscussions: (discussions ?? []).map((discussion) => ({
          id: discussion.id,
          questionTitle: discussion.question_title,
          questionText: discussion.question_text,
          optionText: discussion.option_text,
          finalStatement: discussion.final_statement,
          publicReason: discussion.public_reason,
          publishedAt: discussion.published_at,
          thoughtBrickId: discussion.thought_brick_id,
          reactionCount: discussion.reaction_count,
          isDemo: discussion.is_demo,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected friend profile error:", error);
    return errorResponse("친구 프로필을 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { userId } = await context.params;
    if (!uuidPattern.test(userId)) {
      return errorResponse("친구를 찾을 수 없습니다.", "INVALID_USER_ID", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { data, error } = await authentication.value.client.rpc(
      "remove_friendship",
      { p_target_id: userId },
    );
    if (error) {
      console.error("Could not remove friend:", error.message);
      return errorResponse("친구를 삭제하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!data) {
      return errorResponse("친구 관계를 찾을 수 없습니다.", "FRIEND_NOT_FOUND", 404);
    }

    return Response.json(
      { removed: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected friend removal error:", error);
    return errorResponse("친구를 삭제하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
