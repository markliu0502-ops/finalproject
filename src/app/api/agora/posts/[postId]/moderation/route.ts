import { isAgoraModerator } from "@/lib/admin/agora";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ postId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { postId } = await context.params;
    if (!uuidPattern.test(postId)) {
      return errorResponse("게시물을 찾을 수 없습니다.", "INVALID_POST", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }
    if (!isAgoraModerator(authentication.value.user.email)) {
      return errorResponse("관리자 권한이 필요합니다.", "FORBIDDEN", 403);
    }

    const payload: unknown = await request.json().catch(() => null);
    if (
      !payload ||
      typeof payload !== "object" ||
      Array.isArray(payload) ||
      typeof (payload as Record<string, unknown>).isHidden !== "boolean"
    ) {
      return errorResponse("게시물 상태를 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const isHidden = (payload as { isHidden: boolean }).isHidden;
    const adminClient = createServiceRoleSupabaseClient();
    const { data, error } = await adminClient.rpc("moderate_agora_post", {
      p_post_id: postId,
      p_moderator_id: authentication.value.user.id,
      p_is_hidden: isHidden,
    });
    if (error?.code === "P0002") {
      return errorResponse("게시물을 찾을 수 없습니다.", "POST_NOT_FOUND", 404);
    }
    if (error) {
      console.error("Could not moderate Agora post:", error.message);
      return errorResponse("게시물 상태를 변경하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    const post = data?.[0];
    if (!post) {
      return errorResponse("게시물 상태를 확인하지 못했습니다.", "EMPTY_RESULT", 500);
    }

    return Response.json(
      { postId: post.post_id, isHidden: post.is_hidden },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Agora moderation error:", error);
    return errorResponse("게시물 상태를 변경하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
