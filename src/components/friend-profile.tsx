"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SocialAvatar } from "@/components/social-avatar";

type AvatarStyle = "sage" | "olive" | "clay" | "sky";
type PublicDiscussion = {
  id: string;
  questionTitle: string;
  questionText: string;
  optionText: string;
  finalStatement: string;
  publicReason: string | null;
  publishedAt: string;
  thoughtBrickId: string;
  reactionCount: number;
  isDemo: boolean;
};
type FriendProfileData = {
  profile: {
    userId: string;
    displayName: string | null;
    avatarStyle: AvatarStyle;
    publicBrickCount: number;
    characterStage: number;
    characterStageLabel: string;
  };
  publicDiscussions: PublicDiscussion[];
};

async function readError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (
    body &&
    typeof body === "object" &&
    "error" in body &&
    typeof body.error === "string"
  ) {
    return body.error;
  }
  return "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}

export function FriendProfile({ userId }: { userId: string }) {
  const router = useRouter();
  const [data, setData] = useState<FriendProfileData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    const response = await fetch(`/api/friends/${userId}`, { cache: "no-store" });
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    return (await response.json()) as FriendProfileData;
  }, [userId]);

  const loadProfile = useCallback(async () => {
    setError(null);
    try {
      setData(await fetchProfile());
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "친구 프로필을 불러오지 못했습니다.",
      );
    }
  }, [fetchProfile]);

  useEffect(() => {
    let active = true;
    void fetchProfile()
      .then((profile) => {
        if (active) {
          setData(profile);
        }
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "친구 프로필을 불러오지 못했습니다.",
          );
        }
      });

    return () => {
      active = false;
    };
  }, [fetchProfile]);

  async function mutate(url: string, method: "DELETE" | "POST", message: string) {
    setError(null);
    setNotice(null);
    setWorking(true);
    try {
      const response = await fetch(url, { method });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      setNotice(message);
      if (method === "DELETE" && url.includes("/api/friends/")) {
        router.push("/friends");
        return;
      }
      if (url.includes("/api/blocks/")) {
        router.push("/friends");
        return;
      }
      await loadProfile();
    } catch (actionError) {
      setError(
        actionError instanceof Error ? actionError.message : "요청을 처리하지 못했습니다.",
      );
    } finally {
      setWorking(false);
    }
  }

  const buttonClass =
    "rounded-full border border-[#DAD8CC] px-4 py-2 text-xs text-[#566353] transition hover:bg-[#F0EFE8] disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div className="space-y-6">
      <Link
        className="inline-flex items-center gap-2 text-sm text-[#687A67] transition hover:text-[#35483E]"
        href="/friends"
      >
        <span aria-hidden="true">←</span> 친구 목록으로
      </Link>

      {error ? (
        <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-7">
          <p className="text-sm leading-6 text-[#914B3D]" role="alert">{error}</p>
          <Link className="mt-4 inline-flex text-sm text-[#687A67] underline" href="/friends">
            친구 화면으로 돌아가기
          </Link>
        </section>
      ) : data ? (
        <>
          <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <SocialAvatar avatarStyle={data.profile.avatarStyle} size="lg" />
                <div>
                  <p className="text-xs tracking-[0.14em] text-[#85867E]">FRIEND PROFILE</p>
                  <h2 className="mt-2 text-xl font-medium text-[#35483E]">
                    {data.profile.displayName || "닉네임 미설정"}
                  </h2>
                  <p className="mt-1 text-sm text-[#77796F]">
                    {data.profile.characterStageLabel}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-[#E8EEE4] px-4 py-2 text-xs text-[#50644F]">
                  공개된 벽돌 {data.profile.publicBrickCount}개
                </span>
                <button
                  className={buttonClass}
                  disabled={working}
                  onClick={() =>
                    void mutate(`/api/friends/${userId}`, "DELETE", "친구 관계를 삭제했어요.")
                  }
                  type="button"
                >
                  친구 삭제
                </button>
                <button
                  className="rounded-full border border-[#E2C8BE] px-4 py-2 text-xs text-[#914B3D] hover:bg-[#F5E7E1] disabled:opacity-50"
                  disabled={working}
                  onClick={() =>
                    void mutate(`/api/blocks/${userId}`, "POST", "사용자를 차단했어요.")
                  }
                  type="button"
                >
                  차단
                </button>
              </div>
            </div>
            <p className="mt-6 border-t border-[#E9E6DC] pt-4 text-xs leading-5 text-[#85867E]">
              이 프로필에는 공개에 동의한 토론만 표시돼요. 비공개 대화와 개인 기록은 친구에게도 보이지 않아요.
            </p>
          </section>

          {notice ? (
            <p className="rounded-2xl bg-[#E8EEE4] px-4 py-3 text-sm text-[#50644F]" role="status">
              {notice}
            </p>
          ) : null}

          <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-6 sm:p-8">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs tracking-[0.14em] text-[#85867E]">PUBLIC AGORA RECORDS</p>
                <h2 className="mt-2 text-xl font-medium text-[#35483E]">공개된 토론 기록</h2>
              </div>
              <p className="text-xs text-[#85867E]">
                비석 {data.publicDiscussions.length}개
              </p>
            </div>

            {data.publicDiscussions.length ? (
              <ul className="mt-5 grid gap-4">
                {data.publicDiscussions.map((discussion) => (
                  <li
                    className="rounded-2xl border border-[#E9E6DC] bg-white/70 p-5"
                    key={discussion.id}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs tracking-wide text-[#798675]">
                        {discussion.questionTitle}
                      </p>
                      {discussion.isDemo ? (
                        <span className="rounded-full bg-[#F0EFE8] px-2.5 py-1 text-[10px] text-[#77796F]">
                          시연 데이터
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-2 text-sm leading-6 text-[#687A67]">
                      {discussion.questionText}
                    </p>
                    <p className="mt-3 text-xs text-[#929187]">
                      선택: {discussion.optionText}
                    </p>
                    <blockquote className="mt-4 border-l-2 border-[#A9B59F] pl-4 text-[15px] leading-7 text-[#35483E]">
                      {discussion.finalStatement}
                    </blockquote>
                    {discussion.publicReason ? (
                      <p className="mt-3 text-sm leading-6 text-[#77796F]">
                        공개한 판단 근거: {discussion.publicReason}
                      </p>
                    ) : null}
                    <p className="mt-4 text-xs text-[#929187]">
                      {new Date(discussion.publishedAt).toLocaleDateString("ko-KR")}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-5 rounded-2xl bg-[#F4F2EB] px-5 py-6 text-sm leading-6 text-[#85867E]">
                아직 공개한 토론 기록이 없어요.
              </p>
            )}
          </section>
        </>
      ) : (
        <section className="rounded-3xl border border-[#E8E5DB] bg-[#FBFAF6] p-7">
          <p className="text-sm text-[#77796F]">친구 프로필을 불러오고 있어요…</p>
        </section>
      )}
    </div>
  );
}
