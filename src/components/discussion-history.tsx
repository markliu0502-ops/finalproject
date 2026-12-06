"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AgoraPublishForm } from "@/components/agora-publish-form";
import { Tombstone } from "@/components/tombstone";

type HistoryDiscussion = {
  id: string;
  createdAt: string;
  completedAt: string | null;
  currentStep: number;
  question: {
    title: string;
    scenario: string;
    text: string;
    isTestQuestion: boolean;
  } | null;
  initialChoice: string | null;
  initialReason: string | null;
  finalChoice: string | null;
  finalStatement: string | null;
  relatedPerspectives: string[];
  tombstone: { id: string; createdAt: string } | null;
};

type HistoryDetail = {
  discussion: {
    id: string;
    currentStep: number;
    createdAt: string;
    completedAt: string | null;
  };
  question: {
    title: string;
    scenario: string;
    question_text: string;
    is_test_question: boolean;
    publication_date: string;
    philosophical_concepts: string[];
    philosophical_perspectives: string[];
    reference_materials: string[];
  };
  answers: {
    initialChoice: string | null;
    initialReason: string | null;
    provisionalChoice: string | null;
    provisionalReason: string | null;
    reflectionNote: string | null;
    finalChoice: string | null;
    finalStatement: string | null;
    publicStatement: string | null;
    relatedPerspectives: string[];
  };
  selection: {
    mode: "community" | "reference";
    selectedAt: string;
    thought:
      | {
          mode: "community";
          optionText: string;
          publicStatement: string;
          publicReason: string | null;
          keywords: string[];
        }
      | { mode: "reference"; perspective: string | null }
      | null;
  } | null;
  perspectiveQuestion: string | null;
  messages: { id: string; role: "user" | "assistant"; content: string; created_at: string }[];
  tombstone: {
    id: string;
    createdAt: string;
    question: string;
    statement: string;
  } | null;
  agoraPost: {
    id: string;
    isAnonymous: boolean;
    authorName: string | null;
    shareReason: boolean;
    publicReason: string | null;
    publishedAt: string;
    isHidden: boolean;
  } | null;
};

type ApiError = { error?: string };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "long",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}

function shortId(value: string) {
  return value.slice(0, 8).toUpperCase();
}

async function responseError(response: Response, fallback: string) {
  let payload: ApiError = {};
  try {
    payload = (await response.json()) as ApiError;
  } catch {
    payload = {};
  }
  return payload.error ?? fallback;
}

