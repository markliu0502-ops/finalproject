import { NextResponse } from "next/server";
import { createUserSupabaseClient } from "@/lib/supabase/server";
import { getSafeReturnPath } from "@/lib/auth-return-path";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const returnPath = getSafeReturnPath(url.searchParams.get("next"));

  function redirectToLogin(error: string) {
    const loginUrl = new URL("/login", url);
    loginUrl.searchParams.set("error", error);
    loginUrl.searchParams.set("next", returnPath);
    return NextResponse.redirect(loginUrl);
  }

  if (!code) {
    return redirectToLogin("confirmation");
  }

  try {
    const supabase = await createUserSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("Could not complete email confirmation:", error.message);
      return redirectToLogin("confirmation");
    }
    return NextResponse.redirect(new URL(returnPath, url));
  } catch (error) {
    console.error("Could not initialize email confirmation:", error);
    return redirectToLogin("configuration");
  }
}
