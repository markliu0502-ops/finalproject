import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ postId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { postId } = await context.params;
    if (!uuidPattern.test(postId)) {
      return errorResponse("게시물을 찾을 수 없습니다.", "INVALID_POST", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { data, error } = await authentication.value.client.rpc(
      "toggle_agora_reaction",
      { p_post_id: postId },
    );
    if (error) {
      if (error.code === "P0002") {
        return errorResponse("게시물을 찾을 수 없습니다.", "POST_NOT_FOUND", 404);
      }
      if (error.code === "42501") {
        const blocked = error.message.toLowerCase().includes("blocked");
        return errorResponse(
          blocked
            ? "차단 관계에서는 서로의 게시물에 공감할 수 없습니다."
            : "자신의 게시물에는 공감을 표시할 수 없습니다.",
          blocked ? "BLOCKED_INTERACTION" : "OWN_POST_REACTION",
          403,
        );
      }
      console.error("Could not update Agora reaction:", error.message);
      return errorResponse("공감 상태를 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const result = data?.[0];
    if (!result) {
      return errorResponse("공감 상태를 확인하지 못했습니다.", "EMPTY_RESULT", 500);
    }

    return Response.json(
      { liked: result.liked, reactionCount: result.current_reaction_count },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Agora reaction error:", error);
    return errorResponse("공감 상태를 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
