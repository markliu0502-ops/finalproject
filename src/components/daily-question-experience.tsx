"use client";

import Link from "next/link";
import { CrisisSupportCard } from "@/components/crisis-support-card";
import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type QuestionOption = {
  id: string;
  option_text: string;
  display_order: number;
};

type QuestionPayload = {
  question: {
    id: string;
    title: string;
    scenario: string;
    question_text: string;
    is_test_question: boolean;
    publication_date: string;
  };
  options: QuestionOption[];
  session: { id: string; current_step: number; created_at: string; completed_at: string | null } | null;
  result: { initial_option_id: string | null; initial_reason: string | null } | null;
};

type ApiError = {
  error?: string;
};

async function readError(response: Response) {
  let payload: ApiError = {};
  try {
    payload = (await response.json()) as ApiError;
  } catch {
    payload = {};
  }
  return payload.error || "요청을 처리하지 못했습니다. 다시 시도해 주세요.";
}

export function DailyQuestionExperience() {
  const router = useRouter();
  const [data, setData] = useState<QuestionPayload | null>(null);
  const [selectedOptionId, setSelectedOptionId] = useState("");
  const [reason, setReason] = useState("");
  const [crisis, setCrisis] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadQuestion() {
      try {
        const response = await fetch("/api/discussions/today");
        if (!response.ok) {
          throw new Error(await readError(response));
        }

        const payload = (await response.json()) as QuestionPayload;
        if (!active) {
          return;
        }

        setData(payload);
        setSelectedOptionId(payload.result?.initial_option_id ?? "");
        setReason(payload.result?.initial_reason ?? "");
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인하고 다시 시도해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "오늘 질문을 불러오지 못했습니다.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadQuestion();
    return () => {
      active = false;
    };
  }, []);

  async function startDiscussion() {
    if (hasCrisisSignal(reason)) { setCrisis(true); return; }
    if (!selectedOptionId) {
      setError("마음에 가까운 선택지를 먼저 골라 주세요.");
      return;
    }
    if (!reason.trim()) {
      setError("이 선택을 한 이유를 한 문장으로 적어 주세요.");
      return;
    }
    if (reason.trim().length > 2000) {
      setError("이유는 2,000자 이내로 적어 주세요.");
      return;
    }

    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/discussions/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          optionId: selectedOptionId,
          reason: reason.trim(),
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      const payload = (await response.json()) as {
        discussionSessionId: string;
      };
      router.push(
        `/chat?discussionSessionId=${encodeURIComponent(payload.discussionSessionId)}`,
      );
    } catch (saveError) {
      if (saveError instanceof Error && saveError.message === crisisSupportText) { setCrisis(true); return; }
      setError(
        saveError instanceof TypeError
          ? "네트워크 연결을 확인하고 같은 답변을 다시 저장해 주세요."
          : saveError instanceof Error
            ? saveError.message
            : "답변을 저장하지 못했습니다.",
      );
      setIsSaving(false);
    }
  }

  if (crisis) return <CrisisSupportCard />;
  return (
    <main className="min-h-screen bg-[#F7F5EF] text-[#28352D]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 sm:px-10">
        <Link className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#35483E] text-sm text-[#F7F5EF]">
            필
          </span>
          <span className="text-sm font-semibold tracking-[0.12em]">
            필로소테라피
          </span>
        </Link>
        <Link className="text-sm text-[#74776E] hover:text-[#35483E]" href="/">
          홈으로
        </Link>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-20 pt-10 sm:px-10 sm:pt-16">
        <p className="text-xs font-medium tracking-[0.2em] text-[#798675]">
          1/6 · 입장 정하기
        </p>
        <h1 className="mt-4 text-4xl font-medium tracking-[-0.05em] sm:text-5xl">
          오늘의 상황
        </h1>
        <p className="mt-5 max-w-xl text-sm leading-7 text-[#77796F] sm:text-base">
          정답을 고르는 자리가 아니에요. 실제로 이런 순간이 온다면 어떤 말을
          먼저 건넬지 생각해 보세요.
        </p>

        {isLoading ? (
          <div
            aria-label="오늘 질문 불러오는 중"
            className="mt-10 rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] px-6 py-16 text-center text-sm text-[#85867E]"
            role="status"
          >
            오늘의 상황을 준비하고 있어요
          </div>
        ) : error && !data ? (
          <div
            className="mt-10 rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] px-6 py-12 text-center"
            role="alert"
          >
            <p className="text-base font-medium">{error}</p>
            <p className="mt-3 text-sm leading-6 text-[#85867E]">
              실제 질문을 보려면 로그인과 오늘 질문의 데이터베이스 등록이
              필요합니다.
            </p>
          </div>
        ) : data?.session?.completed_at ? (
          <section className="mt-8 rounded-2xl border border-[#DCE3D7] bg-[#F1F4ED] p-6">
            <h2 className="text-lg font-medium">오늘의 토론을 완료했어요!</h2>
            <p className="mt-2 text-sm">6단계를 모두 마쳤어요. 비석과 최종 생각을 확인해 보세요.</p>
            <Link className="mt-4 inline-block underline" href={`/history/${encodeURIComponent(data.session.id)}`}>완료 기록 확인</Link>
          </section>
        ) : data ? (
          <>
            <article className="mt-9 rounded-[1.75rem] bg-[#35483E] p-7 text-[#F7F5EF] shadow-[0_24px_60px_-36px_rgba(39,57,46,0.65)] sm:p-10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium tracking-wide text-[#CFD6CC]">
                  {data.question.is_test_question ? "오늘의 테스트 질문" : "오늘의 질문"}
                </span>
                <span className="text-xs text-[#CFD6CC]">일상 속 한 장면</span>
              </div>
              <p className="mt-5 text-sm font-medium text-[#DCE3D7]">
                {data.question.title}
              </p>
              <h2 className="mt-7 text-2xl font-medium leading-relaxed tracking-[-0.035em] sm:text-3xl">
                {data.question.scenario}
              </h2>
            </article>

            <fieldset className="mt-8">
              <legend className="text-base font-medium">
                {data.question.question_text}
              </legend>
              <div className="mt-4 space-y-3">
                {data.options.map((option, index) => {
                  const selected = selectedOptionId === option.id;
                  return (
                    <button
                      aria-pressed={selected}
                      className={`flex min-h-16 w-full items-center gap-4 rounded-2xl border px-5 py-4 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35483E] ${
                        selected
                          ? "border-[#657A67] bg-[#EAEDE5]"
                          : "border-[#E4E1D7] bg-[#FBFAF6] hover:border-[#AFB8A9]"
                      }`}
                      key={option.id}
                      onClick={() => {
                        setSelectedOptionId(option.id);
                        setError(null);
                      }}
                      type="button"
                    >
                      <span
                        className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs ${
                          selected
                            ? "bg-[#35483E] text-white"
                            : "bg-[#F0EEE6] text-[#788B78]"
                        }`}
                      >
                        {String.fromCharCode(65 + index)}
                      </span>
                      <span className="text-sm leading-6 text-[#4C554C]">
                        {option.option_text}
                      </span>
                      <span className="sr-only">
                        {selected ? "선택됨" : "선택하기"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <label
              className="mt-8 block text-base font-medium"
              htmlFor="initial-reason"
            >
              왜 그 말을 고르고 싶었나요?
            </label>
            <p className="mt-2 text-sm leading-6 text-[#85867E]">
              떠오르는 이유를 먼저 적어두면, AI가 그 생각을 더 잘 살펴볼 수
              있어요.
            </p>
            <textarea
              className="mt-4 min-h-28 w-full resize-y rounded-2xl border border-[#E4E1D7] bg-[#FBFAF6] px-5 py-4 text-sm leading-7 outline-none transition placeholder:text-[#A2A197] focus:border-[#899984] focus:ring-2 focus:ring-[#899984]/20"
              maxLength={2000}
              onChange={(event) => {
                setReason(event.target.value);
                setError(null);
              }}
              placeholder="예: 친구 기분이 상하지 않게 해주고 싶어서."
              value={reason}
            />
            <div className="mt-2 text-right text-xs text-[#A2A197]">
              {reason.length}/2,000
            </div>
          </>
        ) : null}

        {error && data && (
          <p className="mt-4 text-sm text-[#9A5E4E]" role="alert">
            {error}
          </p>
        )}

        {data && (
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#35483E] px-6 py-3 text-sm font-medium text-[#F7F5EF] transition hover:bg-[#2C3D33] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E] disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isSaving || isLoading}
              onClick={() => void startDiscussion()}
              type="button"
            >
              {isSaving
                ? "답변 저장 중…"
                : data.session
                  ? "저장한 생각 이어가기"
                  : "이유를 AI와 나누기"}
              <span aria-hidden="true">→</span>
            </button>
            {data.session && (
              <span className="text-xs text-[#85867E]">
                저장된 토론 · {data.session.current_step}단계부터 이어갈 수 있어요
              </span>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
