"use client";

import { useCallback, useEffect, useState } from "react";

type ClockState = {
  actualDate: string;
  serviceDate: string;
  offsetDays: number;
};

type ErrorPayload = { error?: string };

type AggregationQuestion = {
  id: string;
  title: string;
  publication_date: string;
  aggregatedAt: string | null;
  community: {
    respondentCount: number | null;
    distributionPublic: boolean;
    options: {
      optionId: string;
      optionText: string;
      responseCount: number;
      responsePercentage: number;
    }[];
  };
  demo: {
    respondentCount: number | null;
    options: {
      optionId: string;
      optionText: string;
      responseCount: number;
      responsePercentage: number;
    }[];
  };
};

type AggregationState = {
  serviceDate: string;
  questions: AggregationQuestion[];
};

export function DevClockControl() {
  const [clock, setClock] = useState<ClockState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [aggregation, setAggregation] = useState<AggregationState | null>(null);
  const [aggregationError, setAggregationError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [workingQuestionId, setWorkingQuestionId] = useState<string | null>(null);
  const [demoUserId, setDemoUserId] = useState("");
  const [isDemo, setIsDemo] = useState(true);
  const [demoStatus, setDemoStatus] = useState<string | null>(null);

  const loadClock = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/api/dev/clock", { cache: "no-store" });
      if (!response.ok) {
        let payload: ErrorPayload = {};
        try {
          payload = (await response.json()) as ErrorPayload;
        } catch {
          payload = {};
        }
        throw new Error(payload.error ?? "날짜 설정을 불러오지 못했습니다.");
      }
      setClock((await response.json()) as ClockState);
    } catch (loadError) {
      setError(
        loadError instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : loadError instanceof Error
            ? loadError.message
            : "날짜 설정을 불러오지 못했습니다.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadAggregation = useCallback(async () => {
    setAggregationError(null);
    try {
      const response = await fetch("/api/dev/aggregation", { cache: "no-store" });
      const payload = (await response.json()) as AggregationState & ErrorPayload;
      if (!response.ok) {
        setIsAdmin(false);
        throw new Error(payload.error ?? "집계 현황을 불러오지 못했습니다.");
      }
      setIsAdmin(true);
      setAggregation(payload);
    } catch (loadError) {
      setAggregationError(
        loadError instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : loadError instanceof Error
            ? loadError.message
            : "집계 현황을 불러오지 못했습니다.",
      );
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadClock);
    void Promise.resolve().then(loadAggregation);
  }, [loadAggregation, loadClock]);

  async function setOffset(offsetDays: number) {
    setError(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/dev/clock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offsetDays }),
      });
      if (!response.ok) {
        let payload: ErrorPayload = {};
        try {
          payload = (await response.json()) as ErrorPayload;
        } catch {
          payload = {};
        }
        throw new Error(payload.error ?? "날짜 설정을 저장하지 못했습니다.");
      }
      setClock((await response.json()) as ClockState);
      void loadAggregation();
    } catch (saveError) {
      setError(
        saveError instanceof TypeError
          ? "네트워크 연결을 확인한 뒤 다시 시도해 주세요."
          : saveError instanceof Error
            ? saveError.message
            : "날짜 설정을 저장하지 못했습니다.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function aggregateQuestion(questionId: string) {
    setWorkingQuestionId(questionId);
    setAggregationError(null);
    try {
      const response = await fetch("/api/dev/aggregation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "aggregate", questionId }),
      });
      const payload = (await response.json()) as ErrorPayload & { cached?: boolean };
      if (!response.ok) {
        throw new Error(payload.error ?? "질문 응답을 집계하지 못했습니다.");
      }
      await loadAggregation();
      setDemoStatus(
        payload.cached ? "이미 저장된 집계 결과를 다시 사용했습니다." : "집계를 완료했습니다.",
      );
    } catch (aggregateError) {
      setAggregationError(
        aggregateError instanceof TypeError
          ? "네트워크 연결을 확인한 뒤 다시 시도해 주세요."
          : aggregateError instanceof Error
            ? aggregateError.message
            : "질문 응답을 집계하지 못했습니다.",
      );
    } finally {
      setWorkingQuestionId(null);
    }
  }

  async function updateDemoStatus() {
    setAggregationError(null);
    setDemoStatus(null);
    try {
      const response = await fetch("/api/dev/aggregation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark-demo",
          userId: demoUserId.trim(),
          isDemo,
        }),
      });
      const payload = (await response.json()) as ErrorPayload & {
        userId?: string;
        isDemo?: boolean;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "시연 계정 상태를 저장하지 못했습니다.");
      }
      setDemoStatus(
        `${payload.userId} 계정을 ${payload.isDemo ? "시연 계정" : "일반 계정"}으로 표시했습니다.`,
      );
      setDemoUserId("");
      await loadAggregation();
    } catch (updateError) {
      setAggregationError(
        updateError instanceof TypeError
          ? "네트워크 연결을 확인한 뒤 다시 시도해 주세요."
          : updateError instanceof Error
            ? updateError.message
            : "시연 계정 상태를 저장하지 못했습니다.",
      );
    }
  }

  return (
    <main className="min-h-screen bg-[#F7F5EF] px-6 py-12 text-[#28352D]">
      <section className="mx-auto max-w-xl rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] p-7 shadow-sm sm:p-10">
        <p className="text-xs font-medium tracking-[0.18em] text-[#798675]">
          DEVELOPMENT ONLY
        </p>
        <h1 className="mt-3 text-3xl font-medium tracking-tight">개발 날짜 이동</h1>
        <p className="mt-3 text-sm leading-6 text-[#77796F]">
          서비스 날짜를 바꾸면 오늘 질문, 전날 에포니모이, 토론 접근과 질문별 통계가
          같은 날짜 기준으로 동작합니다. 이 설정은 현재 로그인한 개발 계정에만 적용됩니다.
        </p>

        {isLoading ? (
          <p className="mt-8 text-sm text-[#77796F]" role="status">
            날짜 설정을 불러오는 중…
          </p>
        ) : clock ? (
          <dl className="mt-8 grid grid-cols-2 gap-4 rounded-2xl bg-[#F1EFE6] p-5 text-sm">
            <div>
              <dt className="text-xs text-[#77796F]">실제 날짜</dt>
              <dd className="mt-1 font-medium">{clock.actualDate}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#77796F]">서비스 날짜</dt>
              <dd className="mt-1 font-medium">{clock.serviceDate}</dd>
            </div>
            <div className="col-span-2 text-xs text-[#77796F]">
              실제 날짜 기준 {clock.offsetDays > 0 ? "+" : ""}
              {clock.offsetDays}일
            </div>
          </dl>
        ) : null}

        <div className="mt-6 grid grid-cols-3 gap-3">
          <button
            className="min-h-12 rounded-xl border border-[#DAD8CC] bg-white px-3 text-sm transition hover:border-[#9DA895] disabled:opacity-50"
            disabled={isLoading || isSaving || !clock || clock.offsetDays <= -30}
            onClick={() => void setOffset((clock?.offsetDays ?? 0) - 1)}
            type="button"
          >
            하루 전
          </button>
          <button
            className="min-h-12 rounded-xl bg-[#35483E] px-3 text-sm text-white transition hover:bg-[#2C3D33] disabled:opacity-50"
            disabled={isLoading || isSaving || !clock}
            onClick={() => void setOffset(0)}
            type="button"
          >
            실제 날짜로
          </button>
          <button
            className="min-h-12 rounded-xl border border-[#DAD8CC] bg-white px-3 text-sm transition hover:border-[#9DA895] disabled:opacity-50"
            disabled={isLoading || isSaving || !clock || clock.offsetDays >= 30}
            onClick={() => void setOffset((clock?.offsetDays ?? 0) + 1)}
            type="button"
          >
            하루 후
          </button>
        </div>
        {isSaving ? (
          <p className="mt-4 text-sm text-[#77796F]" role="status">
            날짜를 변경하고 있어요…
          </p>
        ) : null}
        {error ? (
          <div className="mt-5 rounded-xl bg-[#F5E9E5] p-4 text-sm text-[#7D3F35]" role="alert">
            <p>{error}</p>
            <button
              className="mt-2 font-medium underline"
              onClick={() => void loadClock()}
              type="button"
            >
              다시 불러오기
            </button>
          </div>
        ) : null}

        <section className="mt-10 border-t border-[#E6E2D6] pt-8">
          <p className="text-xs font-medium tracking-[0.16em] text-[#798675]">
            ADMIN ONLY · DEVELOPMENT
          </p>
          <h2 className="mt-2 text-xl font-medium">질문별 익명 통계 집계</h2>
          <p className="mt-2 text-sm leading-6 text-[#77796F]">
            집계 관리자로 설정된 이메일 계정에서만 실행할 수 있어요. 한 번 저장한
            스냅샷은 다시 실행해도 재사용됩니다.
          </p>

          {aggregationError ? (
            <p className="mt-4 rounded-xl bg-[#F5E9E5] p-4 text-sm text-[#7D3F35]" role="alert">
              {aggregationError}
            </p>
          ) : null}

          {isAdmin ? (
            <>
              <div className="mt-6 rounded-2xl bg-[#F1EFE6] p-5">
                <h3 className="text-sm font-medium">시연 계정 분류</h3>
                <p className="mt-2 text-xs leading-5 text-[#77796F]">
                  질문을 집계하기 전에 사용자 ID를 표시하세요. 이미 집계된 질문에
                  참여한 계정의 분류는 바꿀 수 없습니다.
                </p>
                <label className="mt-4 block text-xs font-medium" htmlFor="demo-user-id">
                  사용자 ID
                </label>
                <input
                  className="mt-2 min-h-11 w-full rounded-xl border border-[#DAD8CC] bg-white px-3 text-sm outline-none focus:border-[#899984]"
                  id="demo-user-id"
                  onChange={(event) => setDemoUserId(event.target.value)}
                  placeholder="Supabase Auth 사용자 UUID"
                  value={demoUserId}
                />
                <label className="mt-3 flex items-center gap-2 text-sm">
                  <input
                    checked={isDemo}
                    onChange={(event) => setIsDemo(event.target.checked)}
                    type="checkbox"
                  />
                  시연 계정으로 분류하기
                </label>
                <button
                  className="mt-4 min-h-10 rounded-full border border-[#9DA895] px-4 text-xs font-medium text-[#536650] disabled:opacity-50"
                  disabled={!demoUserId.trim()}
                  onClick={() => void updateDemoStatus()}
                  type="button"
                >
                  계정 분류 저장
                </button>
              </div>

              <div className="mt-6 space-y-4">
                {aggregation?.questions.length ? (
                  aggregation.questions.map((question) => (
                    <article
                      className="rounded-2xl border border-[#E6E2D6] bg-white p-5"
                      key={question.id}
                    >
                      <p className="text-xs text-[#798675]">{question.publication_date}</p>
                      <h3 className="mt-2 text-sm font-medium">{question.title}</h3>
                      <p className="mt-2 text-xs text-[#77796F]">
                        일반 응답자: {question.community.respondentCount ?? "미집계"}명
                        {" · "}
                        시연 응답자: {question.demo.respondentCount ?? "미집계"}명
                      </p>
                      {question.aggregatedAt ? (
                        <>
                          <p className="mt-1 text-[11px] text-[#85867E]">
                            집계 시각: {new Date(question.aggregatedAt).toLocaleString("ko-KR")}
                          </p>
                          <div className="mt-4 grid gap-3 text-xs">
                            {(
                              [
                                ["일반 사용자", question.community],
                                ["시연 계정", question.demo],
                              ] as const
                            ).map(([scopeLabel, scope]) => (
                              <div
                                className="rounded-xl bg-[#F1EFE6] p-3"
                                key={scopeLabel}
                              >
                                <p className="font-medium">
                                  {scopeLabel} · {scope.respondentCount ?? 0}명
                                </p>
                                <ul className="mt-2 space-y-1 text-[#77796F]">
                                  {scope.options.map((option) => (
                                    <li
                                      className="flex justify-between gap-3"
                                      key={option.optionId}
                                    >
                                      <span>{option.optionText}</span>
                                      <span className="shrink-0">
                                        {option.responseCount}명 · {option.responsePercentage.toFixed(1)}%
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ))}
                          </div>
                        </>
                      ) : null}
                      <button
                        className="mt-4 min-h-10 rounded-full bg-[#35483E] px-4 text-xs font-medium text-white disabled:opacity-50"
                        disabled={
                          Boolean(question.aggregatedAt) ||
                          workingQuestionId !== null
                        }
                        onClick={() => void aggregateQuestion(question.id)}
                        type="button"
                      >
                        {workingQuestionId === question.id
                          ? "집계 중…"
                          : question.aggregatedAt
                            ? "집계 완료 · 재사용"
                            : "이 질문 집계하기"}
                      </button>
                    </article>
                  ))
                ) : (
                  <p className="rounded-xl bg-[#F1EFE6] p-4 text-sm text-[#77796F]">
                    현재 서비스 날짜 기준 집계할 질문이 없습니다.
                  </p>
                )}
              </div>
            </>
          ) : null}
        </section>

        {demoStatus ? (
          <p className="mt-4 text-sm text-[#536650]" role="status">
            {demoStatus}
          </p>
        ) : null}
      </section>
    </main>
  );
}
