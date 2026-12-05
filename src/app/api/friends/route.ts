import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function GET() {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client } = authentication.value;
    const [
      { data: profiles, error: profileError },
      { data: friends, error: friendsError },
      { data: incoming, error: incomingError },
      { data: outgoing, error: outgoingError },
      { data: blocked, error: blockedError },
    ] = await Promise.all([
      client.rpc("get_own_social_profile"),
      client.rpc("list_my_social_people", { p_category: "friends" }),
      client.rpc("list_my_social_people", { p_category: "incoming" }),
      client.rpc("list_my_social_people", { p_category: "outgoing" }),
      client.rpc("list_my_social_people", { p_category: "blocked" }),
    ]);

    const queryError =
      profileError ?? friendsError ?? incomingError ?? outgoingError ?? blockedError;
    if (queryError) {
      console.error("Could not load social dashboard:", queryError.message);
      return errorResponse("친구 정보를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const profile = profiles?.[0];
    if (!profile) {
      return errorResponse("프로필 정보를 찾을 수 없습니다.", "PROFILE_NOT_FOUND", 404);
    }

    const mapPerson = (person: NonNullable<typeof friends>[number]) => ({
      userId: person.user_id,
      displayName: person.display_name,
      avatarStyle: person.avatar_style,
      friendshipId: person.friendship_id,
      status: person.status,
      createdAt: person.created_at,
    });

    return Response.json(
      {
        profile: {
          userId: profile.user_id,
          displayName: profile.display_name,
          avatarStyle: profile.avatar_style,
        },
        friends: (friends ?? []).map(mapPerson),
        incoming: (incoming ?? []).map(mapPerson),
        outgoing: (outgoing ?? []).map(mapPerson),
        blocked: (blocked ?? []).map(mapPerson),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected social dashboard error:", error);
    return errorResponse("친구 정보를 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
