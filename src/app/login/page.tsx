import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth-form";

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#F7F5EF] px-6 py-10 text-[#28352D]">
      <header className="mx-auto max-w-md">
        <Link className="text-sm font-semibold tracking-[0.12em]" href="/">
          필로소테라피
        </Link>
      </header>
      <section className="mx-auto mt-12 max-w-md rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] p-6 sm:p-9">
        <p className="text-xs font-medium tracking-[0.18em] text-[#798675]">
          YOUR REFLECTION SPACE
        </p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight">
          생각을 이어갈 계정 만들기
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#77796F]">
          가입하거나 로그인하면 첫 방문 안내와 토론 기록을 이어갈 수 있어요.
        </p>
        <Suspense
          fallback={
            <p className="mt-7 text-sm text-[#77796F]" role="status">
              인증 화면을 불러오는 중…
            </p>
          }
        >
          <AuthForm />
        </Suspense>
      </section>
    </main>
  );
}
