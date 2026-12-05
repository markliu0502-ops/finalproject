import Link from "next/link";
import { HistoryTabs } from "@/components/history-tabs";
import { siteConfig } from "@/config/site";

export default function HistoryPage() {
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
        <Link className="text-sm text-[#74776E] hover:text-[#35483E]" href="/">
          홈으로
        </Link>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-20 pt-10 sm:px-10 sm:pt-16">
        <p className="text-xs font-medium tracking-[0.2em] text-[#798675]">
          PRIVATE RECORDS · PUBLIC AGORA
        </p>
        <h1 className="mt-4 text-4xl font-medium tracking-[-0.05em] sm:text-5xl">
          나의 기록과 아고라
        </h1>
        <p className="mt-5 max-w-xl text-sm leading-7 text-[#77796F] sm:text-base">
          나의 기록은 나에게만 공개되고, 아고라에는 공개에 동의한 최종 생각만 모여요.
        </p>
        <HistoryTabs />
      </section>
    </main>
  );
}
