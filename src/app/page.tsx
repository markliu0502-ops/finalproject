import Link from "next/link";
import { siteConfig } from "@/config/site";
import { AiCompanion } from "@/components/ai-companion";
import { AuthNavigation } from "@/components/auth-navigation";
import { HomeProgress } from "@/components/home-progress";
import { YesterdayEponymoiShortcut } from "@/components/yesterday-eponymoi-shortcut";

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#F7F5EF] text-[#28352D]">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 sm:px-10 lg:px-16">
        <Link aria-label={`${siteConfig.name} 홈`} className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#35483E] text-sm font-medium text-[#F7F5EF]">
            필
          </span>
          <span className="text-[15px] font-semibold tracking-[0.12em]">
            {siteConfig.name}
          </span>
        </Link>
        <nav className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2">
          <span className="hidden text-sm text-[#85867E] sm:block">
            나의 생각을 타인의 시선으로 다시 보다
          </span>
          <Link
            className="text-sm text-[#687A67] transition hover:text-[#35483E] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
            href="/settings/preferences"
          >
            대화 설정
          </Link>
          <Link
            className="text-sm text-[#687A67] transition hover:text-[#35483E] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
            href="/history"
          >
            나의 히스토리
          </Link>
          <Link
            className="text-sm text-[#687A67] transition hover:text-[#35483E] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
            href="/friends"
          >
            친구
          </Link>
          <AuthNavigation />
          {process.env.NODE_ENV === "development" ? (
            <Link
              className="text-sm text-[#687A67] transition hover:text-[#35483E] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
              href="/dev/clock"
            >
              개발 날짜
            </Link>
          ) : null}
        </nav>
      </header>

      <section
        aria-labelledby="tower-heading"
        className="mx-auto grid min-h-[570px] max-w-7xl items-center gap-3 px-6 pb-10 pt-5 sm:px-10 lg:grid-cols-[1.05fr_0.95fr] lg:px-16 lg:pb-16"
      >
        <div className="order-2 max-w-xl lg:order-1">
          <p className="text-xs font-medium tracking-[0.2em] text-[#798675]">
            YOUR SPACE FOR REFLECTION
          </p>
          <h1
            className="mt-4 text-4xl font-medium leading-tight tracking-[-0.06em] sm:text-5xl"
            id="tower-heading"
          >
            나의 사유의 탑
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#77796F] sm:text-base">
            한 번의 토론이 벽돌 하나가 되어,
            <br className="hidden sm:block" /> 나만의 생각의 풍경을 만듭니다.
          </p>

          <nav aria-label="오늘의 사유" className="mt-8 grid gap-3 sm:grid-cols-2">
            <YesterdayEponymoiShortcut />

            <Link
              className="group flex min-h-24 items-center justify-between rounded-2xl border border-[#DAD8CC] bg-[#FBFAF6] px-5 py-4 transition hover:-translate-y-0.5 hover:border-[#9DA895] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
              href="/questions/today"
            >
              <span>
                <span className="block text-[11px] tracking-wide text-[#85867E]">
                  오늘의 질문
                </span>
                <span className="mt-2 block text-sm font-medium text-[#35483E]">
                  오늘 질문 시작하기
                </span>
              </span>
              <span
                aria-hidden="true"
                className="ml-3 text-xl text-[#788B78] transition-transform group-hover:translate-x-1"
              >
                →
              </span>
            </Link>
          </nav>
          <p className="mt-4 text-xs leading-5 text-[#929187]">
            어제 마치지 못한 토론과 오늘 저장한 질문은 마지막 단계부터 이어갈 수 있어요.
          </p>
        </div>

        <div className="relative order-1 mx-auto flex w-full max-w-[570px] flex-col items-center justify-center gap-2 lg:order-2">
          <div
            aria-hidden="true"
            className="absolute left-1/2 top-1/2 aspect-square w-[82%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#EFEEE5]"
          />
          <div className="relative z-10 w-full">
            <HomeProgress />
          </div>
          <div className="relative z-20 flex items-end gap-2 self-end pr-4 sm:pr-8">
            <div className="mb-2 rounded-2xl rounded-br-sm border border-[#E6E2D6] bg-[#FBFAF6] px-3 py-2 text-[11px] text-[#656A60] shadow-sm">
              오늘은 어떤 생각을 쌓아볼까요?
            </div>
            <AiCompanion className="companion-idle size-[76px] shrink-0 sm:size-[92px]" />
          </div>
        </div>
      </section>

      <footer className="border-t border-[#E8E5DB]">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5 text-xs text-[#8B8B82] sm:px-10 lg:px-16">
          <span>{siteConfig.name}</span>
          <span>생각은 나눌수록 넓어집니다.</span>
        </div>
      </footer>
    </main>
  );
}
