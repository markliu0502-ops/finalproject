"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type AgoraPost = {
  id: string;
  questionId: string;
  questionTitle: string;
  questionText: string;
  topics: string[];
  optionId: string;
  optionText: string;
  optionOrder: number;
  authorName: string | null;
  isAnonymous: boolean;
  isDemo: boolean;
  isMine: boolean;
  finalStatement: string;
  publicReason: string | null;
  publishedAt: string;
  tombstoneId: string;
  reactionCount: number;
  hasReacted: boolean;
  isHidden: boolean;
  openReportCount: number;
  openReports: {
    reason: ReportReason;
    details: string | null;
    created_at: string;
  }[];
};

type FeedPayload = {
  posts: AgoraPost[];
  questions: { id: string; title: string }[];
  topics: string[];
  isModerator: boolean;
  isAuthenticated: boolean;
};

type ApiError = { error?: string };
type SortMode = "latest" | "popular" | "diverse";
type ReportReason =
  | "personal_information"
  | "harassment"
  | "hate_speech"
  | "spam"
  | "other";

const reportReasons: { value: ReportReason; label: string }[] = [
  { value: "personal_information", label: "개인정보 노출" },
  { value: "harassment", label: "괴롭힘 또는 모욕" },
  { value: "hate_speech", label: "혐오 표현" },
  { value: "spam", label: "광고 또는 스팸" },
  { value: "other", label: "기타" },
];
const reportReasonLabels = Object.fromEntries(
  reportReasons.map(({ value, label }) => [value, label]),
) as Record<ReportReason, string>;

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "medium",
    timeZone: "Asia/Seoul",
  }).format(new Date(value));
}

async function getError(response: Response, fallback: string) {
  let payload: ApiError = {};
  try {
    payload = (await response.json()) as ApiError;
  } catch {
    payload = {};
  }
  return payload.error ?? fallback;
}

function diverseOrder(posts: AgoraPost[]) {
  const grouped = new Map<string, AgoraPost[]>();
  for (const post of posts) {
    const key = `${post.questionId}:${post.optionId}`;
    const group = grouped.get(key) ?? [];
    group.push(post);
    grouped.set(key, group);
  }

  const queues = [...grouped.values()]
    .map((group) =>
      group.sort(
        (a, b) =>
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
      ),
    )
    .sort((a, b) => {
      const questionOrder = a[0].questionTitle.localeCompare(b[0].questionTitle, "ko");
      return questionOrder || a[0].optionOrder - b[0].optionOrder;
    });

  const ordered: AgoraPost[] = [];
  while (queues.some((queue) => queue.length)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) {
        ordered.push(next);
      }
    }
  }
  return ordered;
}

