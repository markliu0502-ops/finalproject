import Link from "next/link";
import { siteConfig } from "@/config/site";
import { AuthNavigation } from "@/components/auth-navigation";
import { FriendsDashboard } from "@/components/friends-dashboard";

export default function FriendsPage() {
  return (
    <main className="min-h-screen bg-[#F7F5EF] text-[#28352D]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 sm:px-10">
        <Link aria-label={`${siteConfig.name} 홈`} className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#35483E] text-sm font-medium text-[#F7F5EF]">
            필
          </span>
          <span className="text-[15px] font-semibold tracking-[0.12em]">{siteConfig.name}</span>
        </Link>
        <AuthNavigation />
      </header>
      <section className="mx-auto max-w-5xl px-6 pb-16 pt-5 sm:px-10">
        <Link className="text-sm text-[#687A67] hover:text-[#35483E]" href="/">
          ← 메인으로
        </Link>
        <p className="mt-8 text-xs font-medium tracking-[0.2em] text-[#798675]">PEOPLE IN AGORA</p>
        <h1 className="mt-3 text-3xl font-medium tracking-[-0.05em] text-[#35483E] sm:text-4xl">
          친구와 생각 나누기
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-[#77796F]">
          친구의 프로필에서는 공개된 아고라 기록만 볼 수 있어요. 친구 관계여도 비공개 토론은 공유되지 않습니다.
        </p>
        <div className="mt-8">
          <FriendsDashboard />
        </div>
      </section>
    </main>
  );
}
