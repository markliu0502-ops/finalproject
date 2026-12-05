import { connection } from "next/server";
import { requireAuthenticatedUser } from "@/lib/chat/auth";
import {
  ageGroups,
  conversationLengths,
  conversationTones,
  counterargumentStrengths,
  defaultUserPreferenceValues,
  interestAreas,
  occupationStatuses,
  philosophyLevels,
  questionDifficulties,
  type UserPreferenceValues,
} from "@/lib/preferences";
import { SupabaseConfigurationError } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

type ValueOption = { value: string; label: string };

function isOptionValue<const T extends readonly ValueOption[]>(
  value: unknown,
  options: T,
): value is T[number]["value"] {
  return (
    typeof value === "string" &&
    options.some((option) => option.value === value)
  );
}

function isNullableOptionValue<const T extends readonly ValueOption[]>(
  value: unknown,
  options: T,
): value is T[number]["value"] | null {
  return value === null || isOptionValue(value, options);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toPreferenceValues(
  row: Database["public"]["Tables"]["user_preferences"]["Row"],
): UserPreferenceValues {
  return {
    ageGroup: row.age_group,
    interests: row.interests,
    occupationStatus: row.occupation_status,
    philosophyLevel: row.philosophy_level,
    tone: row.conversation_tone,
    difficulty: row.question_difficulty,
    counterargumentStrength: row.counterargument_strength,
    conversationLength: row.conversation_length,
  };
}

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

    const { data, error } = await authentication.value.client
      .from("user_preferences")
      .select(
        "user_id, age_group, interests, occupation_status, philosophy_level, conversation_tone, question_difficulty, counterargument_strength, conversation_length, created_at, updated_at",
      )
      .eq("user_id", authentication.value.user.id)
      .maybeSingle();

    if (error) {
      console.error("Could not load user preferences:", error.message);
      return errorResponse("사전 정보를 불러오지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      {
        preferences: data ? toPreferenceValues(data) : defaultUserPreferenceValues,
        saved: Boolean(data),
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected preference load error:", error);
    return errorResponse("사전 정보를 불러오지 못했습니다.", "INTERNAL_ERROR", 500);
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

    if (
      !isRecord(payload) ||
      !isNullableOptionValue(payload.ageGroup, ageGroups) ||
      !Array.isArray(payload.interests) ||
      payload.interests.length > 10 ||
      !payload.interests.every((value) => isOptionValue(value, interestAreas)) ||
      !isNullableOptionValue(payload.occupationStatus, occupationStatuses) ||
      !isNullableOptionValue(payload.philosophyLevel, philosophyLevels) ||
      !isOptionValue(payload.tone, conversationTones) ||
      !isOptionValue(payload.difficulty, questionDifficulties) ||
      !isOptionValue(payload.counterargumentStrength, counterargumentStrengths) ||
      !isOptionValue(payload.conversationLength, conversationLengths)
    ) {
      return errorResponse("사전 정보 선택을 확인해 주세요.", "INVALID_PREFERENCES", 400);
    }

    const { client, user } = authentication.value;
    const uniqueInterests = [...new Set(payload.interests)];
    const { data, error } = await client
      .from("user_preferences")
      .upsert(
        {
          user_id: user.id,
          age_group: payload.ageGroup,
          interests: uniqueInterests,
          occupation_status: payload.occupationStatus,
          philosophy_level: payload.philosophyLevel,
          conversation_tone: payload.tone,
          question_difficulty: payload.difficulty,
          counterargument_strength: payload.counterargumentStrength,
          conversation_length: payload.conversationLength,
        },
        { onConflict: "user_id" },
      )
      .select(
        "user_id, age_group, interests, occupation_status, philosophy_level, conversation_tone, question_difficulty, counterargument_strength, conversation_length, created_at, updated_at",
      )
      .single();

    if (error) {
      console.error("Could not save user preferences:", error.message);
      return errorResponse("사전 정보를 저장하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      { preferences: toPreferenceValues(data), saved: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected preference save error:", error);
    return errorResponse("사전 정보를 저장하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}

export async function DELETE() {
  try {
    const authentication = await requireAuthenticatedUser();
    if (!authentication.ok) {
      return authentication.response;
    }

    const { error } = await authentication.value.client
      .from("user_preferences")
      .delete()
      .eq("user_id", authentication.value.user.id);

    if (error) {
      console.error("Could not delete user preferences:", error.message);
      return errorResponse("사전 정보를 삭제하지 못했습니다.", "DATABASE_ERROR", 500);
    }

    return Response.json(
      { preferences: defaultUserPreferenceValues, saved: false },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) {
      return errorResponse("Supabase 설정을 확인해 주세요.", "SUPABASE_NOT_CONFIGURED", 503);
    }
    console.error("Unexpected preference deletion error:", error);
    return errorResponse("사전 정보를 삭제하지 못했습니다.", "INTERNAL_ERROR", 500);
  }
}
