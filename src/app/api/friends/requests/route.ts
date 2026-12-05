import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const payload: unknown = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return errorResponse("친구 요청 정보를 확인해 주세요.", "INVALID_REQUEST", 400);
    }
    const targetUserId = (payload as Record<string, unknown>).targetUserId;
    if (typeof targetUserId !== "string" || !uuidPattern.test(targetUserId)) {
      return errorResponse("사용자 ID를 확인해 주세요.", "INVALID_USER_ID", 400);
    }

    const { data, error } = await authentication.value.client.rpc(
      "request_friendship",
      { p_target_id: targetUserId },
    );
    if (error) {
      if (error.code === "P0002") {
        return errorResponse("사용자를 찾을 수 없습니다.", "USER_NOT_FOUND", 404);
      }
      if (error.code === "22023") {
        return errorResponse("자기 자신에게 친구 요청을 보낼 수 없습니다.", "INVALID_TARGET", 400);
      }
      if (error.code === "42501") {
        return errorResponse("차단 관계에서는 친구 요청을 보낼 수 없습니다.", "BLOCKED_USER", 403);
      }
      if (error.code === "23505") {
        return errorResponse("이미 친구이거나 요청이 대기 중입니다.", "REQUEST_EXISTS", 409);
      }
      if (error.code === "P0001") {
        const incomingRequest = error.message.includes("Accept or reject");
        return errorResponse(
          incomingRequest
            ? "상대가 보낸 요청이 있어요. 받은 요청에서 수락하거나 거절해 주세요."
            : "이전에 거절된 요청입니다. 상대가 새 요청을 보내기 전까지 기다려 주세요.",
          incomingRequest ? "INCOMING_REQUEST_EXISTS" : "REQUEST_REJECTED",
          409,
        );
      }
      console.error("Could not create friend request:", error.message);
      return errorResponse("친구 요청을 보내지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const result = data?.[0];
    if (!result) {
      return errorResponse("친구 요청 결과를 확인하지 못했습니다.", "EMPTY_RESULT", 500);
    }
    return Response.json(
      { friendshipId: result.friendship_id, status: result.status },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected friend request error:", error);
    return errorResponse("친구 요청을 보내지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
