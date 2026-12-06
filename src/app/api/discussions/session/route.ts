import { getServiceDate } from "@/lib/service-date";
import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request) {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const discussionSessionId = new URL(request.url).searchParams.get(
      "discussionSessionId",
    );
    if (!discussionSessionId || !uuidPattern.test(discussionSessionId)) {
      return Response.json(
        { error: "토론 정보를 확인해 주세요.", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }

    const { client, user } = authentication.value;
    const { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id, question_id, current_step, completed_at")
      .eq("id", discussionSessionId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not load discussion session:", sessionError.message);
      return Response.json(
        { error: "토론 정보를 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (!session) {
      return Response.json(
        { error: "토론을 찾을 수 없습니다.", code: "SESSION_NOT_FOUND" },
        { status: 404 },
      );
    }

    const [
      { data: question, error: questionError },
      { data: options, error: optionsError },
      { data: result, error: resultError },
    ] = await Promise.all([
      client
        .from("daily_questions")
        .select("scenario, question_text, publication_date")
        .eq("id", session.question_id)
        .single(),
      client
        .from("question_options")
        .select("id, option_text, display_order")
        .eq("question_id", session.question_id)
        .order("display_order", { ascending: true }),
      client
        .from("discussion_results")
        .select(
          "id, initial_option_id, initial_reason, provisional_option_id, provisional_reason, public_statement, statistics_consent, publication_consent, public_reason, reason_publication_consent",
        )
        .eq("discussion_session_id", session.id)
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);

    if (questionError || optionsError || resultError) {
      console.error(
        "Could not load discussion details:",
        questionError?.message ??
          optionsError?.message ??
          resultError?.message,
      );
      return Response.json(
        { error: "토론 내용을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    return Response.json(
      { session, question, options, result, serviceDate: await getServiceDate(client, user.id) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return Response.json(
        { error: "Supabase 설정을 확인해 주세요.", code: "SUPABASE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    console.error("Unexpected discussion session error:", error);
    return Response.json(
      { error: "토론 정보를 불러오지 못했습니다.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
