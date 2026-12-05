"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export function AuthNavigation() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    void Promise.resolve().then(() => {
      if (!active) {
        return;
      }

      try {
        const supabase = createBrowserSupabaseClient();
        void supabase.auth
          .getUser()
          .then(({ data, error: authError }) => {
            if (!active) {
              return;
            }
            if (authError) {
              setError("로그인 상태를 확인하지 못했습니다.");
              return;
            }
            setIsAuthenticated(Boolean(data.user));
          })
          .catch(() => {
            if (active) {
              setError("로그인 상태를 확인하지 못했습니다.");
            }
          });

        const {
          data: { subscription },
        } = supabase.auth.onAuthStateChange((_event, session) => {
          if (active) {
            setIsAuthenticated(Boolean(session?.user));
          }
        });
        unsubscribe = () => subscription.unsubscribe();
      } catch (authError) {
        setError(
          authError instanceof Error
            ? authError.message
            : "Supabase 브라우저 설정이 필요합니다.",
        );
      }
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  async function signOut() {
    setError(null);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) {
        throw signOutError;
      }
      setIsAuthenticated(false);
      router.push("/login");
      router.refresh();
    } catch (signOutError) {
      setError(
        signOutError instanceof Error
          ? signOutError.message
          : "로그아웃하지 못했습니다.",
      );
    }
  }

  return (
    <div className="flex items-center gap-3">
      {isAuthenticated ? (
        <button
          className="text-sm text-[#687A67] transition hover:text-[#35483E]"
          onClick={() => void signOut()}
          type="button"
        >
          로그아웃
        </button>
      ) : (
        <Link
          className="text-sm text-[#687A67] transition hover:text-[#35483E]"
          href="/login"
        >
          회원가입·로그인
        </Link>
      )}
      {error ? (
        <span className="text-xs text-[#9A5E4E]" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
