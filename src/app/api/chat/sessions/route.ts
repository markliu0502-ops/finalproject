import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client, user } = authentication.value;
    let discussionSessionId: string | null = null;
    try {
      const payload: unknown = await request.json();
      if (
        payload &&
        typeof payload === "object" &&
        "discussionSessionId" in payload &&
        payload.discussionSessionId !== null
      ) {
        if (
          typeof payload.discussionSessionId !== "string" ||
          !uuidPattern.test(payload.discussionSessionId)
        ) {
          return Response.json(
            { error: "토론 정보를 확인해 주세요.", code: "INVALID_SESSION" },
            { status: 400 },
          );
        }
        discussionSessionId = payload.discussionSessionId;
      }
    } catch (error) {
      if (!(error instanceof SyntaxError)) {
        throw error;
      }
    }

    if (discussionSessionId) {
      const { data: discussion, error } = await client
        .from("discussion_sessions")
        .select("id")
        .eq("id", discussionSessionId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Could not verify linked discussion:", error.message);
        return Response.json(
          { error: "토론 정보를 확인하지 못했습니다.", code: "DATABASE_ERROR" },
          { status: 500 },
        );
      }
      if (!discussion) {
        return Response.json(
          { error: "토론을 찾을 수 없습니다.", code: "SESSION_NOT_FOUND" },
          { status: 404 },
        );
      }
    }

    const sessionQuery = () => client
      .from("chat_sessions")
      .select("id")
      .eq("user_id", user.id);
    const existing = discussionSessionId
      ? await sessionQuery()
          .eq("discussion_session_id", discussionSessionId)
          .maybeSingle()
      : await sessionQuery().is("discussion_session_id", null).maybeSingle();

    if (existing.error) {
      console.error("Could not load chat session:", existing.error.message);
      return Response.json(
        { error: "대화 기록을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    if (existing.data) {
      return Response.json({ sessionId: existing.data.id });
    }

    const created = await client
      .from("chat_sessions")
      .insert({
        user_id: user.id,
        discussion_session_id: discussionSessionId,
      })
      .select("id")
      .single();

    if (!created.error) {
      return Response.json({ sessionId: created.data.id }, { status: 201 });
    }

    if (created.error.code === "23505") {
      const concurrentQuery = () => client
        .from("chat_sessions")
        .select("id")
        .eq("user_id", user.id);
      const concurrentSession = discussionSessionId
        ? await concurrentQuery()
            .eq("discussion_session_id", discussionSessionId)
            .single()
        : await concurrentQuery().is("discussion_session_id", null).single();

      if (!concurrentSession.error) {
        return Response.json({ sessionId: concurrentSession.data.id });
      }
    }

    console.error("Could not create chat session:", created.error.message);
    return Response.json(
      { error: "대화방을 만들지 못했습니다.", code: "DATABASE_ERROR" },
      { status: 500 },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return Response.json(
        { error: "Supabase 설정을 확인해 주세요.", code: "SUPABASE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    console.error("Unexpected chat session error:", error);
    return Response.json(
      { error: "대화방을 준비하지 못했습니다.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
