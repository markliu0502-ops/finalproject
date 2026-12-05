import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ userId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  try {
    const { userId } = await context.params;
    if (!uuidPattern.test(userId)) {
      return errorResponse("사용자를 찾을 수 없습니다.", "INVALID_USER_ID", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { data, error } = await authentication.value.client.rpc("block_user", {
      p_target_id: userId,
    });
    if (error) {
      if (error.code === "22023") {
        return errorResponse("자기 자신은 차단할 수 없습니다.", "INVALID_TARGET", 400);
      }
      if (error.code === "P0002") {
        return errorResponse("사용자를 찾을 수 없습니다.", "USER_NOT_FOUND", 404);
      }
      console.error("Could not block user:", error.message);
      return errorResponse("사용자를 차단하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!data) {
      return errorResponse("차단 결과를 확인하지 못했습니다.", "EMPTY_RESULT", 500);
    }

    return Response.json(
      { blocked: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected user block error:", error);
    return errorResponse("사용자를 차단하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const { userId } = await context.params;
    if (!uuidPattern.test(userId)) {
      return errorResponse("사용자를 찾을 수 없습니다.", "INVALID_USER_ID", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { data, error } = await authentication.value.client.rpc("unblock_user", {
      p_target_id: userId,
    });
    if (error) {
      console.error("Could not unblock user:", error.message);
      return errorResponse("차단을 해제하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!data) {
      return errorResponse("차단한 사용자를 찾을 수 없습니다.", "BLOCK_NOT_FOUND", 404);
    }

    return Response.json(
      { unblocked: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected user unblock error:", error);
    return errorResponse("차단을 해제하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
