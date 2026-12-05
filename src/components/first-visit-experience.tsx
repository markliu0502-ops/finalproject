"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthNavigation } from "@/components/auth-navigation";

type OnboardingPost = {
  id: string;
  optionText: string;
  keywords: string[];
  publicStatement: string;
  publicReason: string | null;
};

type OnboardingData = {
  completed: boolean;
  skipToToday?: boolean;
  question?: {
    id: string;
    title: string;
    scenario: string;
    question_text: string;
    publication_date: string;
  } | null;
  options?: { id: string; option_text: string; display_order: number }[];
  post?: OnboardingPost | null;
  existingOptionId?: string | null;
};

type ErrorPayload = { error?: string; code?: string };
type Stage = "preferences" | "question" | "opinion" | "skip";

async function getError(response: Response) {
  let payload: ErrorPayload = {};
  try {
    payload = (await response.json()) as ErrorPayload;
  } catch {
    payload = {};
  }
  return payload;
}

export function FirstVisitExperience() {
  const router = useRouter();
  const [data, setData] = useState<OnboardingData | null>(null);
  const [stage, setStage] = useState<Stage>("preferences");
  const [selectedOptionId, setSelectedOptionId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requiresLogin, setRequiresLogin] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/onboarding", { cache: "no-store" });
        if (!response.ok) {
          const payload = await getError(response);
          if (payload.code === "UNAUTHENTICATED") {
            setRequiresLogin(true);
          }
          throw new Error(payload.error ?? "첫 방문 안내를 불러오지 못했습니다.");
        }

        const payload = (await response.json()) as OnboardingData;
        if (!active) {
          return;
        }
        if (payload.completed) {
          router.replace("/");
          return;
        }
        setData(payload);
        setSelectedOptionId(payload.existingOptionId ?? "");
        setStage(
          payload.skipToToday
            ? "preferences"
            : payload.existingOptionId
              ? "opinion"
              : "preferences",
        );
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인하고 다시 시도해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "첫 방문 안내를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [router]);

  async function saveFirstVisitAnswer() {
    if (!data?.question || !selectedOptionId || isSaving) {
      setError("전날 질문의 선택지를 먼저 골라 주세요.");
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "answer", optionId: selectedOptionId }),
      });
      if (!response.ok) {
        const payload = await getError(response);
        throw new Error(payload.error ?? "체험 답변을 저장하지 못했습니다.");
      }
      const payload = (await response.json()) as {
        post: OnboardingPost;
        selectedOptionId: string;
      };
      setData((current) =>
        current
          ? {
              ...current,
              post: payload.post,
              existingOptionId: payload.selectedOptionId,
            }
          : current,
      );
      setStage("opinion");
    } catch (saveError) {
      setError(
        saveError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : saveError instanceof Error
            ? saveError.message
            : "체험 답변을 저장하지 못했습니다.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function continueToToday() {
    if (isSaving) {
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete" }),
      });
      if (!response.ok) {
        const payload = await getError(response);
        throw new Error(payload.error ?? "첫 방문 안내를 완료하지 못했습니다.");
      }
      router.push("/questions/today");
      router.refresh();
    } catch (completeError) {
      setError(
        completeError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : completeError instanceof Error
            ? completeError.message
            : "첫 방문 안내를 완료하지 못했습니다.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  function continueFromPreferences() {
    if (data?.skipToToday) {
      setStage("skip");
    } else if (data?.existingOptionId) {
      setStage("opinion");
    } else {
      setStage("question");
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F5EF] px-6 py-10 text-[#28352D]">
      <header className="mx-auto flex max-w-3xl items-center justify-between">
        <Link className="text-sm font-semibold tracking-[0.12em]" href="/">
          필로소테라피
        </Link>
        <AuthNavigation />
      </header>

      <section className="mx-auto mt-10 max-w-3xl rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] p-6 sm:mt-16 sm:p-10">
        <p className="text-xs font-medium tracking-[0.18em] text-[#798675]">
          YOUR FIRST VISIT
        </p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl">
          다른 사람의 생각을 만나러 가요
        </h1>
        <p className="mt-3 text-sm leading-7 text-[#77796F]">
          전날 질문에 가볍게 답하고, 공개에 동의한 실제 의견 한 장을 읽은 뒤 오늘의
          질문을 시작합니다. 체험 답변은 마감된 통계에 포함되지 않아요.
        </p>

        {isLoading ? (
          <div className="mt-8 py-12 text-center text-sm text-[#85867E]" role="status">
            첫 방문 과정을 준비하고 있어요
          </div>
        ) : requiresLogin ? (
          <div className="mt-8 rounded-2xl bg-[#F1EEE4] p-5 text-sm leading-6">
            <p>첫 방문 안내를 시작하려면 로그인해 주세요.</p>
            <Link
              className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
              href="/login"
            >
              회원가입 또는 로그인
            </Link>
          </div>
        ) : error && !data ? (
          <p className="mt-8 rounded-2xl bg-[#F5E9E5] p-5 text-sm text-[#7D3F35]" role="alert">
            {error}
          </p>
        ) : data ? (
          <div className="mt-8">
            {stage === "preferences" ? (
              <section className="rounded-2xl bg-[#F1EEE4] p-5 sm:p-7">
                <p className="text-xs font-medium text-[#687A67]">01 · 선택 사항</p>
                <h2 className="mt-2 text-xl font-medium">나에게 맞는 대화를 준비할까요?</h2>
                <p className="mt-2 text-sm leading-6 text-[#77796F]">
                  관심 분야와 선호하는 대화 방식을 선택하면 AI가 예시와 표현을 조정해요.
                  건너뛰어도 언제든 설정에서 바꿀 수 있습니다.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link
                    className="inline-flex min-h-11 items-center rounded-full border border-[#D7D5CA] px-5 text-sm text-[#35483E] hover:bg-white"
                    href="/settings/preferences"
                    target="_blank"
                    rel="noreferrer"
                  >
                    선택 정보 입력하기
                  </Link>
                  <button
                    className="min-h-11 rounded-full bg-[#35483E] px-5 text-sm text-white hover:bg-[#2C3D33]"
                    onClick={continueFromPreferences}
                    type="button"
                  >
                    {data.skipToToday ? "오늘 질문으로" : "계속"}
                  </button>
                </div>
              </section>
            ) : null}

            {stage === "question" && data.question ? (
              <section className="rounded-2xl bg-[#35483E] p-6 text-[#F7F5EF] sm:p-8">
                <p className="text-xs font-medium text-[#CFD6CC]">02 · 어제의 질문</p>
                <p className="mt-4 text-sm font-medium text-[#DCE3D7]">{data.question.title}</p>
                <p className="mt-2 text-lg leading-8">{data.question.scenario}</p>
                <fieldset className="mt-5 space-y-3">
                  <legend className="mb-3 text-sm font-medium">{data.question.question_text}</legend>
                  {(data.options ?? []).map((option) => (
                    <button
                      aria-pressed={selectedOptionId === option.id}
                      className={`block min-h-12 w-full rounded-xl border px-4 py-3 text-left text-sm ${
                        selectedOptionId === option.id
                          ? "border-[#D9C69E] bg-[#53685A]"
                          : "border-white/20 hover:bg-white/5"
                      }`}
                      key={option.id}
                      onClick={() => setSelectedOptionId(option.id)}
                      type="button"
                    >
                      {option.option_text}
                    </button>
                  ))}
                </fieldset>
                <button
                  className="mt-5 min-h-11 rounded-full bg-[#E4CFA4] px-5 text-sm font-medium text-[#35483E] disabled:opacity-50"
                  disabled={!selectedOptionId || isSaving}
                  onClick={() => void saveFirstVisitAnswer()}
                  type="button"
                >
                  {isSaving ? "답변 저장 중…" : "선택하고 실제 의견 보기"}
                </button>
              </section>
            ) : null}

            {stage === "opinion" && data.post ? (
              <section className="rounded-2xl border border-[#DCE3D7] bg-[#F1F4ED] p-6 sm:p-8">
                <p className="text-xs font-medium tracking-wide text-[#687A67]">
                  03 · 공개에 동의한 실제 사용자 의견
                </p>
                {data.question ? (
                  <p className="mt-4 text-sm text-[#77796F]">
                    내가 고른 답:{" "}
                    {(data.options ?? []).find((option) => option.id === selectedOptionId)?.option_text}
                  </p>
                ) : null}
                <article className="mt-4 rounded-2xl bg-white p-5">
                  <span className="inline-flex rounded-full bg-[#EAECE3] px-3 py-1 text-xs font-medium text-[#536650]">
                    {data.post.optionText}
                  </span>
                  <p className="mt-4 text-base font-medium leading-7 text-[#35433A]">
                    {data.post.publicStatement}
                  </p>
                  {data.post.keywords.length ? (
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {data.post.keywords.map((keyword) => (
                        <li
                          className="rounded-full bg-[#F1EFE6] px-2.5 py-1 text-[11px] text-[#687A67]"
                          key={keyword}
                        >
                          {keyword}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {data.post.publicReason ? (
                    <p className="mt-3 border-t border-[#EAE8DF] pt-3 text-sm leading-7 text-[#77796F]">
                      {data.post.publicReason}
                    </p>
                  ) : null}
                </article>
                <p className="mt-4 text-xs leading-5 text-[#77796F]">
                  이 의견은 실제 사용자가 공개에 동의한 내용입니다. 비공개 대화 기록은 표시하지 않습니다.
                </p>
                <button
                  className="mt-5 min-h-11 rounded-full bg-[#35483E] px-5 text-sm text-white hover:bg-[#2C3D33] disabled:opacity-50"
                  disabled={isSaving}
                  onClick={() => void continueToToday()}
                  type="button"
                >
                  {isSaving ? "저장 중…" : "오늘의 질문 시작하기"}
                </button>
              </section>
            ) : null}

            {stage === "skip" ? (
              <section className="rounded-2xl bg-[#F1EEE4] p-6 sm:p-8">
                <p className="text-xs font-medium text-[#687A67]">02 · 오늘의 질문으로</p>
                <h2 className="mt-2 text-xl font-medium">아직 만날 공개 의견이 없어요</h2>
                <p className="mt-3 text-sm leading-6 text-[#77796F]">
                  전날 공개된 실제 사용자 의견이 없어 가상의 의견은 보여드리지 않을게요.
                  오늘의 질문으로 바로 이동할 수 있습니다.
                </p>
                <button
                  className="mt-5 min-h-11 rounded-full bg-[#35483E] px-5 text-sm text-white hover:bg-[#2C3D33] disabled:opacity-50"
                  disabled={isSaving}
                  onClick={() => void continueToToday()}
                  type="button"
                >
                  {isSaving ? "이동 중…" : "오늘의 질문 시작하기"}
                </button>
              </section>
            ) : null}
          </div>
        ) : null}

        {error && data ? (
          <p className="mt-4 rounded-xl bg-[#F5E9E5] p-4 text-sm text-[#7D3F35]" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </main>
  );
}
