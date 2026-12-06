import { Suspense } from "react";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { DemoDayControl } from "@/components/demo-day-control";
import { EponymoiFeed } from "@/components/eponymoi-feed";

type PageProps = {
  searchParams: Promise<{ questionId?: string | string[] }>;
};

async function EponymoiFeedContent({ searchParams }: PageProps) {
  const { questionId } = await searchParams;
  return (
    <EponymoiFeed
      questionId={typeof questionId === "string" ? questionId : null}
    />
  );
}

export default function EponymoiPage({ searchParams }: PageProps) {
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
          EPONYMoi · YESTERDAY&apos;S VOICES
        </p>
        <h1 className="mt-4 text-4xl font-medium tracking-[-0.05em] sm:text-5xl">
          어제 사람들의 생각
        </h1>
        <p className="mt-5 max-w-xl text-sm leading-7 text-[#77796F] sm:text-base">
          같은 질문을 마주한 사람들이 어떤 이유로 답을 골랐는지 살펴보고,
          나와 다른 관점을 만나보세요.
        </p>

        <aside className="mt-9 flex gap-4 rounded-2xl border border-[#E4DDCA] bg-[#F1EEE4] p-5 sm:p-6">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#E4DDCA] text-[#697663]"
          >
            ↗
          </span>
          <div>
            <h2 className="text-sm font-medium">어제 토론을 마치지 않았나요?</h2>
            <p className="mt-2 text-sm leading-6 text-[#77796F]">
              이어서 진행할 수 있어요. 저장된 토론이 있다면 마지막으로 마친
              단계부터 다시 시작합니다.
            </p>
          </div>
        </aside>

        <Suspense
          fallback={
            <div className="mt-8 rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-8 text-sm text-[#77796F]">
              어제의 생각을 불러오고 있어요…
            </div>
          }
        >
          <EponymoiFeedContent searchParams={searchParams} />
        </Suspense>
      </section>
      {process.env.DEMO_MODE === "true" && <DemoDayControl />}
    </main>
  );
}
