import { connection } from "next/server";
import { addCalendarDays, getSeoulDate, getServiceDate } from "@/lib/service-date";
import {
  createServiceRoleSupabaseClient,
  createUserSupabaseClient,
  SupabaseConfigurationError,
} from "@/lib/supabase/server";

function isMissingSession(error: { name?: string; status?: number } | null) {
  return Boolean(
    error &&
      error.name !== "AuthSessionMissingError" &&
      error.status !== 401,
  );
}

function errorResponse(error: string, code: string, status: number) {
  return Response.json({ error, code }, { status });
}

export async function GET() {
  await connection();

  try {
    const userClient = await createUserSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser();

    if (user && isMissingSession(authError)) {
      console.error("Could not verify Eponymoi notification viewer:", authError?.message);
      return errorResponse("로그인 상태를 확인하지 못했습니다.", "AUTH_ERROR", 503);
    }

    if (!user && process.env.CLASSROOM_MODE === "true") return Response.json({question:null,isAuthenticated:false,destination:"/eponymoi"});
    const serviceDate = user
      ? await getServiceDate(userClient, user.id)
      : getSeoulDate();
    const publicationDate = addCalendarDays(serviceDate, -1);
    const serviceClient = createServiceRoleSupabaseClient();
    const { data: question, error } = await serviceClient
      .from("daily_questions")
      .select("id, title, notification_text, publication_date")
      .eq("publication_date", publicationDate)
      .maybeSingle();

    if (error) {
      console.error("Could not load Eponymoi notification copy:", error.message);
      return errorResponse("어제 질문 안내를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      {
        question: question
          ? {
              id: question.id,
              title: question.title,
              notificationText: question.notification_text,
              publicationDate: question.publication_date,
            }
          : null,
        isAuthenticated: Boolean(user),
        destination: question ? `/eponymoi?questionId=${question.id}` : "/eponymoi",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected Eponymoi notification error:", error);
    return errorResponse("어제 질문 안내를 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
