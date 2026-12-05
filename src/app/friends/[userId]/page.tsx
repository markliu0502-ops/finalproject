import { Suspense } from "react";
import Link from "next/link";
import { siteConfig } from "@/config/site";
import { AuthNavigation } from "@/components/auth-navigation";
import { FriendProfile } from "@/components/friend-profile";

type PageProps = { params: Promise<{ userId: string }> };

async function FriendProfileContent({ params }: PageProps) {
  const { userId } = await params;
  return <FriendProfile userId={userId} />;
}

export default function FriendProfilePage({ params }: PageProps) {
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
        <p className="text-xs font-medium tracking-[0.2em] text-[#798675]">FRIEND PROFILE</p>
        <h1 className="mt-3 text-3xl font-medium tracking-[-0.05em] text-[#35483E] sm:text-4xl">
          친구 프로필
        </h1>
        <div className="mt-8">
          <Suspense
            fallback={
              <div className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-7 text-sm text-[#77796F]">
                친구 프로필을 불러오고 있어요…
              </div>
            }
          >
            <FriendProfileContent params={params} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
