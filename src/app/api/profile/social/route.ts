import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const avatarStyles = ["sage", "olive", "clay", "sky"] as const;

function isAvatarStyle(value: unknown): value is (typeof avatarStyles)[number] {
  return typeof value === "string" && avatarStyles.some((style) => style === value);
}

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function PATCH(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const payload: unknown = await request.json().catch(() => null);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return errorResponse("프로필 정보를 확인해 주세요.", "INVALID_PROFILE", 400);
    }
    const body = payload as Record<string, unknown>;
    const displayName =
      typeof body.displayName === "string" ? body.displayName.trim() : "";
    const avatarStyle = body.avatarStyle;
    if (displayName.length < 2 || displayName.length > 30) {
      return errorResponse("닉네임은 2~30자로 입력해 주세요.", "INVALID_NICKNAME", 400);
    }
    if (!isAvatarStyle(avatarStyle)) {
      return errorResponse("프로필 캐릭터 스타일을 선택해 주세요.", "INVALID_AVATAR", 400);
    }

    const { data, error } = await authentication.value.client
      .from("profiles")
      .update({ display_name: displayName, avatar_style: avatarStyle })
      .eq("id", authentication.value.user.id)
      .select("id, display_name, avatar_style")
      .maybeSingle();
    if (error) {
      console.error("Could not update social profile:", error.message);
      return errorResponse("프로필을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!data) {
      return errorResponse("프로필 정보를 찾을 수 없습니다.", "PROFILE_NOT_FOUND", 404);
    }

    return Response.json(
      {
        profile: {
          userId: data.id,
          displayName: data.display_name,
          avatarStyle: data.avatar_style,
        },
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected social profile update error:", error);
    return errorResponse("프로필을 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
