import Link from "next/link";
import { Suspense } from "react";
import { DiscussionHistoryDetail } from "@/components/discussion-history";
import { siteConfig } from "@/config/site";

export default function HistoryDetailPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  return (
    <main className="min-h-screen bg-[#F7F5EF] text-[#28352D]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 sm:px-10">
        <Link className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#35483E] text-sm text-[#F7F5EF]">
            필
          </span>
          <span className="text-sm font-semibold tracking-[0.12em]">
            {siteConfig.name}
          </span>
        </Link>
        <Link
          className="text-sm text-[#74776E] hover:text-[#35483E]"
          href="/history"
        >
          히스토리
        </Link>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-20 pt-10 sm:px-10 sm:pt-16">
        <p className="text-xs font-medium tracking-[0.2em] text-[#798675]">
          PRIVATE · DISCUSSION DETAIL
        </p>
        <h1 className="mt-4 text-4xl font-medium tracking-[-0.05em] sm:text-5xl">
          토론 기록
        </h1>
        <Suspense
          fallback={
            <p className="mt-8 text-sm text-[#77796F]">
              토론 기록을 불러오는 중입니다...
            </p>
          }
        >
          {params.then(({ sessionId }) => (
            <DiscussionHistoryDetail sessionId={sessionId} />
          ))}
        </Suspense>
      </section>
    </main>
  );
}
