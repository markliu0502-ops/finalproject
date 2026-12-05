import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ friendshipId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const { friendshipId } = await context.params;
    if (!uuidPattern.test(friendshipId)) {
      return errorResponse("친구 요청을 찾을 수 없습니다.", "INVALID_REQUEST_ID", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const payload: unknown = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return errorResponse("요청 처리 방법을 확인해 주세요.", "INVALID_DECISION", 400);
    }
    const decision = (payload as Record<string, unknown>).decision;
    if (decision !== "accept" && decision !== "reject") {
      return errorResponse("수락 또는 거절을 선택해 주세요.", "INVALID_DECISION", 400);
    }

    const { data, error } = await authentication.value.client.rpc(
      "respond_to_friendship",
      { p_friendship_id: friendshipId, p_decision: decision },
    );
    if (error) {
      if (error.code === "P0002") {
        return errorResponse("받은 친구 요청을 찾을 수 없습니다.", "REQUEST_NOT_FOUND", 404);
      }
      if (error.code === "42501") {
        return errorResponse("차단 관계에서는 친구 요청을 처리할 수 없습니다.", "BLOCKED_USER", 403);
      }
      if (error.code === "22023") {
        return errorResponse("요청 처리 방법을 확인해 주세요.", "INVALID_DECISION", 400);
      }
      console.error("Could not respond to friend request:", error.message);
      return errorResponse("친구 요청을 처리하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const status =
      data?.[0]?.status ?? (decision === "accept" ? "accepted" : "rejected");
    return Response.json(
      { status },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected friend response error:", error);
    return errorResponse("친구 요청을 처리하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
