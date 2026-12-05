import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function GET(request: Request) {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (
      query.length < 2 ||
      query.length > 80 ||
      (!uuidPattern.test(query) && query.includes("@"))
    ) {
      return errorResponse(
        "닉네임은 2~80자로 검색해 주세요. 이메일 주소는 검색할 수 없습니다.",
        "INVALID_SEARCH",
        400,
      );
    }

    const { data, error } = await authentication.value.client.rpc(
      "search_friend_users",
      { p_query: query },
    );
    if (error) {
      console.error("Could not search friend users:", error.message);
      return errorResponse("사용자를 검색하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      {
        users: (data ?? []).map((person) => ({
          userId: person.user_id,
          displayName: person.display_name,
          avatarStyle: person.avatar_style,
          relationshipState: person.relationship_state,
        })),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected friend search error:", error);
    return errorResponse("사용자를 검색하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
