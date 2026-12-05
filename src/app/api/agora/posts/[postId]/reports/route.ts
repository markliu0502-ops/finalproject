import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedReasons = [
  "personal_information",
  "harassment",
  "hate_speech",
  "spam",
  "other",
] as const;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

type RouteContext = { params: Promise<{ postId: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    const { postId } = await context.params;
    if (!uuidPattern.test(postId)) {
      return errorResponse("게시물을 찾을 수 없습니다.", "INVALID_POST", 400);
    }

    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const payload: unknown = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return errorResponse("신고 내용을 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const body = payload as Record<string, unknown>;
    const reason = body.reason;
    const details =
      typeof body.details === "string" && body.details.trim()
        ? body.details.trim()
        : null;
    if (
      typeof reason !== "string" ||
      !allowedReasons.includes(reason as (typeof allowedReasons)[number]) ||
      (details !== null && details.length > 500)
    ) {
      return errorResponse("신고 내용을 확인해 주세요.", "INVALID_REPORT", 400);
    }

    const { data, error } = await authentication.value.client
      .from("agora_post_reports")
      .insert({
        post_id: postId,
        reporter_id: authentication.value.user.id,
        reason: reason as (typeof allowedReasons)[number],
        details,
      })
      .select("id")
      .single();
    if (error?.code === "23505") {
      return errorResponse("이 게시물은 이미 신고했어요.", "ALREADY_REPORTED", 409);
    }
    if (error) {
      if (error.code === "42501") {
        return errorResponse("신고할 수 없는 게시물입니다.", "POST_NOT_REPORTABLE", 404);
      }
      console.error("Could not report Agora post:", error.message);
      return errorResponse("신고를 접수하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      { reported: true, reportId: data.id },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Agora report error:", error);
    return errorResponse("신고를 접수하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
