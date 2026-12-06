import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { getServiceDate } from "@/lib/service-date";
import { SupabaseConfigurationError } from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const maximumReasonLength = 2000;

export async function POST(request: Request) {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return Response.json(
        { error: "요청 형식이 올바르지 않습니다.", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }

    if (
      !payload ||
      typeof payload !== "object" ||
      !("optionId" in payload) ||
      !("reason" in payload) ||
      typeof payload.optionId !== "string" ||
      !uuidPattern.test(payload.optionId) ||
      typeof payload.reason !== "string"
    ) {
      return Response.json(
        { error: "선택과 이유를 확인해 주세요.", code: "INVALID_REQUEST" },
        { status: 400 },
      );
    }

    const reason = payload.reason.trim();
    if (hasCrisisSignal(reason)) return Response.json({ error: crisisSupportText, code: "CRISIS_SUPPORT" }, { status: 422 });
    if (!reason) {
      return Response.json(
        { error: "이 선택을 한 이유를 한 문장으로 적어 주세요.", code: "EMPTY_REASON" },
        { status: 400 },
      );
    }
    if (reason.length > maximumReasonLength) {
      return Response.json(
        { error: "이유는 2,000자 이내로 적어 주세요.", code: "REASON_TOO_LONG" },
        { status: 413 },
      );
    }

    const { client, user } = authentication.value;
    const today = await getServiceDate(client, user.id);
    const { data: question, error: questionError } = await client
      .from("daily_questions")
      .select("id")
      .eq("publication_date", today)
      .maybeSingle();

    if (questionError) {
      console.error("Could not find today's question:", questionError.message);
      return Response.json(
        { error: "오늘 질문을 확인하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (!question) {
      return Response.json(
        { error: "오늘 공개된 질문이 아직 없습니다.", code: "TODAY_QUESTION_NOT_FOUND" },
        { status: 404 },
      );
    }

    const { data: option, error: optionError } = await client
      .from("question_options")
      .select("id")
      .eq("id", payload.optionId)
      .eq("question_id", question.id)
      .maybeSingle();

    if (optionError) {
      console.error("Could not verify selected option:", optionError.message);
      return Response.json(
        { error: "선택지를 확인하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }
    if (!option) {
      return Response.json(
        { error: "오늘 질문의 선택지를 골라 주세요.", code: "INVALID_OPTION" },
        { status: 400 },
      );
    }

    const { data: completed, error: completedError } = await client.from("discussion_sessions")
      .select("id").eq("user_id", user.id).eq("question_id", question.id)
      .not("completed_at", "is", null).limit(1).maybeSingle();
    if (completedError) return Response.json({ error: "완료 기록을 확인하지 못했습니다." }, { status: 500 });
    if (completed) return Response.json({ error: "오늘의 토론은 이미 완료했어요. 기록에서 확인하거나 초기화해 주세요." }, { status: 409 });

    let { data: session, error: sessionError } = await client
      .from("discussion_sessions")
      .select("id")
      .eq("user_id", user.id)
      .eq("question_id", question.id)
      .is("completed_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (sessionError) {
      console.error("Could not find discussion session:", sessionError.message);
      return Response.json(
        { error: "토론을 준비하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    if (!session) {
      const created = await client
        .from("discussion_sessions")
        .insert({ user_id: user.id, question_id: question.id, current_step: 1 })
        .select("id")
        .single();

      if (created.error?.code === "23505") {
        const concurrentSession = await client
          .from("discussion_sessions")
          .select("id")
          .eq("user_id", user.id)
          .eq("question_id", question.id)
          .is("completed_at", null)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        session = concurrentSession.data;
        sessionError = concurrentSession.error;
      } else {
        session = created.data;
        sessionError = created.error;
      }

      if (sessionError || !session) {
        console.error(
          "Could not create discussion session:",
          sessionError?.message ?? "No session returned.",
        );
        return Response.json(
          { error: "토론을 준비하지 못했습니다.", code: "DATABASE_ERROR" },
          { status: 500 },
        );
      }
    }

    const { data: existingResult, error: existingError } = await client.from("discussion_results")
      .select("id, initial_option_id, initial_reason")
      .eq("discussion_session_id", session.id).maybeSingle();
    if (existingError) return Response.json({ error: "기존 답변을 확인하지 못했습니다.", code: "DATABASE_ERROR" }, { status: 500 });
    if (existingResult?.initial_option_id && existingResult.initial_reason) {
      return Response.json({ discussionSessionId: session.id, resultId: existingResult.id });
    }

    const savedResult = await client
      .from("discussion_results")
      .upsert(
        {
          discussion_session_id: session.id,
          user_id: user.id,
          question_id: question.id,
          initial_option_id: option.id,
          initial_reason: reason,
        },
        { onConflict: "discussion_session_id" },
      )
      .select("id")
      .single();

    if (savedResult.error) {
      console.error("Could not save initial answer:", savedResult.error.message);
      return Response.json(
        { error: "답변을 저장하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    const updatedSession = await client
      .from("discussion_sessions")
      .update({ current_step: 2 })
      .eq("id", session.id)
      .select("id")
      .single();

    if (updatedSession.error) {
      console.error("Could not update discussion step:", updatedSession.error.message);
      return Response.json(
        { error: "토론 단계를 저장하지 못했습니다.", code: "DATABASE_ERROR" },
        { status: 500 },
      );
    }

    return Response.json(
      { discussionSessionId: session.id, resultId: savedResult.data.id },
      { status: 201, headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return Response.json(
        { error: "Supabase 설정을 확인해 주세요.", code: "SUPABASE_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    console.error("Unexpected discussion start error:", error);
    return Response.json(
      { error: "답변을 저장하지 못했습니다.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
