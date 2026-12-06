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
  if (!isLocalDevelopmentRequest(request) && process.env.DEMO_MODE !== "true") {
    return unavailableResponse();
  }

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }
    if (!isLocalDevelopmentRequest(request)) {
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
  if (!isLocalDevelopmentRequest(request) && process.env.DEMO_MODE !== "true") {
    return unavailableResponse();
  }

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }
    if (!isLocalDevelopmentRequest(request)) {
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
      (!isLocalDevelopmentRequest(request) && ![0, 1].includes(payload.offsetDays))
    ) {
      return errorResponse(
        `날짜 이동은 ${minimumOffset}일에서 ${maximumOffset}일 사이의 정수여야 합니다.`,
        "INVALID_OFFSET",
        400,
      );
    }

    const { user } = authentication.value;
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
        serviceDate: addCalendarDays(actualDate, payload.offsetDays),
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
