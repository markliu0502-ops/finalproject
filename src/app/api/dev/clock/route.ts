import { classroomStartDate } from "@/lib/classroom";
import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { isLocalDevelopmentRequest } from "@/lib/dev-clock";
import { addCalendarDays, getSeoulDate, getServiceDate } from "@/lib/service-date";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

const minimumOffset = -30;
const maximumOffset = 30;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

function unavailableResponse() {
  return errorResponse("개발 환경에서만 사용할 수 있습니다.", "NOT_AVAILABLE", 404);
}

export async function GET(request: Request) {
  await connection();
  if (!isLocalDevelopmentRequest(request) && process.env.DEMO_MODE !== "true" && process.env.CLASSROOM_MODE !== "true") {
    return unavailableResponse();
  }

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }
    if (!isLocalDevelopmentRequest(request) && process.env.CLASSROOM_MODE !== "true") {
      const { client, user } = authentication.value;
      const { data: profile } = await client.from("profiles").select("is_demo").eq("id", user.id).maybeSingle();
      if (!profile?.is_demo) return unavailableResponse();
      const origin = request.headers.get("origin");
      if (origin && origin !== new URL(request.url).origin) return unavailableResponse();
    }

    const { client, user } = authentication.value;
    const [{ data: override, error }, serviceDate] = await Promise.all([
      client
        .from("dev_clock_overrides")
        .select("day_offset")
        .eq("user_id", user.id)
        .maybeSingle(),
      getServiceDate(client, user.id),
    ]);

    if (error) {
      console.error("Could not load development date offset:", error.message);
      return errorResponse("개발 날짜 설정을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      {
        actualDate: getSeoulDate(),
        serviceDate,
        offsetDays: override?.day_offset ?? 0,
        classroom: process.env.CLASSROOM_MODE === "true",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected development date load error:", error);
    return errorResponse("개발 날짜 설정을 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function POST(request: Request) {
  await connection();
  if (!isLocalDevelopmentRequest(request) && process.env.DEMO_MODE !== "true" && process.env.CLASSROOM_MODE !== "true") {
    return unavailableResponse();
  }

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }
    if (!isLocalDevelopmentRequest(request) && process.env.CLASSROOM_MODE !== "true") {
      const { client, user } = authentication.value;
      const { data: profile } = await client.from("profiles").select("is_demo").eq("id", user.id).maybeSingle();
      if (!profile?.is_demo) return unavailableResponse();
      const origin = request.headers.get("origin");
      if (origin && origin !== new URL(request.url).origin) return unavailableResponse();
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }

    if (
      typeof payload !== "object" ||
      payload === null ||
      !("offsetDays" in payload) ||
      typeof payload.offsetDays !== "number" ||
      !Number.isInteger(payload.offsetDays) ||
      payload.offsetDays < minimumOffset ||
      payload.offsetDays > maximumOffset ||
      (process.env.CLASSROOM_MODE === "true" ? ![0, 1, 2, 3].includes(payload.offsetDays) : (!isLocalDevelopmentRequest(request) && ![0, 1].includes(payload.offsetDays)))
    ) {
      return errorResponse(
        `날짜 이동은 ${minimumOffset}일에서 ${maximumOffset}일 사이의 정수여야 합니다.`,
        "INVALID_OFFSET",
        400,
      );
    }

    const { user, client } = authentication.value;
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) return unavailableResponse();
    if (process.env.CLASSROOM_MODE === "true") {
      const { data: clock, error: clockError } = await client.from("dev_clock_overrides").select("day_offset").eq("user_id", user.id).maybeSingle();
      if (clockError) return errorResponse("체험 날짜 확인 실패", "DATABASE_ERROR", 500);
      const previous = clock?.day_offset ?? 0;
      if (payload.offsetDays !== 0 && payload.offsetDays !== previous + 1) return errorResponse("하루씩 이동해 주세요.", "INVALID_OFFSET", 400);
      if (payload.offsetDays === 0) {
        const { error: resetError } = await client.rpc("reset_classroom_experience");
        if (resetError) return errorResponse("체험 초기화 실패", "DATABASE_ERROR", 500);
      } else {
        const date = addCalendarDays(classroomStartDate, previous);
        if (previous > 0) {
          const { data: priorQuestion } = await client.from("daily_questions").select("id").eq("publication_date", addCalendarDays(date, -1)).maybeSingle();
          const { data: priorSession } = priorQuestion ? await client.from("discussion_sessions").select("id").eq("user_id", user.id).eq("question_id", priorQuestion.id).not("completed_at", "is", null).limit(1).maybeSingle() : {data: null};
          if (!priorSession) return errorResponse("어제 토론을 먼저 마무리해 주세요.", "DISCUSSION_INCOMPLETE", 409);
        }
        const { data: question } = await client.from("daily_questions").select("id").eq("publication_date", date).maybeSingle();
        const { data: sessions } = question ? await client.from("discussion_sessions").select("current_step").eq("user_id", user.id).eq("question_id", question.id).gte("current_step", 4).limit(1) : {data: []};
        const { data: results } = question ? await client.from("discussion_results").select("provisional_option_id").eq("user_id", user.id).eq("question_id", question.id).not("provisional_option_id", "is", null).limit(1) : {data: []};
        if (!sessions?.length || !results?.length) return errorResponse("오늘의 잠정 입장을 먼저 저장해 주세요.", "DISCUSSION_INCOMPLETE", 409);
      }
    }
    const serviceClient = createServiceRoleSupabaseClient();
    const { error } =
      payload.offsetDays === 0
        ? await serviceClient
            .from("dev_clock_overrides")
            .delete()
            .eq("user_id", user.id)
        : await serviceClient.from("dev_clock_overrides").upsert(
            {
              user_id: user.id,
              day_offset: payload.offsetDays,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" },
          );

    if (error) {
      console.error("Could not save development date offset:", error.message);
      return errorResponse("개발 날짜 설정을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const actualDate = getSeoulDate();
    return Response.json(
      {
        actualDate,
        serviceDate: addCalendarDays(process.env.CLASSROOM_MODE === "true" ? classroomStartDate : actualDate, payload.offsetDays),
        offsetDays: payload.offsetDays,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected development date save error:", error);
    return errorResponse("개발 날짜 설정을 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
