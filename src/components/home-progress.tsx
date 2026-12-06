"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type TowerBrick = {
  id: string;
  discussionSessionId: string;
  createdAt: string;
  questionTitle: string;
  questionText: string;
  finalStatement: string;
};

type UserProgress = {
  pendingCount?: number;
  latestPending?: { id: string; current_step: number } | null;
  brickCount: number;
  completedDiscussionCount: number;
  bricks: TowerBrick[];
};

export function HomeProgress() {
  const [progress, setProgress] = useState<UserProgress | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedBrickId, setSelectedBrickId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const response = await fetch("/api/profile/summary", {
          cache: "no-store",
        });
        if (!response.ok) {
          if (response.status !== 401) {
            let payload: { error?: string } = {};
            try {
              payload = (await response.json()) as { error?: string };
            } catch {
              payload = {};
            }
            throw new Error(
              payload.error ?? "사유의 탑 기록을 불러오지 못했습니다.",
            );
          }
          return;
        }

        const payload = (await response.json()) as UserProgress;
        if (active) {
          setProgress(payload);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof TypeError
              ? "네트워크 연결을 확인해 주세요."
              : error instanceof Error
                ? error.message
                : "사유의 탑 기록을 불러오지 못했습니다.",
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
  }, []);

  const bricks = progress?.bricks ?? [];
  const courses = Array.from(
    { length: Math.ceil(bricks.length / 4) },
    (_, courseIndex) => bricks.slice(courseIndex * 4, courseIndex * 4 + 4),
  );
  const selectedBrickIndex = bricks.findIndex(
    (brick) => brick.id === selectedBrickId,
  );
  const selectedBrick =
    selectedBrickIndex >= 0 ? bricks[selectedBrickIndex] : null;

  return (
    <section aria-label="사유의 탑" className="mx-auto w-full max-w-[430px]">
      <header className="mb-4 flex items-end justify-between px-2">
        <div>
          <p className="text-[10px] font-medium tracking-[0.18em] text-[#798675]">
            MY THOUGHT TOWER
          </p>
          <h2 className="mt-1 text-lg font-medium text-[#35483E]">사유의 탑</h2>
        </div>
        <p className="text-right text-xs text-[#77796F]">
          {progress ? (
            <>
              토론{" "}
              <span className="font-semibold text-[#35483E]">
                {progress.completedDiscussionCount}
              </span>
              개 · 벽돌{" "}
              <span className="font-semibold text-[#35483E]">
                {progress.brickCount}
              </span>
              개
            </>
          ) : isLoading ? (
            "기록을 불러오는 중…"
          ) : (
            "로그인 후 나의 탑을 확인할 수 있어요"
          )}
        </p>
      </header>

      <div className="rounded-[2rem] border border-[#E6E2D6] bg-[#FBFAF6] px-4 pb-4 pt-3 shadow-[0_16px_40px_-32px_rgba(39,57,46,0.6)]">
        <svg
          aria-hidden="true"
          className="mx-auto h-16 w-64 max-w-full"
          fill="none"
          viewBox="0 0 320 88"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="m43 68 117-57 117 57H43Z"
            fill="#788B78"
            stroke="#43594C"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          <path d="M25 71h270" stroke="#43594C" strokeWidth="6" />
          <path d="M55 78h210v10H55z" fill="#D9CCB8" stroke="#B9AA93" />
          <circle cx="160" cy="8" r="5" fill="#B28B55" />
        </svg>

        <div className="mx-auto flex min-h-16 max-w-[320px] flex-col-reverse items-center gap-1 border-x-2 border-[#BDAE94] bg-[#F3EADB] px-3 py-3">
          {courses.length ? (
            courses.map((course, courseIndex) => (
              <div
                className="flex justify-center gap-1"
                key={course[0].id}
                role="group"
                aria-label={`사유의 탑 ${courseIndex + 1}번째 벽돌 단`}
              >
                {course.map((brick, brickIndex) => {
                  const index = courseIndex * 4 + brickIndex;
                  const isSelected = selectedBrickId === brick.id;
                  return (
                    <button
                      aria-label={`벽돌 ${index + 1}: ${brick.questionTitle} — 최종 생각 보기`}
                      aria-pressed={isSelected}
                      className={`flex h-8 w-14 items-center justify-center rounded-sm border border-[#BDAE94] text-[10px] font-medium text-[#665B49] shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] transition hover:-translate-y-0.5 focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35483E] ${
                        isSelected
                          ? "bg-[#CDBB9E]"
                          : index % 2
                            ? "bg-[#E9DDC9]"
                            : "bg-[#F2E8D8]"
                      }`}
                      key={brick.id}
                      onClick={() => setSelectedBrickId(brick.id)}
                      title={brick.questionTitle}
                      type="button"
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
            ))
          ) : (
            <p className="py-2 text-center text-xs text-[#85867E]">
              {isLoading
                ? "탑을 쌓는 중…"
                : progress
                  ? "첫 토론을 마치면 첫 벽돌이 쌓여요."
                  : "로그인하면 나의 사유를 쌓을 수 있어요."}
            </p>
          )}
        </div>
        <div className="mx-auto h-5 max-w-[350px] border-x border-[#AFA087] bg-[#D9CCB8]" />
        <p className="mt-3 text-center text-[11px] leading-5 text-[#85867E]">
          {bricks.length
            ? "벽돌을 선택하면 그날의 질문과 확정한 생각을 볼 수 있어요."
            : "토론을 완료하면 비석과 함께 벽돌 하나가 추가됩니다."}
        </p>
        {progress === null && !isLoading && !loadError ? (
          <Link
            className="mt-2 block text-center text-xs text-[#687A67] underline"
            href="/login"
          >
            로그인하기
          </Link>
        ) : null}
        {loadError ? (
          <p className="mt-2 text-center text-xs text-[#9A5E4E]" role="alert">
            {loadError}
          </p>
        ) : null}
      </div>

<details className="mt-4 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-4">
  <summary className="cursor-pointer text-sm font-medium text-[#35483E]">
    사유의 탑 성장 예시 보기
  </summary>

  <p className="mt-2 text-xs leading-5 text-[#77796F]">
    시연용 예시입니다. 실제 토론 기록에는 포함되지 않아요.
  </p>

  <div className="mt-4 grid grid-cols-3 items-end gap-2">

    {[1, 4, 12].map((count) => (
      <div key={count} className="min-w-0 text-center">

        <svg
          aria-hidden="true"
          className="mx-auto w-full max-w-24"
          viewBox="0 0 320 88"
        >
          <path
            d="m43 68 117-57 117 57H43Z"
            fill="#788B78"
            stroke="#43594C"
            strokeLinejoin="round"
            strokeWidth="3"
          />

          <path
            d="M25 71h270"
            stroke="#43594C"
            strokeWidth="6"
          />

          <path
            d="M55 78h210v10H55z"
            fill="#D9CCB8"
            stroke="#B9AA93"
          />

          <circle
            cx="160"
            cy="8"
            r="5"
            fill="#B28B55"
          />
        </svg>

        <div
          aria-hidden="true"
          className="mx-auto flex max-w-24 flex-col-reverse gap-1 border-x border-[#BDAE94] bg-[#F3EADB] p-1"
        >
          {Array.from(
            { length: Math.ceil(count / 4) },
            (_, rowIndex) => (
              <div
                key={rowIndex}
                className="flex justify-center gap-0.5"
              >
                {Array.from(
                  {
                    length: Math.min(
                      4,
                      count - rowIndex * 4
                    )
                  },
                  (_, brickIndex) => (
                    <span
                      key={brickIndex}
                      className="h-4 w-4 rounded-sm border border-[#BDAE94] bg-[#E9DDC9]"
                    />
                  )
                )}
              </div>
            )
          )}
        </div>

        <div className="mx-auto h-2 max-w-24 bg-[#D9CCB8]" />

        <p className="mt-2 text-xs font-medium text-[#35483E]">
          토론 {count}회
        </p>

        <p className="text-[10px] text-[#77796F]">
          벽돌 {count}개
        </p>

      </div>
    ))}

  </div>

  <p className="mt-3 text-xs leading-5 text-[#77796F]">
    토론을 마칠 때마다 비석과 벽돌이 하나씩 생기고,
    벽돌 네 개가 한 층을 이룹니다.
  </p>

</details>

      {progress?.latestPending && (
        <div className="mt-4 rounded-xl border border-[#E6E2D6] bg-[#FBFAF6] p-4 text-sm">
          진행 중인 토론 {progress.pendingCount ?? 0}개
          <Link className="mt-2 block underline" href={`/chat?discussionSessionId=${encodeURIComponent(progress.latestPending.id)}`}>
            {progress.latestPending.current_step >= 4 ? "잠정 입장 저장 완료 · 다음 날 이어하기 (또는 참고 관점으로 마무리)" : "진행 중인 토론 이어하기"}
          </Link>
          <Link className="mt-3 block text-xs text-[#80584C] underline" href={`/history/${encodeURIComponent(progress.latestPending.id)}#reset-discussion`}>
            이 토론 초기화
          </Link>
        </div>
      )}
      {selectedBrick ? (
        <section
          aria-live="polite"
          className="mt-4 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5"
        >
          <p className="text-[10px] font-medium tracking-wide text-[#687A67]">
            벽돌 {selectedBrickIndex + 1} ·{" "}
            {new Intl.DateTimeFormat("ko-KR", {
              dateStyle: "long",
              timeZone: "Asia/Seoul",
            }).format(new Date(selectedBrick.createdAt))}
          </p>
          <h3 className="mt-2 text-sm font-medium leading-6 text-[#35433A]">
            {selectedBrick.questionTitle}
          </h3>
          <p className="mt-1 text-xs leading-5 text-[#77796F]">
            {selectedBrick.questionText}
          </p>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#536056]">
            {selectedBrick.finalStatement}
          </p>
          <Link
            className="mt-4 inline-flex text-xs font-medium text-[#687A67] underline underline-offset-4"
            href={`/history/${selectedBrick.discussionSessionId}`}
          >
            토론 기록 자세히 보기
          </Link>
        </section>
      ) : null}
    </section>
  );
}
