import { classroomStartDate } from "@/lib/classroom";
import { addCalendarDays } from "@/lib/service-date";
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

    const { client, user } = authentication.value;
    const [
      { data: profile, error: profileError },
      { data: completedSessions, error: sessionsError },
      { data: storedBricks, error: bricksError },
    ] = await Promise.all([
      client
        .from("profiles")
        .select("has_completed_onboarding")
        .eq("id", user.id)
        .maybeSingle(),
      client
        .from("discussion_sessions")
        .select("id, question_id")
        .eq("user_id", user.id)
        .not("completed_at", "is", null)
        .order("completed_at", { ascending: true })
        .order("id", { ascending: true }),
      client
        .from("thought_bricks")
        .select("id, discussion_result_id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true }),
    ]);

    const queryError = profileError ?? sessionsError ?? bricksError;
    if (queryError || !profile) {
      console.error("Could not load user progress:", queryError?.message);
      return errorResponse("사유의 탑 기록을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    let pendingQuery = client.from("discussion_sessions")
      .select("id, current_step").eq("user_id", user.id).is("completed_at", null)
      .order("created_at", { ascending: false });
    if (process.env.CLASSROOM_MODE === "true") {
      const {data: activeQuestions, error: activeError} = await client.from("daily_questions").select("id").gte("publication_date", classroomStartDate).lte("publication_date", addCalendarDays(classroomStartDate,2));
      if (activeError) return errorResponse("체험 질문을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      pendingQuery = pendingQuery.in("question_id", (activeQuestions?.length ? activeQuestions.map(q=>q.id) : ["00000000-0000-0000-0000-000000000000"]));
    }
    const { data: pending, error: pendingError } = await pendingQuery;
    if (pendingError) return errorResponse("진행 중 토론을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    const sessions = completedSessions ?? [];
    const bricks = storedBricks ?? [];
    const sessionIds = sessions.map((session) => session.id);
    const questionIds = [...new Set(sessions.map((session) => session.question_id))];

    let results: {
      id: string;
      discussion_session_id: string;
      final_statement: string | null;
    }[] = [];
    if (sessionIds.length) {
      const { data, error } = await client
        .from("discussion_results")
        .select("id, discussion_session_id, final_statement")
        .eq("user_id", user.id)
        .in("discussion_session_id", sessionIds);
      if (error) {
        console.error("Could not load completed discussion results:", error.message);
        return errorResponse("사유의 탑 기록을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }
      results = data ?? [];
    }

    let questions: { id: string; title: string; question_text: string }[] = [];
    if (questionIds.length) {
      const { data, error } = await client
        .from("daily_questions")
        .select("id, title, question_text")
        .in("id", questionIds);
      if (error) {
        console.error("Could not load tower question details:", error.message);
        return errorResponse("사유의 탑 질문을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
      }
      questions = data ?? [];
    }

    if (results.length !== sessions.length || bricks.length !== sessions.length) {
      console.error("Completed discussions and thought bricks are inconsistent:", {
        completedDiscussionCount: sessions.length,
        resultCount: results.length,
        brickCount: bricks.length,
      });
      return errorResponse(
        "완료한 토론과 사유의 탑 벽돌 기록이 일치하지 않습니다.",
        "TOWER_INCONSISTENT",
        500,
      );
    }

    const resultBySession = new Map(
      results.map((result) => [result.discussion_session_id, result]),
    );
    const brickByResult = new Map(
      bricks.map((brick) => [brick.discussion_result_id, brick]),
    );
    const questionById = new Map(questions.map((question) => [question.id, question]));
    const towerBricks = [];

    for (const session of sessions) {
      const result = resultBySession.get(session.id);
      const brick = result ? brickByResult.get(result.id) : undefined;
      const question = questionById.get(session.question_id);
      if (!result?.final_statement?.trim() || !brick || !question) {
        console.error("A completed tower brick is missing its discussion details.");
        return errorResponse(
          "사유의 탑 벽돌에 연결된 토론 내용을 불러오지 못했습니다.",
          "TOWER_INCONSISTENT",
          500,
        );
      }
      towerBricks.push({
        id: brick.id,
        discussionSessionId: session.id,
        createdAt: brick.created_at,
        questionTitle: question.title,
        questionText: question.question_text,
        finalStatement: result.final_statement,
      });
    }

    return Response.json(
      {
        hasCompletedOnboarding: profile.has_completed_onboarding,
        pendingCount: pending?.length ?? 0,
        latestPending: pending?.[0] ?? null,
        brickCount: towerBricks.length,
        completedDiscussionCount: sessions.length,
        bricks: towerBricks,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected user progress error:", error);
    return errorResponse("사유의 탑 기록을 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
