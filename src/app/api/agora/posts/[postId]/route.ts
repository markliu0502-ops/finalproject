import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ postId: string }> };

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { postId } = await context.params;
    if (!uuidPattern.test(postId)) {
      return errorResponse("게시물을 찾을 수 없습니다.", "INVALID_POST", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { data, error } = await authentication.value.client
      .from("agora_posts")
      .delete()
      .eq("id", postId)
      .select("id")
      .maybeSingle();
    if (error) {
      console.error("Could not revoke Agora post:", error.message);
      return errorResponse("아고라 공개를 철회하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!data) {
      return errorResponse("게시물을 찾을 수 없습니다.", "POST_NOT_FOUND", 404);
    }

    return Response.json(
      { revoked: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Agora revocation error:", error);
    return errorResponse("아고라 공개를 철회하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
