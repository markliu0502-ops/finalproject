import { connection } from "next/server";
import { isAggregationAdmin, hasConfiguredAggregationAdmins } from "@/lib/admin/aggregation";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { isLocalDevelopmentRequest } from "@/lib/dev-clock";
import { getServiceDate } from "@/lib/service-date";
import {
  createServiceRoleSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

function unavailableResponse() {
  return errorResponse("개발 관리자 기능은 로컬 개발 환경에서만 사용할 수 있습니다.", "NOT_AVAILABLE", 404);
}

async function requireDevelopmentAdmin(request: Request) {
  if (!isLocalDevelopmentRequest(request)) {
    return { response: unavailableResponse() } as const;
  }

  const authentication = await requireAuthenticatedUser();
  if (!authentication.ok) {
    return { response: authentication.response } as const;
  }

  if (!hasConfiguredAggregationAdmins()) {
    return {
      response: errorResponse(
        "AGGREGATION_ADMIN_EMAILS에 관리자 이메일을 설정해 주세요.",
        "ADMIN_NOT_CONFIGURED",
        503,
      ),
    } as const;
  }
  if (!isAggregationAdmin(authentication.value.user.email)) {
    return {
      response: errorResponse("집계 관리자만 사용할 수 있습니다.", "FORBIDDEN", 403),
    } as const;
  }

  return { authentication: authentication.value } as const;
}

export async function GET(request: Request) {
  await connection();

  try {
    const admin = await requireDevelopmentAdmin(request);
    if ("response" in admin) {
      return admin.response;
    }

    const { client, user } = admin.authentication;
    const serviceDate = await getServiceDate(client, user.id);
    const serviceClient = createServiceRoleSupabaseClient();
    const { data: questions, error: questionError } = await serviceClient
      .from("daily_questions")
      .select("id, title, publication_date")
      .lt("publication_date", serviceDate)
      .order("publication_date", { ascending: false })
      .limit(30);

    if (questionError) {
      console.error("Could not load aggregation questions:", questionError.message);
      return errorResponse("집계 대상 질문을 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const questionIds = (questions ?? []).map((question) => question.id);
    if (!questionIds.length) {
      return Response.json(
        { serviceDate, questions: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const [
      { data: runs, error: runsError },
      { data: statistics, error: statisticsError },
      { data: options, error: optionsError },
    ] = await Promise.all([
      serviceClient
        .from("daily_statistics_runs")
        .select("question_id, data_scope, respondent_count, distribution_public, aggregated_at")
        .in("question_id", questionIds),
      serviceClient
        .from("daily_statistics")
        .select("question_id, option_id, data_scope, response_count, respondent_count, response_percentage")
        .in("question_id", questionIds),
      serviceClient
        .from("question_options")
        .select("id, question_id, option_text, display_order")
        .in("question_id", questionIds)
        .order("display_order"),
    ]);

    const queryError = runsError ?? statisticsError ?? optionsError;
    if (queryError) {
      console.error("Could not load stored aggregation:", queryError.message);
      return errorResponse("저장된 집계 결과를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    const result = (questions ?? []).map((question) => {
      const questionRuns = (runs ?? []).filter((run) => run.question_id === question.id);
      const questionOptions = (options ?? []).filter(
        (option) => option.question_id === question.id,
      );
      const scopeRun = (scope: "community" | "demo") =>
        questionRuns.find((run) => run.data_scope === scope);
      const scopeStatistics = (scope: "community" | "demo") =>
        questionOptions.map((option) => {
          const statistic = (statistics ?? []).find(
            (row) =>
              row.question_id === question.id &&
              row.option_id === option.id &&
              row.data_scope === scope,
          );
          return {
            optionId: option.id,
            optionText: option.option_text,
            responseCount: statistic?.response_count ?? 0,
            responsePercentage: statistic?.response_percentage ?? 0,
          };
        });
      const communityRun = scopeRun("community");
      const demoRun = scopeRun("demo");

      return {
        ...question,
        aggregatedAt: communityRun?.aggregated_at ?? null,
        community: {
          respondentCount: communityRun?.respondent_count ?? null,
          distributionPublic: communityRun?.distribution_public ?? false,
          options: scopeStatistics("community"),
        },
        demo: {
          respondentCount: demoRun?.respondent_count ?? null,
          options: scopeStatistics("demo"),
        },
      };
    });

    return Response.json(
      { serviceDate, questions: result },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected aggregation admin load error:", error);
    return errorResponse("집계 관리자 정보를 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function POST(request: Request) {
  await connection();

  try {
    const admin = await requireDevelopmentAdmin(request);
    if ("response" in admin) {
      return admin.response;
    }

    let payload: unknown;
    try {
      payload = await request.json();
    } catch {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }
    if (!payload || typeof payload !== "object") {
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }

    const serviceClient = createServiceRoleSupabaseClient();
    if ("action" in payload && payload.action === "mark-demo") {
      if (
        !("userId" in payload) ||
        typeof payload.userId !== "string" ||
        !uuidPattern.test(payload.userId) ||
        !("isDemo" in payload) ||
        typeof payload.isDemo !== "boolean"
      ) {
        return errorResponse("시연 계정 정보를 확인해 주세요.", "INVALID_REQUEST", 400);
      }

      const { data: userResults, error: resultError } = await serviceClient
        .from("discussion_results")
        .select("question_id")
        .eq("user_id", payload.userId);

      if (resultError) {
        console.error("Could not check demo account history:", resultError.message);
        return errorResponse("계정의 집계 이력을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
      }

      const questionIds = [...new Set((userResults ?? []).map((result) => result.question_id))];
      if (questionIds.length) {
        const { data: existingRuns, error: runError } = await serviceClient
          .from("daily_statistics_runs")
          .select("question_id")
          .in("question_id", questionIds);

        if (runError) {
          console.error("Could not check demo account aggregation:", runError.message);
          return errorResponse("계정의 집계 상태를 확인하지 못했습니다.", "DATABASE_ERROR", 500);
        }
        if (existingRuns?.length) {
          return errorResponse(
            "이미 집계된 질문에 참여한 계정은 분류를 바꿀 수 없습니다.",
            "AGGREGATION_ALREADY_EXISTS",
            409,
          );
        }
      }

      const { data: profile, error: profileError } = await serviceClient
        .from("profiles")
        .update({ is_demo: payload.isDemo })
        .eq("id", payload.userId)
        .select("id, is_demo")
        .maybeSingle();

      if (profileError) {
        console.error("Could not update demo account status:", profileError.message);
        return errorResponse("시연 계정 상태를 저장하지 못했습니다.", "DATABASE_ERROR", 500);
      }
      if (!profile) {
        return errorResponse("사용자 계정을 찾을 수 없습니다.", "PROFILE_NOT_FOUND", 404);
      }

      return Response.json(
        { userId: profile.id, isDemo: profile.is_demo },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (
      !("action" in payload) ||
      payload.action !== "aggregate" ||
      !("questionId" in payload) ||
      typeof payload.questionId !== "string" ||
      !uuidPattern.test(payload.questionId)
    ) {
      return errorResponse("집계할 질문을 선택해 주세요.", "INVALID_REQUEST", 400);
    }

    const { client, user } = admin.authentication;
    const serviceDate = await getServiceDate(client, user.id);
    const { data: question, error: questionError } = await serviceClient
      .from("daily_questions")
      .select("id, publication_date")
      .eq("id", payload.questionId)
      .maybeSingle();

    if (questionError) {
      console.error("Could not verify aggregation question:", questionError.message);
      return errorResponse("질문을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!question) {
      return errorResponse("질문을 찾을 수 없습니다.", "QUESTION_NOT_FOUND", 404);
    }
    if (question.publication_date >= serviceDate) {
      return errorResponse(
        "질문 공개일이 지난 뒤에 집계를 실행할 수 있습니다.",
        "QUESTION_NOT_CLOSED",
        409,
      );
    }

    const { data, error } = await serviceClient.rpc("aggregate_daily_statistics", {
      p_question_id: question.id,
      p_service_date: serviceDate,
    });

    if (error) {
      console.error("Could not aggregate daily statistics:", error.message);
      return errorResponse("질문 응답을 집계하지 못했습니다.", "AGGREGATION_ERROR", 500);
    }

    const cached =
      typeof data === "object" &&
      data !== null &&
      !Array.isArray(data) &&
      "cached" in data &&
      data.cached === true;

    return Response.json(
      { questionId: question.id, cached },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected aggregation admin request error:", error);
    return errorResponse("집계 작업을 완료하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