export function DiscussionHistory() {
  const [discussions, setDiscussions] = useState<HistoryDiscussion[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const response = await fetch("/api/discussions/history", {
          cache: "no-store",
        });
        if (!response.ok) {
          throw new Error(
            await responseError(response, "토론 히스토리를 불러오지 못했습니다."),
          );
        }
        const payload = (await response.json()) as {
          discussions: HistoryDiscussion[];
        };
        if (active) {
          setDiscussions(payload.discussions);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "토론 히스토리를 불러오지 못했습니다.",
          );
        }
      }
    }

    void loadHistory();
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <section className="mt-8 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-6">
        <p className="text-sm leading-6 text-[#9A5E4E]" role="alert">
          {error}
        </p>
        {error.includes("로그인") || error.includes("인증") ? (
          <Link
            className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
            href="/login"
          >
            로그인하기
          </Link>
        ) : null}
      </section>
    );
  }

  if (!discussions) {
    return (
      <div className="mt-8 rounded-2xl bg-[#FBFAF6] px-6 py-12 text-center text-sm text-[#85867E]" role="status">
        나의 토론 기록을 불러오고 있어요
      </div>
    );
  }

  if (!discussions.length) {
    return (
      <div className="mt-8 rounded-2xl border border-dashed border-[#D8D5C9] bg-[#FBFAF6] px-6 py-12 text-center">
        <h2 className="text-base font-medium">아직 저장된 토론이 없어요</h2>
        <p className="mt-2 text-sm leading-6 text-[#77796F]">
          오늘 질문에 답하면 나만의 생각 기록과 비석이 이곳에 쌓입니다.
        </p>
        <Link
          className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
          href="/questions/today"
        >
          오늘 질문 시작하기
        </Link>
      </div>
    );
  }

  return (
    <ol className="mt-8 space-y-4">
      {discussions.map((discussion) => (
        <li key={discussion.id}>
          <article className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
            <Link
              className="block rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
              href={`/history/${discussion.id}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <time className="text-xs text-[#85867E]" dateTime={discussion.createdAt}>
                  {formatDate(discussion.completedAt ?? discussion.createdAt)}
                </time>
                <span
                  className={`rounded-full px-3 py-1 text-xs ${
                    discussion.completedAt
                      ? "bg-[#EAECE3] text-[#536650]"
                      : "bg-[#F1EEE4] text-[#8A7050]"
                  }`}
                >
                  {discussion.completedAt
                    ? "토론 완료"
                    : `진행 중 · ${discussion.currentStep}단계`}
                </span>
              </div>
              <h2 className="mt-4 text-base font-medium leading-7 text-[#35433A]">
                {discussion.question?.title ?? "질문 기록을 찾을 수 없습니다"}
              </h2>
              <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#77796F]">
                {discussion.question?.text}
              </p>
              <div className="mt-4 grid gap-3 border-t border-[#EEECE3] pt-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-medium text-[#687A67]">최초 입장</p>
                  <p className="mt-1 text-sm leading-6 text-[#536056]">
                    {discussion.initialChoice ?? "아직 선택하지 않았어요"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[#687A67]">최종 입장</p>
                  <p className="mt-1 text-sm leading-6 text-[#536056]">
                    {discussion.finalChoice ?? "아직 최종 입장을 정하지 않았어요"}
                  </p>
                </div>
              </div>
              {discussion.finalStatement ? (
                <p className="mt-3 line-clamp-2 text-sm leading-6 text-[#77796F]">
                  {discussion.finalStatement}
                </p>
              ) : null}
              {discussion.question?.isTestQuestion &&
              discussion.relatedPerspectives.length ? (
                <p className="mt-3 text-xs leading-5 text-[#687A67]">
                  근거와 연결한 관점: {discussion.relatedPerspectives.join(" · ")}
                </p>
              ) : null}
              {discussion.tombstone ? (
                <div className="mt-4 flex items-center gap-3 rounded-xl bg-[#F1EEE4] p-3">
                  <span
                    aria-hidden="true"
                    className="flex h-12 w-10 items-center justify-center rounded-t-full border border-[#BDAE94] bg-[#E9DDC9] text-[10px] text-[#665B49]"
                  >
                    {shortId(discussion.tombstone.id)}
                  </span>
                  <span className="text-xs leading-5 text-[#77796F]">
                    비석 #{shortId(discussion.tombstone.id)} ·{" "}
                    {formatDate(discussion.tombstone.createdAt)}
                  </span>
                </div>
              ) : null}
            </Link>
            {!discussion.completedAt ? (
              <Link
                className="mt-4 inline-flex min-h-11 items-center rounded-full border border-[#9DA895] px-5 text-sm font-medium text-[#536650] hover:bg-[#F0F2EA]"
                href={`/chat?discussionSessionId=${encodeURIComponent(discussion.id)}`}
              >
                이어서 진행하기
              </Link>
            ) : null}
          </article>
        </li>
      ))}
    </ol>
  );
}

export function DiscussionHistoryDetail({ sessionId }: { sessionId: string }) {
  const [detail, setDetail] = useState<HistoryDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDetail() {
      try {
        const response = await fetch(
          `/api/discussions/history/${encodeURIComponent(sessionId)}`,
          { cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error(
            await responseError(response, "토론 상세 내용을 불러오지 못했습니다."),
          );
        }
        const payload = (await response.json()) as HistoryDetail;
        if (active) {
          setDetail(payload);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "토론 상세 내용을 불러오지 못했습니다.",
          );
        }
      }
    }

    void loadDetail();
    return () => {
      active = false;
    };
  }, [sessionId]);

  async function deleteDiscussion() {
    if (isDeleting) {
      return;
    }

    setError(null);
    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/discussions/history/${encodeURIComponent(sessionId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        throw new Error(
          await responseError(response, "토론 기록을 삭제하지 못했습니다."),
        );
      }
      setDeleted(true);
    } catch (deleteError) {
      setError(
        deleteError instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : deleteError instanceof Error
            ? deleteError.message
            : "토론 기록을 삭제하지 못했습니다.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  if (deleted) {
    return (
      <section className="mt-8 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-6">
        <h2 className="text-base font-medium">토론 기록을 삭제했어요</h2>
        <p className="mt-2 text-sm leading-6 text-[#77796F]">
          해당 토론, 대화, 비석과 공개된 의견이 함께 삭제되었습니다.
        </p>
        <p className="mt-2 text-sm leading-6 text-[#77796F]">
          홈에서 오늘의 질문을 다시 시작할 수 있어요.
        </p>
        <Link
          className="mt-5 mr-3 inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
          href="/"
        >
          홈에서 다시 시작
        </Link>
        <Link
          className="mt-5 inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
          href="/history"
        >
          히스토리로 돌아가기
        </Link>
      </section>
    );
  }

  if (error && !detail) {
    return (
      <p className="mt-8 rounded-2xl bg-[#FBFAF6] p-5 text-sm text-[#9A5E4E]" role="alert">
        {error}
      </p>
    );
  }

  if (!detail) {
    return (
      <div className="mt-8 rounded-2xl bg-[#FBFAF6] px-6 py-12 text-center text-sm text-[#85867E]" role="status">
        토론 기록을 불러오고 있어요
      </div>
    );
  }

  const { discussion, question, answers, selection, messages, tombstone } = detail;
  const isComplete = Boolean(discussion.completedAt);

  return (
    <div className="mt-8 space-y-5">
      <section className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <time className="text-xs text-[#85867E]" dateTime={discussion.createdAt}>
            {formatDate(discussion.completedAt ?? discussion.createdAt)}
          </time>
          <span className="rounded-full bg-[#EAECE3] px-3 py-1 text-xs text-[#536650]">
            {isComplete ? "토론 완료" : `진행 중 · ${discussion.currentStep}단계`}
          </span>
        </div>
        <p className="mt-4 text-sm font-medium text-[#687A67]">{question.title}</p>
        <p className="mt-2 text-sm leading-6 text-[#77796F]">{question.scenario}</p>
        <h2 className="mt-3 text-lg font-medium leading-7 text-[#35433A]">
          {question.question_text}
        </h2>
        <p className="mt-4 rounded-xl bg-[#F1EEE4] p-3 text-xs leading-5 text-[#77796F]">
          이 기록은 기본적으로 나에게만 보여요.
        </p>
      </section>

      {!isComplete ? (
        <div className="flex flex-wrap items-center gap-3">
        <Link
          className="inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
          href={`/chat?discussionSessionId=${encodeURIComponent(discussion.id)}`}
        >
          이 토론 이어하기
        </Link>
        <a className="text-sm text-[#80584C] underline" href="#reset-discussion">
          토론 초기화 안내
        </a>
        </div>
      ) : null}

      <section className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
        <h2 className="text-sm font-medium">단계별 답변</h2>
        <dl className="mt-4 space-y-4">
          <div>
            <dt className="text-xs font-medium text-[#687A67]">1단계 · 처음 선택</dt>
            <dd className="mt-1 text-sm leading-6 text-[#35433A]">
              {answers.initialChoice ?? "아직 선택하지 않았어요"}
            </dd>
            <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
              {answers.initialReason ?? "아직 이유를 기록하지 않았어요"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#687A67]">
              4단계 · 잠정 입장
            </dt>
            <dd className="mt-1 text-sm leading-6 text-[#35433A]">
              {answers.provisionalChoice ?? "아직 잠정 입장을 정하지 않았어요"}
            </dd>
            <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
              {answers.provisionalReason ?? "아직 잠정 이유를 기록하지 않았어요"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#687A67]">
              다른 생각을 접한 뒤 고려한 점
            </dt>
            <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
              {answers.reflectionNote ?? "아직 기록되지 않았어요"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-[#687A67]">
              6단계 · 최종 입장
            </dt>
            <dd className="mt-1 text-sm leading-6 text-[#35433A]">
              {answers.finalChoice ?? "아직 최종 선택을 하지 않았어요"}
            </dd>
            <dd className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
              {answers.finalStatement ?? "아직 최종 생각을 확정하지 않았어요"}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
        <h2 className="text-sm font-medium">5단계 · 검토한 다른 관점</h2>
        {selection?.thought?.mode === "community" ? (
          <div className="mt-4 rounded-xl bg-white p-4">
            <p className="text-xs font-medium text-[#687A67]">
              실제 사용자의 공개 의견 · {selection.thought.optionText}
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#536056]">
              {selection.thought.publicStatement}
            </p>
            {selection.thought.publicReason ? (
              <p className="mt-2 text-xs leading-5 text-[#77796F]">
                별도 공개 동의된 근거: {selection.thought.publicReason}
              </p>
            ) : null}
            {selection.thought.keywords.length ? (
              <p className="mt-3 text-xs text-[#687A67]">
                {selection.thought.keywords.join(" · ")}
              </p>
            ) : null}
          </div>
        ) : selection?.thought?.mode === "reference" ? (
          <p className="mt-3 text-sm leading-6 text-[#77796F]">
            실제 사용자의 의견이 아닌 참고용 관점:{" "}
            {selection.thought.perspective ?? "검토된 철학적 관점"}
          </p>
        ) : (
          <p className="mt-3 text-sm leading-6 text-[#77796F]">
            선택된 의견이 없거나 해당 공개 의견이 삭제되었습니다.
          </p>
        )}
        {detail.perspectiveQuestion ? (
          <p className="mt-4 rounded-xl bg-[#F1F4ED] p-4 text-sm leading-6 text-[#536056]">
            비교 질문: {detail.perspectiveQuestion}
          </p>
        ) : null}
        {question.is_test_question && answers.relatedPerspectives.length ? (
          <div className="mt-4">
            <h3 className="text-xs font-medium text-[#687A67]">
              판단 근거와 연결한 철학적 관점
            </h3>
            <ul className="mt-2 space-y-2">
              {answers.relatedPerspectives.map((item) => (
                <li className="text-sm leading-6 text-[#536056]" key={item}>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
        <h2 className="text-sm font-medium">2~4단계 · AI 대화 기록</h2>
        <p className="mt-2 text-xs text-[#77796F]">개념, 근거, 반례를 탐색한 대화 원문입니다. 이전 기록은 개별 단계가 별도로 저장되지 않았을 수 있어요.</p>
        {messages.length ? (
          <ol className="mt-4 space-y-3">
            {messages.map((message, index) => (
              <li
                className={`max-w-[92%] rounded-2xl p-4 text-sm leading-6 ${
                  message.role === "user"
                    ? "ml-auto bg-[#35483E] text-white"
                    : "mr-auto border border-[#E6E2D6] bg-white text-[#536056]"
                }`}
                key={message.id}
              >
                <p className="mb-1 text-[10px] opacity-70">
                  {message.role === "user" ? "나" : "AI"} · {index + 1}
                </p>
                <p className="whitespace-pre-wrap">{message.content}</p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-3 text-sm leading-6 text-[#77796F]">
            저장된 AI 대화가 없습니다.
          </p>
        )}
      </section>

      {tombstone ? (
        <section className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
          <h2 className="mb-4 text-sm font-medium">완성한 비석</h2>
          <Tombstone
            createdAt={tombstone.createdAt}
            question={tombstone.question}
            statement={tombstone.statement}
            stoneId={tombstone.id}
          />
        </section>
      ) : null}

      {isComplete && answers.finalStatement ? (
        <AgoraPublishForm
          discussionSessionId={discussion.id}
          existingPost={detail.agoraPost}
          finalStatement={answers.finalStatement}
          questionText={question.question_text}
          questionTitle={question.title}
        />
      ) : null}

      <section id="reset-discussion" className="scroll-mt-6 rounded-2xl border border-[#E9D3CA] bg-[#FBF4F1] p-5">
        <h2 className="text-sm font-medium text-[#80584C]">{isComplete ? "토론 기록 삭제" : "토론 초기화"}</h2>
        <p className="mt-2 text-xs leading-5 text-[#8B6B61]">
          이 토론과 AI 대화, 벽돌, 에포니모이 의견, 광장 게시물과 반응을 함께 삭제합니다.
          삭제한 기록은 복구할 수 없습니다.
        </p>
        {confirmDelete ? (
          <div className="mt-4 rounded-xl bg-white p-4">
            <p className="text-sm leading-6 text-[#80584C]">
              {isComplete ? "이 토론 기록과 공개 의견을 정말 삭제할까요?" : "이 토론의 기록과 공개 의견을 삭제하고 처음부터 시작할까요?"}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                className="min-h-10 rounded-full bg-[#80584C] px-4 text-xs text-white disabled:opacity-50"
                disabled={isDeleting}
                onClick={() => void deleteDiscussion()}
                type="button"
              >
                {isDeleting ? "삭제 중…" : isComplete ? "기록 삭제" : "초기화 확인"}
              </button>
              <button
                className="min-h-10 rounded-full border border-[#D7C2B9] px-4 text-xs text-[#80584C]"
                disabled={isDeleting}
                onClick={() => setConfirmDelete(false)}
                type="button"
              >
                취소
              </button>
            </div>
          </div>
        ) : (
          <button
            className="mt-4 min-h-10 rounded-full border border-[#CDAEA2] px-4 text-xs font-medium text-[#80584C]"
            onClick={() => setConfirmDelete(true)}
            type="button"
          >
            {isComplete ? "이 토론 기록 삭제하기" : "이 토론 초기화하기"}
          </button>
        )}
        {error ? (
          <p className="mt-3 text-xs text-[#9A5E4E]" role="alert">
            {error}
          </p>
        ) : null}
      </section>
    </div>
  );
}
