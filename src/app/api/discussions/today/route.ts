import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { getServiceDate } from "@/lib/service-date";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

export async function GET() {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client, user } = authentication.value;
    const today = await getServiceDate(client, user.id);
    const { data: question, error: questionError } = await client
      .from("daily_questions")
      .select("id, title, scenario, question_text, is_test_question, publication_date")
      .eq("publication_date", today)
      .maybeSingle();

    if (questionError) {
      console.error("Could not load today's question:", questionError.message);
      return Response.json(
        { error: "오늘 질문을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (!question) {
      return Response.json(
        { error: "오늘 공개된 질문이 아직 없습니다.", code: "TODAY_QUESTION_NOT_FOUND" },
        { status: 404 },
      );
    }

    const [{ data: options, error: optionsError }, { data: session, error: sessionError }] =
      await Promise.all([
        client
          .from("question_options")
          .select("id, option_text, display_order")
          .eq("question_id", question.id)
          .order("display_order", { ascending: true }),
        client
          .from("discussion_sessions")
          .select("id, current_step, created_at")
          .eq("user_id", user.id)
          .eq("question_id", question.id)
          .is("completed_at", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if (optionsError || sessionError) {
      console.error(
        "Could not load today's discussion:",
        optionsError?.message ?? sessionError?.message,
      );
      return Response.json(
        { error: "질문 선택지를 불러오지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    let result: {
      initial_option_id: string | null;
      initial_reason: string | null;
    } | null = null;

    if (session) {
      const { data, error } = await client
        .from("discussion_results")
        .select("initial_option_id, initial_reason")
        .eq("discussion_session_id", session.id)
        .maybeSingle();

      if (error) {
        console.error("Could not load saved first answer:", error.message);
        return Response.json(
          { error: "저장된 답변을 불러오지 못했습니다.", code: "DATABASE_ERROR" },
          { status: 500 },
        );
      }
      result = data;
    }

    return Response.json(
      { question, options, session, result },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return Response.json(
        { error: "Supabase 설정을 확인해 주세요.", code: "SUPABASE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    console.error("Unexpected daily question error:", error);
    return Response.json(
      { error: "오늘 질문을 불러오지 못했습니다.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
