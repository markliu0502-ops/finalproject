"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { getSafeReturnPath } from "@/lib/auth-return-path";

type AuthMode = "sign_in" | "sign_up";

export function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<AuthMode>("sign_in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResendingConfirmation, setIsResendingConfirmation] = useState(false);
  const [callbackErrorDismissed, setCallbackErrorDismissed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const callbackError = searchParams.get("error");
  const callbackErrorMessage =
    callbackError === "confirmation"
      ? "이메일 링크를 처리하지 못했어요. 계정은 이미 인증되었을 수 있으니 아래 '이미 계정이 있어요'를 눌러 로그인해 보세요. 링크가 만료되었거나 이미 사용되었다면 가입 이메일을 입력하고 확인 메일을 다시 보내세요."
      : callbackError === "configuration"
        ? "인증 설정을 확인하지 못했어요. Supabase URL과 인증 리디렉션 설정을 확인한 뒤 다시 시도해 주세요."
        : null;

  async function resendConfirmation() {
    const address = email.trim();
    if (!address) {
      setError("가입할 때 사용한 이메일을 입력해 주세요.");
      return;
    }

    setError(null);
    setMessage(null);
    setIsResendingConfirmation(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const returnPath = getSafeReturnPath(
        searchParams.get("next"),
      );
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: address,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(returnPath)}`,
        },
      });

      if (resendError) {
        throw resendError;
      }

      setCallbackErrorDismissed(true);
      setMessage(
        "확인 메일 재전송을 요청했어요. 발송 가능한 계정이라면 받은 편지함과 스팸함을 확인해 주세요.",
      );
    } catch (resendError) {
      setError(
        resendError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : resendError instanceof Error
            ? resendError.message
            : "확인 메일을 다시 보내지 못했습니다.",
      );
    } finally {
      setIsResendingConfirmation(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    if (password.length < 8) {
      setError("비밀번호는 8자 이상 입력해 주세요.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const returnPath = getSafeReturnPath(
        searchParams.get("next"),
      );
      if (mode === "sign_up") {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(returnPath)}`,
          },
        });

        if (signUpError) {
          throw signUpError;
        }
        if (!data.session) {
          setMessage(
            returnPath === "/onboarding"
              ? "확인 이메일을 보냈어요. 이메일 인증을 마치면 첫 방문 안내가 시작됩니다."
              : "확인 이메일을 보냈어요. 이메일 인증을 마치면 요청한 페이지로 이동합니다.",
          );
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          throw signInError;
        }
      }

      router.replace(returnPath);
      router.refresh();
    } catch (authError) {
      setError(
        authError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : authError instanceof Error
            ? authError.message
            : "인증을 완료하지 못했습니다.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const isSigningUp = mode === "sign_up";

  return (
    <form className="mt-7 space-y-4" onSubmit={submit}>
      {isSigningUp && <p className="text-xs text-[#77796F]">이 서비스는 만 14세 이상을 대상으로 합니다.</p>}
      <label className="block text-sm font-medium" htmlFor="auth-email">
        이메일
        <input
          autoComplete="email"
          className="mt-2 min-h-12 w-full rounded-xl border border-[#E4E1D7] bg-white px-4 text-sm font-normal outline-none focus:border-[#899984]"
          id="auth-email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </label>
      <label className="block text-sm font-medium" htmlFor="auth-password">
        비밀번호
        <input
          autoComplete={isSigningUp ? "new-password" : "current-password"}
          className="mt-2 min-h-12 w-full rounded-xl border border-[#E4E1D7] bg-white px-4 text-sm font-normal outline-none focus:border-[#899984]"
          id="auth-password"
          minLength={8}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </label>

      {message ? (
        <p className="rounded-xl bg-[#EEF1E9] p-3 text-sm leading-6 text-[#536650]" role="status">
          {message}
        </p>
      ) : null}
      {callbackErrorMessage && !callbackErrorDismissed ? (
        <p
          className="rounded-xl bg-[#F5E9E5] p-3 text-sm leading-6 text-[#7D3F35]"
          role="alert"
        >
          {callbackErrorMessage}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl bg-[#F5E9E5] p-3 text-sm leading-6 text-[#7D3F35]" role="alert">
          {error}
        </p>
      ) : null}

      <button
        className="min-h-12 w-full rounded-full bg-[#35483E] px-5 text-sm font-medium text-[#F7F5EF] transition hover:bg-[#2C3D33] disabled:opacity-50"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting
          ? "처리하는 중…"
          : isSigningUp
            ? "계정 만들기"
            : "로그인"}
      </button>
      {callbackError === "confirmation" && !callbackErrorDismissed && (
        <button
          className="w-full py-2 text-sm text-[#687A67] underline underline-offset-4 disabled:opacity-50"
          disabled={isSubmitting || isResendingConfirmation}
          onClick={() => void resendConfirmation()}
          type="button"
        >
          {isResendingConfirmation ? "확인 메일 보내는 중…" : "확인 이메일 다시 보내기"}
        </button>
      )}
      <button
        className="w-full py-2 text-sm text-[#687A67] underline underline-offset-4"
        onClick={() => {
          setMode(isSigningUp ? "sign_in" : "sign_up");
          setError(null);
          setMessage(null);
        }}
        type="button"
      >
        {isSigningUp ? "이미 계정이 있어요" : "처음 방문했어요"}
      </button>
      <Link
        className="block text-center text-xs text-[#85867E] hover:text-[#35483E]"
        href="/"
      >
        홈으로 돌아가기
      </Link>
    </form>
  );
}