export function AgoraFeed() {
  const [feed, setFeed] = useState<FeedPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [selectedQuestion, setSelectedQuestion] = useState("");
  const [selectedTopic, setSelectedTopic] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("latest");
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] =
    useState<ReportReason>("personal_information");
  const [reportDetails, setReportDetails] = useState("");
  const [reportedPostIds, setReportedPostIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;

    async function loadFeed() {
      setLoadError(null);
      try {
        const response = await fetch("/api/agora", { cache: "no-store" });
        if (!response.ok) {
          throw new Error(await getError(response, "아고라를 불러오지 못했어요."));
        }
        const payload = (await response.json()) as FeedPayload;
        if (active) {
          setFeed(payload);
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof TypeError
              ? "네트워크 연결을 확인해 주세요."
              : error instanceof Error
                ? error.message
                : "아고라를 불러오지 못했어요.",
          );
        }
      }
    }

    void loadFeed();
    return () => {
      active = false;
    };
  }, [reloadVersion]);

  const visiblePosts = useMemo(() => {
    if (!feed) {
      return [];
    }
    const filtered = feed.posts.filter(
      (post) =>
        (!selectedQuestion || post.questionId === selectedQuestion) &&
        (!selectedTopic || post.topics.includes(selectedTopic)),
    );
    if (sortMode === "popular") {
      return filtered.sort(
        (a, b) =>
          b.reactionCount - a.reactionCount ||
          new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
      );
    }
    if (sortMode === "diverse") {
      return diverseOrder(filtered);
    }
    return filtered.sort(
      (a, b) =>
        new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime(),
    );
  }, [feed, selectedQuestion, selectedTopic, sortMode]);

  function updatePost(postId: string, update: Partial<AgoraPost>) {
    setFeed((current) =>
      current
        ? {
            ...current,
            posts: current.posts.map((post) =>
              post.id === postId ? { ...post, ...update } : post,
            ),
          }
        : current,
    );
  }

  async function toggleReaction(post: AgoraPost) {
    if (!feed?.isAuthenticated) {
      setActionError("공감하려면 먼저 로그인해 주세요.");
      return;
    }
    if (post.isMine || pendingActionId) {
      return;
    }

    setActionError(null);
    setPendingActionId(post.id);
    try {
      const response = await fetch(
        `/api/agora/posts/${encodeURIComponent(post.id)}/reaction`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(await getError(response, "공감 상태를 저장하지 못했어요."));
      }
      const payload = (await response.json()) as {
        liked: boolean;
        reactionCount: number;
      };
      updatePost(post.id, {
        hasReacted: payload.liked,
        reactionCount: payload.reactionCount,
      });
    } catch (error) {
      setActionError(
        error instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : error instanceof Error
            ? error.message
            : "공감 상태를 저장하지 못했어요.",
      );
    } finally {
      setPendingActionId(null);
    }
  }

  async function submitReport(postId: string) {
    if (!feed?.isAuthenticated) {
      setActionError("신고하려면 먼저 로그인해 주세요.");
      return;
    }
    if (pendingActionId) {
      return;
    }

    setActionError(null);
    setPendingActionId(postId);
    try {
      const response = await fetch(
        `/api/agora/posts/${encodeURIComponent(postId)}/reports`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: reportReason, details: reportDetails }),
        },
      );
      if (!response.ok) {
        throw new Error(await getError(response, "신고를 접수하지 못했어요."));
      }
      setReportedPostIds((current) => new Set(current).add(postId));
      setReportingPostId(null);
      setReportDetails("");
    } catch (error) {
      setActionError(
        error instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : error instanceof Error
            ? error.message
            : "신고를 접수하지 못했어요.",
      );
    } finally {
      setPendingActionId(null);
    }
  }

  async function moderatePost(post: AgoraPost) {
    if (!feed?.isModerator || pendingActionId) {
      return;
    }

    setActionError(null);
    setPendingActionId(post.id);
    try {
      const response = await fetch(
        `/api/agora/posts/${encodeURIComponent(post.id)}/moderation`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isHidden: !post.isHidden }),
        },
      );
      if (!response.ok) {
        throw new Error(await getError(response, "게시물 상태를 변경하지 못했어요."));
      }
      updatePost(post.id, {
        isHidden: !post.isHidden,
        openReportCount: post.isHidden ? post.openReportCount : 0,
      });
    } catch (error) {
      setActionError(
        error instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : error instanceof Error
            ? error.message
            : "게시물 상태를 변경하지 못했어요.",
      );
    } finally {
      setPendingActionId(null);
    }
  }

  if (loadError) {
    return (
      <section className="mt-8 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-6">
        <p className="text-sm leading-6 text-[#9A5E4E]" role="alert">
          {loadError}
        </p>
        <button
          className="mt-4 min-h-11 rounded-full bg-[#35483E] px-5 text-sm text-white"
          onClick={() => setReloadVersion((version) => version + 1)}
          type="button"
        >
          다시 불러오기
        </button>
      </section>
    );
  }

  if (!feed) {
    return (
      <div
        className="mt-8 rounded-2xl bg-[#FBFAF6] px-6 py-12 text-center text-sm text-[#85867E]"
        role="status"
      >
        아고라의 공개 기록을 불러오고 있어요
      </div>
    );
  }

  return (
    <section className="mt-8">
      <div className="rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium tracking-[0.16em] text-[#687A67]">
              AGORA · PUBLIC RECORDS
            </p>
            <h2 className="mt-2 text-lg font-medium">완성된 생각이 모이는 광장</h2>
          </div>
          <span className="rounded-full bg-[#EAECE3] px-3 py-1 text-xs text-[#536650]">
            공개 게시물 {feed.posts.filter((post) => !post.isHidden).length}개
          </span>
        </div>
        <p className="mt-3 text-sm leading-6 text-[#77796F]">
          최종 생각을 공개하기로 한 기록만 보여요. 다른 사람의 선택과 판단 근거를 함께
          살펴보세요.
        </p>
        {!feed.isAuthenticated ? (
          <p className="mt-3 text-xs leading-5 text-[#77796F]">
            둘러보기는 로그인 없이 가능하고, 공감·신고는{" "}
            <Link className="font-medium text-[#35483E] underline" href="/login">
              로그인 후
            </Link>{" "}
            이용할 수 있어요.
          </p>
        ) : null}

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium text-[#687168]">
            철학적 질문
            <select
              className="mt-2 min-h-11 w-full rounded-xl border border-[#E1E3D8] bg-white px-3 text-sm text-[#35433A]"
              onChange={(event) => setSelectedQuestion(event.target.value)}
              value={selectedQuestion}
            >
              <option value="">모든 질문</option>
              {feed.questions.map((question) => (
                <option key={question.id} value={question.id}>
                  {question.title}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[#687168]">
            주제
            <select
              className="mt-2 min-h-11 w-full rounded-xl border border-[#E1E3D8] bg-white px-3 text-sm text-[#35433A]"
              onChange={(event) => setSelectedTopic(event.target.value)}
              value={selectedTopic}
            >
              <option value="">모든 주제</option>
              {feed.topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-medium text-[#687168]">
            정렬
            <select
              className="mt-2 min-h-11 w-full rounded-xl border border-[#E1E3D8] bg-white px-3 text-sm text-[#35433A]"
              onChange={(event) => setSortMode(event.target.value as SortMode)}
              value={sortMode}
            >
              <option value="latest">최신순</option>
              <option value="popular">공감순</option>
              <option value="diverse">다양한 관점</option>
            </select>
          </label>
        </div>
        {sortMode === "diverse" ? (
          <p className="mt-3 text-xs leading-5 text-[#85867E]">
            같은 선택지의 의견이 한쪽에 몰리지 않도록 질문별 선택지를 번갈아 배치해요.
          </p>
        ) : null}
      </div>

      {actionError ? (
        <p className="mt-4 rounded-xl bg-[#FBF4F1] p-3 text-sm text-[#9A5E4E]" role="alert">
          {actionError}
        </p>
      ) : null}

      {visiblePosts.length ? (
        <div className="mt-5 space-y-4">
          {visiblePosts.map((post) => (
            <article
              className={`rounded-2xl border bg-[#FBFAF6] p-5 sm:p-6 ${
                post.isHidden ? "border-[#D9B6AA]" : "border-[#E6E2D6]"
              }`}
              key={post.id}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#687A67]">
                    {post.questionTitle}
                  </p>
                  <p className="mt-1 text-sm leading-6 text-[#77796F]">
                    {post.questionText}
                  </p>
                </div>
                <time
                  className="shrink-0 text-xs text-[#85867E]"
                  dateTime={post.publishedAt}
                >
                  {formatDate(post.publishedAt)}
                </time>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#EAECE3] px-3 py-1 text-xs text-[#536650]">
                  선택 · {post.optionText}
                </span>
                {post.isDemo ? (
                  <span className="rounded-full bg-[#F4EBDD] px-3 py-1 text-xs text-[#856948]">
                    시연 데이터
                  </span>
                ) : null}
                {post.isHidden ? (
                  <span className="rounded-full bg-[#F6E8E3] px-3 py-1 text-xs text-[#9A5E4E]">
                    관리자 숨김
                  </span>
                ) : null}
              </div>

              <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-[#35433A]">
                {post.finalStatement}
              </p>
              {post.publicReason ? (
                <div className="mt-4 rounded-xl bg-[#F1F4ED] p-4">
                  <p className="text-[11px] font-medium text-[#687A67]">
                    별도 공개 동의된 판단 근거
                  </p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#536056]">
                    {post.publicReason}
                  </p>
                </div>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#EEECE5] pt-4">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-[#687168]">
                    {post.isAnonymous ? "익명" : post.authorName}
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs text-[#687168]">
                    <span
                      aria-hidden="true"
                      className="inline-block h-5 w-5 rounded-t-full border border-[#A9A08B] bg-[#E5DFD0]"
                    />
                    관련 비석 · {post.tombstoneId.slice(0, 8).toUpperCase()}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    className={`min-h-10 rounded-full border px-4 text-xs disabled:opacity-50 ${
                      post.hasReacted
                        ? "border-[#71846F] bg-[#EAECE3] text-[#35483E]"
                        : "border-[#D9D7CC] text-[#687168]"
                    }`}
                    disabled={post.isMine || post.isHidden || pendingActionId === post.id}
                    onClick={() => void toggleReaction(post)}
                    type="button"
                  >
                    {post.hasReacted ? "공감 취소" : "공감"} · {post.reactionCount}
                  </button>
                  {feed.isAuthenticated &&
                  !post.isMine &&
                  !post.isHidden &&
                  !reportedPostIds.has(post.id) ? (
                    <button
                      className="min-h-10 rounded-full border border-[#D9D7CC] px-4 text-xs text-[#77796F]"
                      onClick={() => {
                        setActionError(null);
                        setReportingPostId(
                          reportingPostId === post.id ? null : post.id,
                        );
                      }}
                      type="button"
                    >
                      신고
                    </button>
                  ) : null}
                  {reportedPostIds.has(post.id) ? (
                    <span className="text-xs text-[#687A67]" role="status">
                      신고 접수됨
                    </span>
                  ) : null}
                  {feed.isModerator ? (
                    <>
                      <span className="text-xs text-[#85867E]">
                        미처리 신고 {post.openReportCount}건
                      </span>
                      <button
                        className="min-h-10 rounded-full border border-[#D9B6AA] px-4 text-xs text-[#80584C] disabled:opacity-50"
                        disabled={pendingActionId === post.id}
                        onClick={() => void moderatePost(post)}
                        type="button"
                      >
                        {post.isHidden ? "다시 공개" : "숨기기"}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>

              {feed.isModerator && post.openReports.length ? (
                <details className="mt-4 rounded-xl bg-[#F6F1E9] p-4">
                  <summary className="cursor-pointer text-xs font-medium text-[#80584C]">
                    신고 내용 보기 ({post.openReports.length})
                  </summary>
                  <ul className="mt-3 space-y-3">
                    {post.openReports.map((report, index) => (
                      <li
                        className="border-t border-[#E6DCCF] pt-3 text-xs leading-5 text-[#687168]"
                        key={`${report.created_at}-${index}`}
                      >
                        <p className="font-medium text-[#80584C]">
                          {reportReasonLabels[report.reason]}
                        </p>
                        {report.details ? (
                          <p className="mt-1 whitespace-pre-wrap">{report.details}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}

              {reportingPostId === post.id ? (
                <div className="mt-4 rounded-xl bg-white p-4">
                  <label className="block text-xs font-medium text-[#687168]">
                    신고 사유
                    <select
                      className="mt-2 min-h-10 w-full rounded-lg border border-[#E1E3D8] bg-white px-3 text-sm"
                      onChange={(event) =>
                        setReportReason(event.target.value as ReportReason)
                      }
                      value={reportReason}
                    >
                      {reportReasons.map((reason) => (
                        <option key={reason.value} value={reason.value}>
                          {reason.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="mt-3 block text-xs font-medium text-[#687168]">
                    추가 설명 (선택)
                    <textarea
                      className="mt-2 min-h-20 w-full rounded-lg border border-[#E1E3D8] p-3 text-sm"
                      maxLength={500}
                      onChange={(event) => setReportDetails(event.target.value)}
                      value={reportDetails}
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      className="min-h-10 rounded-full bg-[#80584C] px-4 text-xs text-white disabled:opacity-50"
                      disabled={pendingActionId === post.id}
                      onClick={() => void submitReport(post.id)}
                      type="button"
                    >
                      신고 제출
                    </button>
                    <button
                      className="min-h-10 rounded-full border border-[#D9D7CC] px-4 text-xs"
                      onClick={() => setReportingPostId(null)}
                      type="button"
                    >
                      취소
                    </button>
                  </div>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-dashed border-[#D9D7CC] bg-[#FBFAF6] px-6 py-12 text-center">
          <p className="text-sm font-medium text-[#536056]">
            조건에 맞는 공개 기록이 아직 없어요.
          </p>
          <p className="mt-2 text-xs leading-5 text-[#85867E]">
            공개에 동의한 실제 토론이 쌓이면 이곳에서 확인할 수 있어요.
          </p>
        </div>
      )}
    </section>
  );
}
