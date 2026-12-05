import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { createUserSupabaseClient } from "@/lib/supabase/server";

export type AuthenticatedSupabase = {
  client: SupabaseClient<Database>;
  user: User;
};

export type AuthenticationResult =
  | { ok: true; value: AuthenticatedSupabase }
  | { ok: false; response: Response };

export async function requireAuthenticatedUser(): Promise<AuthenticationResult> {
  const client = await createUserSupabaseClient();
  const { data, error } = await client.auth.getUser();

  if (data.user) {
    return { ok: true, value: { client, user: data.user } };
  }

  if (
    !error ||
    error.name === "AuthSessionMissingError" ||
    error.status === 401
  ) {
    return {
      ok: false,
      response: Response.json(
        { error: "로그인이 필요합니다.", code: "UNAUTHENTICATED" },
        { status: 401 },
      ),
    };
  }

  console.error("Supabase authentication check failed:", error.message);
  return {
    ok: false,
    response: Response.json(
      { error: "로그인 상태를 확인하지 못했습니다.", code: "AUTH_UNAVAILABLE" },
      { status: 503 },
    ),
  };
}
