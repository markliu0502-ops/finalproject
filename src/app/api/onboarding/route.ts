import { connection } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import { addCalendarDays, getServiceDate } from "@/lib/service-date";
import { SupabaseConfigurationError } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type UserClient = SupabaseClient<Database>;

type OnboardingPost = {
  id: string;
  optionText: string;
  keywords: string[];
  publicStatement: string;
  publicReason: string | null;
};

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function loadFirstVisitData(
  client: UserClient,
  userId: string,
  serviceDate: string,
) {
  const yesterday = addCalendarDays(serviceDate, -1);
  const { data: question, error: questionError } = await client
    .from("daily_questions")
    .select("id, title, scenario, question_text, publication_date")
    .eq("publication_date", yesterday)
    .maybeSingle();

  if (questionError) {
    throw new Error(`Could not load onboarding question: ${questionError.message}`);
  }
  if (!question) {
    return {
      question: null,
      options: [],
      post: null,
      existingOptionId: null,
      skipToToday: true,
    };
  }

  const [
    { data: options, error: optionsError },
    { data: response, error: responseError },
    { data: posts, error: postsError },
    { data: ownResults, error: ownResultsError },
  ] = await Promise.all([
    client
      .from("question_options")
      .select("id, option_text, display_order")
      .eq("question_id", question.id)
      .order("display_order", { ascending: true }),
    client
      .from("onboarding_responses")
      .select("option_id")
      .eq("user_id", userId)
      .eq("question_id", question.id)
      .maybeSingle(),
    client
      .from("eponymoi_posts")
      .select(
        "id, source_result_id, option_id, keywords, public_statement, public_reason, reason_publication_consent",
      )
      .eq("question_id", question.id)
      .order("published_at", { ascending: false })
      .limit(100),
    client
      .from("discussion_results")
      .select("id")
      .eq("user_id", userId)
      .eq("question_id", question.id),
  ]);

  const queryError =
    optionsError ?? responseError ?? postsError ?? ownResultsError;
  if (queryError) {
    throw new Error(`Could not load onboarding data: ${queryError.message}`);
  }

  const ownResultIds = new Set((ownResults ?? []).map((result) => result.id));
  const optionText = new Map(
    (options ?? []).map((option) => [option.id, option.option_text]),
  );
  const sourcePost = (posts ?? []).find(
    (candidate) =>
      !ownResultIds.has(candidate.source_result_id) &&
      candidate.public_statement.trim() &&
      optionText.has(candidate.option_id),
  );
  const post: OnboardingPost | null = sourcePost
    ? {
        id: sourcePost.id,
        optionText: optionText.get(sourcePost.option_id) ?? "",
        keywords: sourcePost.keywords,
        publicStatement: sourcePost.public_statement,
        publicReason:
          sourcePost.reason_publication_consent
            ? sourcePost.public_reason
            : null,
      }
    : null;

  return {
    question,
    options: options ?? [],
    post,
    existingOptionId: response?.option_id ?? null,
    skipToToday: post === null,
  };
}

async function completeOnboarding(client: UserClient, userId: string) {
  const { data, error } = await client
    .from("profiles")
    .update({ has_completed_onboarding: true })
    .eq("id", userId)
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(`Could not complete onboarding: ${error?.message ?? "No profile returned."}`);
  }
}

export async function GET() {
  await connection();

  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { client, user } = authentication.value;
    const { data: profile, error: profileError } = await client
      .from("profiles")
      .select("has_completed_onboarding")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Could not load onboarding status:", profileError.message);
      return errorResponse("첫 방문 상태를 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (!profile) {
      return errorResponse("사용자 프로필을 찾을 수 없습니다.", "PROFILE_NOT_FOUND", 404);
    }
    if (profile.has_completed_onboarding) {
      return Response.json(
        { completed: true },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const serviceDate = await getServiceDate(client, user.id);
    const visit = await loadFirstVisitData(client, user.id, serviceDate);
    return Response.json(
      { completed: false, ...visit },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected onboarding load error:", error);
    return errorResponse("첫 방문 안내를 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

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
      return errorResponse("요청 형식이 올바르지 않습니다.", "INVALID_REQUEST", 400);
    }
    if (!isRecord(payload) || typeof payload.action !== "string") {
      return errorResponse("첫 방문 요청을 확인해 주세요.", "INVALID_REQUEST", 400);
    }

    const { client, user } = authentication.value;
    const { data: profile, error: profileError } = await client
      .from("profiles")
      .select("has_completed_onboarding")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile) {
      console.error("Could not verify onboarding profile:", profileError?.message);
      return errorResponse("사용자 프로필을 확인하지 못했습니다.", "DATABASE_ERROR", 500);
    }
    if (profile.has_completed_onboarding) {
      return Response.json({ completed: true });
    }

    const serviceDate = await getServiceDate(client, user.id);
    const visit = await loadFirstVisitData(client, user.id, serviceDate);

    if (payload.action === "answer") {
      if (visit.skipToToday || !visit.question || !visit.post) {
        return errorResponse(
          "전날 공개된 실제 의견이 없어 오늘 질문으로 이동할 수 있습니다.",
          "NO_PUBLIC_OPINIONS",
          409,
        );
      }
      if (
        typeof payload.optionId !== "string" ||
        !uuidPattern.test(payload.optionId) ||
        !visit.options.some((option) => option.id === payload.optionId)
      ) {
        return errorResponse("전날 질문의 선택지를 골라 주세요.", "INVALID_OPTION", 400);
      }
      if (visit.existingOptionId) {
        return errorResponse(
          "첫 방문 답변은 이미 저장되어 있습니다.",
          "ONBOARDING_ALREADY_ANSWERED",
          409,
        );
      }

      const { error } = await client.from("onboarding_responses").insert({
        user_id: user.id,
        question_id: visit.question.id,
        option_id: payload.optionId,
      });
      if (error) {
        console.error("Could not save onboarding response:", error.message);
        return errorResponse("체험 답변을 저장하지 못했습니다.", "DATABASE_ERROR", 500);
      }

      return Response.json(
        { post: visit.post, selectedOptionId: payload.optionId },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (payload.action === "complete") {
      if (
        !visit.skipToToday &&
        visit.question &&
        !visit.existingOptionId
      ) {
        return errorResponse(
          "전날 질문에 먼저 답하고 실제 의견을 확인해 주세요.",
          "ONBOARDING_INCOMPLETE",
          409,
        );
      }

      await completeOnboarding(client, user.id);
      return Response.json({ completed: true, redirectTo: "/questions/today" });
    }

    return errorResponse("지원하지 않는 첫 방문 요청입니다.", "INVALID_ACTION", 400);
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected onboarding action error:", error);
    return errorResponse("첫 방문 과정을 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
