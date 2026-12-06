"use client";

import { findCurriculum, firstView, rankViews, politeText } from "@/lib/classroom-curriculum";
import { classroomQuestions, philosopherSuggestions, perspectiveExplanation } from "@/lib/classroom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CrisisSupportCard } from "@/components/crisis-support-card";
import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { Tombstone } from "@/components/tombstone";

type EponymoiPost = {
  id: string;
  optionId: string;
  optionText: string;
  keywords: string[];
  publicStatement: string;
  publicReason: string | null;
  publishedAt: string;
};

type FeedData = {
  sameDay?: boolean;
  tone?: string;
  classroom?: boolean;
  question: {
    title: string;
    scenario: string;
    question_text: string;
    is_test_question: boolean;
    publication_date: string;
    philosophical_concepts: string[];
    philosophical_perspectives: string[];
    reference_materials: string[];
  } | null;
  options: { id: string; optionText: string }[];
  discussionSessionId: string | null;
  session: { id: string; current_step: number; completed_at: string | null } | null;
  perspectiveSelection: {
    mode: "community" | "reference";
    selectedPostId: string | null;
  } | null;
  selectedThought:
    | {
        mode: "community";
        postId: string;
        optionText: string;
        publicStatement: string;
        publicReason: string | null;
        keywords: string[];
      }
    | { mode: "reference"; perspective: string | null }
    | null;
  tombstone: { id: string; createdAt: string } | null;
  hasComparisonContext: boolean;
  result: {
    publication_consent?: boolean;
    public_statement?: string | null;
    initial_option_id: string | null;
    initial_reason: string | null;
    provisional_option_id: string | null;
    provisional_reason: string | null;
    final_option_id: string | null;
    final_statement: string | null;
    perspective_question: string | null;
    reflection_note: string | null;
    reflection_draft: string | null;
    comparison_commonality: string | null;
    comparison_difference: string | null;
    related_perspectives: string[];
  } | null;
  posts: EponymoiPost[];
  statistics: {
    respondentCount: number | null;
    distributionAvailable: boolean;
    aggregatedAt: string | null;
    options: {
      optionId: string;
      optionText: string;
      responseCount: number;
      responsePercentage: number;
    }[];
  };
};

type PerspectiveResult = {
  question?: string;
  comparisonType?: string;
  source?: "community" | "reference";
  referencePerspective?: string | null;
  error?: string;
  code?: string;
};

type ReflectionResult = {
  commonality: string;
  difference: string;
  finalThought: string;
  relatedPerspectives: string[];
  error?: string;
};

function optionTextFor(feed: FeedData, optionId: string | null) {
  return (
    feed.options.find((option) => option.id === optionId)?.optionText ??
    "선택 기록이 없습니다."
  );
}

function FinalReflectionSummary({ feed }: { feed: FeedData }) {
  const result = feed.result;
  const isReference = feed.selectedThought?.mode === "reference";
  if (!result) {
    return null;
  }

  return (
    <div className="space-y-4 rounded-2xl border border-[#E6E2D6] bg-white/75 p-4">
      <section>
        <h3 className="text-xs font-medium text-[#687A67]">내가 처음 선택한 답변</h3>
        <p className="mt-1 text-sm leading-6 text-[#35433A]">
          {optionTextFor(feed, result.initial_option_id)}
        </p>
        <p className="mt-2 text-xs font-medium text-[#687A67]">처음 그렇게 생각한 이유</p>
        <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
          {result.initial_reason ?? "기록된 판단 근거가 없습니다."}
        </p>
      </section>

      <section className="border-t border-[#EEECE3] pt-4">
        <h3 className="text-xs font-medium text-[#687A67]">
          {feed.selectedThought?.mode === "reference"
            ? "함께 살펴본 참고 관점"
            : "내가 에포니모이에서 선택한 다른 사람의 생각"}
        </h3>
        {feed.selectedThought?.mode === "community" ? (
          <>
            <p className="mt-1 text-sm font-medium text-[#35433A]">
              {feed.selectedThought.optionText}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
              {feed.selectedThought.publicStatement}
            </p>
            {feed.selectedThought.publicReason ? (
              <p className="mt-2 text-xs leading-5 text-[#77796F]">
                별도 공개에 동의한 판단 근거: {feed.selectedThought.publicReason}
              </p>
            ) : null}
          </>
        ) : feed.selectedThought?.mode === "reference" ? (
          <p className="mt-1 text-sm leading-6 text-[#77796F]">
            실제 사용자의 의견이나 사상가의 직접 인용이 아닌 참고용 재구성 관점입니다:{" "}
            {feed.selectedThought.perspective ?? "검토된 철학적 관점"}
          </p>
        ) : (
          <p className="mt-1 text-sm leading-6 text-[#77796F]">
            선택한 의견이 더 이상 공개되지 않습니다.
          </p>
        )}
      </section>

      <section className="grid gap-4 border-t border-[#EEECE3] pt-4 sm:grid-cols-2">
        <div>
          <h3 className="text-xs font-medium text-[#687A67]">
            {isReference ? "내 판단 근거와 관점의 접점" : "두 판단 근거의 공통점"}
          </h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
            {result.comparison_commonality ?? "아직 비교 내용이 정리되지 않았습니다."}
          </p>
        </div>
        <div>
          <h3 className="text-xs font-medium text-[#687A67]">
            {isReference ? "내 판단 근거와 관점의 차이" : "두 판단 근거의 차이점"}
          </h3>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
            {result.comparison_difference ?? "아직 비교 내용이 정리되지 않았습니다."}
          </p>
        </div>
      </section>
    </div>
  );
}

function OpinionPostIt({
  post,
  expanded,
  canTalk,
  completed,
  isComparing,
  onToggle,
  onTalk,
}: {
  post: EponymoiPost;
  expanded: boolean;
  canTalk: boolean;
  completed: boolean;
  isComparing: boolean;
  onToggle: () => void;
  onTalk: (postId: string) => void;
}) {
  const detailsId = `opinion-${post.id}`;

  return (
    <article
      className={`overflow-hidden rounded-[1.25rem] border shadow-[0_8px_24px_-20px_rgba(39,57,46,0.7)] transition ${
        expanded
          ? "border-[#9DA895] bg-[#F0F2EA]"
          : "border-[#E8E3D3] bg-[#FFFDF4] hover:border-[#B9C1B4]"
      }`}
    >
      <button
        aria-controls={detailsId}
        aria-expanded={expanded}
        className="block w-full p-5 text-left sm:p-6"
        onClick={onToggle}
        type="button"
      >
        <span className="inline-flex rounded-full bg-[#EAECE3] px-3 py-1 text-xs font-medium text-[#536650]">
          {post.optionText}
        </span>
        <span className="mt-4 block text-sm font-medium leading-7 text-[#35433A]">
          {post.publicStatement.length > 100
            ? `${post.publicStatement.slice(0, 100)}…`
            : post.publicStatement}
        </span>
        {post.keywords.length ? (
          <span className="mt-3 flex flex-wrap gap-2">
            {post.keywords.map((keyword) => (
              <span
                className="rounded-full bg-white/80 px-2.5 py-1 text-[11px] text-[#687A67]"
                key={keyword}
              >
                {keyword}
              </span>
            ))}
          </span>
        ) : null}
        <span className="mt-3 block text-xs text-[#798675]">
          {expanded ? "문장 접기" : "포스트잇 눌러 문장 전문 보기"}
        </span>
      </button>

      {expanded ? (
        <div className="border-t border-[#DCE3D7] px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
          <p className="text-[11px] font-medium tracking-wide text-[#687A67]">
            선택한 답변
          </p>
          <p className="mt-1 text-sm font-medium text-[#35433A]">{post.optionText}</p>
          <p className="mt-4 text-[11px] font-medium tracking-wide text-[#687A67]">
            공개에 동의한 문장 전문
          </p>
          <p className="mt-1 whitespace-pre-wrap text-sm leading-7 text-[#35433A]">
            {post.publicStatement}
          </p>
          {post.publicReason ? (
            <div className="mt-4 border-t border-[#DCE3D7] pt-3">
              <p className="text-[11px] font-medium text-[#687A67]">
                별도 공개에 동의한 판단 근거
              </p>
              <p className="mt-1 text-sm leading-7 text-[#77796F]">
                {post.publicReason}
              </p>
            </div>
          ) : null}
          <p className="mt-4 text-[11px] font-medium tracking-wide text-[#687A67]">
            AI가 공개 문장에서 추출한 핵심 키워드
          </p>
          {post.keywords.length ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {post.keywords.map((keyword) => (
                <li
                  className="rounded-full bg-white px-3 py-1.5 text-xs text-[#536650]"
                  key={keyword}
                >
                  {keyword}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-xs text-[#77796F]">
              추출된 키워드가 없습니다.
            </p>
          )}
          {canTalk ? (
            <button
              className="mt-5 min-h-11 rounded-full bg-[#35483E] px-5 text-sm font-medium text-white hover:bg-[#2C3D33] disabled:opacity-50"
              disabled={isComparing}
              onClick={() => onTalk(post.id)}
              type="button"
            >
              {isComparing ? "생각을 비교하는 중…" : "이 생각으로 대화하기"}
            </button>
          ) : (
            <p className="mt-4 text-xs leading-5 text-[#77796F]">
              {completed
                ? "토론이 완료되어 더 이상 비교 대화를 시작할 수 없습니다."
                : "내 전날 토론을 저장하면 이 의견으로 비교 대화를 할 수 있어요."}
            </p>
          )}
        </div>
      ) : null}
    </article>
  );
}

export function EponymoiFeed({
  questionId = null,
}: {
  questionId?: string | null;
}) {
  const router = useRouter();
  const [feed, setFeed] = useState<FeedData | null>(null);
  const [crisis, setCrisis] = useState(false);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isComparing, setIsComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [perspective, setPerspective] = useState<PerspectiveResult | null>(null);
  const [finalOptionId, setFinalOptionId] = useState("");
  const [finalStatement, setFinalStatement] = useState("");
  const [reflectionNote, setReflectionNote] = useState("");
  const [isSavingFinal, setIsSavingFinal] = useState(false);
  const [isGeneratingReflection, setIsGeneratingReflection] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [freshlyCompleted, setFreshlyCompleted] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadFeed() {
      try {
        const requestPath = questionId
          ? `/api/eponymoi/yesterday?questionId=${encodeURIComponent(questionId)}`
          : "/api/eponymoi/yesterday";
        const response = await fetch(requestPath, {
          cache: "no-store",
        });
        if (response.status === 401) {
          const returnPath = questionId
            ? `/eponymoi?questionId=${encodeURIComponent(questionId)}`
            : "/eponymoi";
          setError("로그인 화면으로 이동하고 있어요.");
          router.replace(`/login?next=${encodeURIComponent(returnPath)}`);
          return;
        }
        const payload = (await response.json()) as FeedData & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "어제의 의견을 불러오지 못했습니다.");
        }
        if (active) {
          setFeed(payload);
          setFinalOptionId(
            payload.result?.final_option_id ??
              payload.result?.provisional_option_id ??
              "",
          );
          setFinalStatement(
            payload.result?.final_statement ??
              payload.result?.reflection_note ??
              payload.result?.provisional_reason ??
              "",
          );
          setReflectionNote(payload.result?.reflection_note ?? "");
          setSelectedPostId(payload.perspectiveSelection?.selectedPostId ?? null);
          setPerspective(
            payload.result?.perspective_question && payload.perspectiveSelection
              ? {
                  question: payload.result.perspective_question,
                  source: payload.perspectiveSelection?.mode ?? "reference",
                  referencePerspective:
                    payload.selectedThought?.mode === "reference"
                      ? payload.selectedThought.perspective
                      : null,
                }
              : null,
          );
          setCompleted(Boolean(payload.session?.completed_at));
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인하고 다시 시도해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "어제의 의견을 불러오지 못했습니다.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadFeed();
    return () => {
      active = false;
    };
  }, [questionId, router]);

  const sample = feed?.classroom && !feed.sameDay ? classroomQuestions.find(q => q.title === feed.question?.title) : undefined;
  const curriculum = findCurriculum(feed?.question?.question_text);
  const initialChoice = feed?.options.find(option => option.id === feed.result?.initial_option_id)?.optionText;
  const recommendedView = curriculum ? firstView(curriculum, initialChoice) : undefined;
  const activeView = curriculum?.views.find(view => view.name === perspective?.referencePerspective) ?? recommendedView;
  const formatTone = (content: string) => feed?.tone === "calm" || feed?.tone === "serious" ? politeText(content) : content;
  const ownOptionId = feed?.result?.provisional_option_id ?? null;
  const sameChoicePosts = ownOptionId
    ? (feed?.posts.filter((post) => post.optionId === ownOptionId) ?? [])
    : [];
  const differentChoicePosts = ownOptionId
    ? (feed?.posts.filter((post) => post.optionId !== ownOptionId) ?? [])
    : (feed?.posts ?? []);
  const reflectionIsCurrent = Boolean(
    feed?.result?.reflection_draft &&
      feed.result.reflection_note === reflectionNote.trim() &&
      feed.result.comparison_commonality &&
      feed.result.comparison_difference,
  );

  async function generatePerspective(
    mode: "community" | "reference",
    postId = selectedPostId,
    viewId?: string,
  ) {
    if (
      !feed?.discussionSessionId ||
      isComparing ||
      (mode === "community" && !postId)
    ) {
      return;
    }

    setError(null);
    setPerspective(null);
    setIsComparing(true);
    try {
      const response = await fetch("/api/agents/perspective", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discussionSessionId: feed.discussionSessionId,
          mode,
          ...(viewId ? {viewId} : {}),
          ...(mode === "community" && postId ? { selectedPostId: postId } : {}),
        }),
      });
      const payload = (await response.json()) as PerspectiveResult;
      if (!response.ok) {
        throw new Error(payload.error ?? "두 생각을 비교하지 못했습니다.");
      }
      setPerspective(payload);
      setFeed((current) => {
        if (!current) {
          return current;
        }

        const selectedPost =
          mode === "community" && postId
            ? current.posts.find((post) => post.id === postId)
            : null;
        return {
          ...current,
          perspectiveSelection: {
            mode,
            selectedPostId: mode === "community" ? postId ?? null : null,
          },
          selectedThought: selectedPost
            ? {
                mode: "community",
                postId: selectedPost.id,
                optionText: selectedPost.optionText,
                publicStatement: selectedPost.publicStatement,
                publicReason: selectedPost.publicReason,
                keywords: selectedPost.keywords,
              }
            : mode === "reference"
              ? {
                  mode: "reference",
                  perspective:
                    payload.referencePerspective ??
                    current.question?.philosophical_perspectives[0] ??
                    current.question?.philosophical_concepts[0] ??
                    null,
                }
              : current.selectedThought,
          result: current.result
            ? {
                ...current.result,
                perspective_question: payload.question ?? null,
                reflection_note: null, reflection_draft: null, comparison_commonality: null, comparison_difference: null, related_perspectives: [],
              }
            : current.result,
        };
      });
    } catch (compareError) {
      if (compareError instanceof Error && compareError.message === crisisSupportText) { setCrisis(true); return; }
      setError(
        compareError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : compareError instanceof Error
            ? compareError.message
            : "두 생각을 비교하지 못했습니다.",
      );
    } finally {
      setIsComparing(false);
    }
  }

  async function generateFinalReflection() {
    if (!feed?.discussionSessionId || isGeneratingReflection) {
      return;
    }

    const note = reflectionNote.trim();
    if (hasCrisisSignal(note)) { setCrisis(true); return; }
    if (!note) {
      setError("새롭게 고려한 점이나 기존 생각을 유지한 이유를 적어 주세요.");
      return;
    }

    setError(null);
    setIsGeneratingReflection(true);
    try {
      const response = await fetch("/api/agents/reflection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discussionSessionId: feed.discussionSessionId,
          reflectionNote: note,
        }),
      });
      const payload = (await response.json()) as ReflectionResult;
      if (!response.ok) {
        throw new Error(payload.error ?? "최종 생각을 정리하지 못했습니다.");
      }

      setReflectionNote(note);
      setFinalStatement(note.slice(0, 1000));
      setFeed((current) =>
        current
          ? {
              ...current,
              result: current.result
                ? {
                    ...current.result,
                    reflection_note: note,
                    reflection_draft: payload.finalThought,
                    comparison_commonality: payload.commonality,
                    comparison_difference: payload.difference,
                    related_perspectives: payload.relatedPerspectives,
                  }
                : current.result,
            }
          : current,
      );
    } catch (reflectionError) {
      if (reflectionError instanceof Error && reflectionError.message === crisisSupportText) { setCrisis(true); return; }
      setError(
        reflectionError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : reflectionError instanceof Error
            ? reflectionError.message
            : "최종 생각을 정리하지 못했습니다.",
      );
    } finally {
      setIsGeneratingReflection(false);
    }
  }

  async function saveFinalThought() {
    if (
      !feed?.discussionSessionId ||
      !finalOptionId ||
      !finalStatement.trim() ||
      !reflectionIsCurrent ||
      isSavingFinal
    ) {
      setError(
        reflectionIsCurrent
          ? "최종 선택과 생각을 확인해 주세요."
          : "새 고려점을 반영해 다시 정리해 주세요.",
      );
      return;
    }

    setError(null);
    if (hasCrisisSignal(finalStatement)) { setCrisis(true); return; }
    setIsSavingFinal(true);
    try {
      const response = await fetch("/api/discussions/final", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discussionSessionId: feed.discussionSessionId,
          optionId: finalOptionId,
          statement: finalStatement,
        }),
      });
      const payload = (await response.json()) as PerspectiveResult & {
        completed?: boolean;
        completedAt?: string;
        brickId?: string;
        brickCreatedAt?: string;
        brickAdded?: boolean;
        finalOptionId?: string;
        finalStatement?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "최종 생각을 저장하지 못했습니다.");
      }
      setFeed((current) =>
        current
          ? {
              ...current,
              result: current.result
                ? {
                    ...current.result,
                    final_option_id: payload.finalOptionId ?? finalOptionId,
                    final_statement: payload.finalStatement ?? finalStatement,
                  }
                : current.result,
              tombstone:
                payload.brickId && payload.brickCreatedAt
                  ? { id: payload.brickId, createdAt: payload.brickCreatedAt }
                  : current.tombstone,
              session: current.session
                ? {
                    ...current.session,
                    current_step: 6,
                    completed_at: payload.completedAt ?? new Date().toISOString(),
                  }
                : current.session,
            }
          : current,
      );
      setCompleted(true);
      requestAnimationFrame(() => document.getElementById("discussion-complete")?.scrollIntoView({ behavior: "smooth" }));
      setFreshlyCompleted(Boolean(payload.brickAdded));
      setPerspective(null);
    } catch (saveError) {
      if (saveError instanceof Error && saveError.message === crisisSupportText) { setCrisis(true); return; }
      setError(
        saveError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : saveError instanceof Error
            ? saveError.message
            : "토론을 완료하지 못했습니다.",
      );
    } finally {
      setIsSavingFinal(false);
    }
  }

  if (crisis) return <CrisisSupportCard onResume={() => { setCrisis(false); setReflectionNote(""); setFinalStatement(""); }} />;

  function renderPostIt(post: EponymoiPost) {
    return (
      <OpinionPostIt
        canTalk={Boolean(feed?.hasComparisonContext) && !completed}
        completed={completed}
        expanded={selectedPostId === post.id}
        isComparing={isComparing}
        key={post.id}
        onTalk={(postId) => {
          setSelectedPostId(postId);
          void generatePerspective("community", postId);
        }}
        onToggle={() => {
          setSelectedPostId((current) => (current === post.id ? null : post.id));
          setPerspective(null);
        }}
        post={post}
      />
    );
  }

  return (
    <>
      {feed?.question && (
        <div className="mt-8 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6">
          <p className="text-[11px] font-medium tracking-[0.16em] text-[#798675]">
            {feed.classroom && curriculum ? "체험 질문 " + (classroomQuestions.findIndex(q => q.title === feed.question?.title) + 1) + "일차" : feed.question.publication_date}
          </p>
          <p className="mt-3 text-sm font-medium text-[#687A67]">
            {feed.question.title}
          </p>
          <p className="mt-2 text-sm leading-6 text-[#77796F]">
            {feed.question.scenario}
          </p>
          <h2 className="mt-3 text-base font-medium leading-7">
            {feed.question.question_text}
          </h2>
        </div>
      )}

      {feed && !feed.sameDay && feed.result?.provisional_option_id && (
        <section className="mt-5 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 text-sm leading-6">
          <h2 className="font-medium">어제 내 답변 복기</h2>
          <p className="mt-3">처음 선택: {optionTextFor(feed, feed.result.initial_option_id)}</p>
          <p>처음 이유: {feed.result.initial_reason}</p>
          <p className="mt-3">잠정 선택: {optionTextFor(feed, feed.result.provisional_option_id)}</p>
          <p>잠정 이유: {feed.result.provisional_reason}</p>
          {feed.result.publication_consent && feed.result.public_statement && <p className="mt-3 rounded-xl bg-[#EAEDE5] p-3">내가 공개에 동의한 한 줄: {feed.result.public_statement}</p>}
        </section>
      )}
      {feed?.sameDay && <p className="mt-5 rounded-xl bg-[#F1EEE4] p-4 text-sm">오늘은 참고 관점으로 토론을 마칠 수 있어요. 실제 사용자 의견과 익명 통계는 내일 공개됩니다.</p>}
      {feed?.question && !feed.sameDay && !feed.classroom ? (
        <section
          aria-label="선택지별 익명 통계"
          className="mt-5 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6"
        >
          <h2 className="text-sm font-medium text-[#35433A]">어제의 선택지 통계</h2>
          {feed.statistics.respondentCount === null ? (
            <p className="mt-3 text-sm leading-6 text-[#77796F]">
              아직 집계되지 않았어요. 개발 환경에서는 관리자 집계 후 결과가 표시됩니다.
            </p>
          ) : (
            <>
              <p className="mt-2 text-xs text-[#77796F]">
                익명 통계 참여 {feed.statistics.respondentCount}명
              </p>
              {feed.statistics.distributionAvailable ? (
                <ul className="mt-4 space-y-3">
                  {feed.statistics.options.map((option) => (
                    <li
                      className="flex items-start justify-between gap-4 border-t border-[#EEECE3] pt-3 text-sm"
                      key={option.optionId}
                    >
                      <span className="leading-6 text-[#536056]">{option.optionText}</span>
                      <span className="shrink-0 text-right text-[#35483E]">
                        <span className="font-medium">{option.responseCount}명</span>
                        <span className="ml-2 text-xs text-[#77796F]">
                          {option.responsePercentage.toFixed(1)}%
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 rounded-xl bg-[#F1EFE6] p-3 text-xs leading-5 text-[#77796F]">
                  응답자 수는 표시하지만, 소규모 집단에서 개인의 선택을 추정할 수 있어
                  선택지별 분포는 공개하지 않습니다.
                </p>
              )}
            </>
          )}
        </section>
      ) : null}


      {sample && feed && (
        <section className="mt-5 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5">
          <h2 className="font-medium">시연용 가상 데이터 · 실제 응답과 별도</h2>
          <p className="mt-2 text-xs">가상 통계 20명 · 실제 학생의 선택이 아닙니다. 아래 의견은 예시이며 실제 의견으로 선택되지 않습니다.</p>
          {feed.options.map((option, i) => (
            <div className="mt-4" key={option.id}>
              <p className="text-sm">{option.optionText} · {sample.sampleCounts[i] ?? 0}명 ({(sample.sampleCounts[i] ?? 0)*5}%)</p>
              <div className="mt-2 h-2 rounded-full bg-[#E6E2D6]"><div className="h-2 rounded-full bg-[#788B78]" style={{width: ((sample.sampleCounts[i] ?? 0)*5)+"%"}} /></div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{sample.samples[i]?.map(text => <p key={text} className="rounded-xl border bg-white p-3 text-sm">[가상 의견] {text}</p>)}</div>
            </div>
          ))}
        </section>
      )}
      {!feed?.classroom && feed?.question?.title === "친구의 새 옷에 어떻게 답할까?" &&
        feed.posts.some((post) =>
          post.publicStatement.startsWith("[시연용 예시]")
        ) && (
          <details
            open
            className="mt-5 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-6"
          >
            <summary className="cursor-pointer text-sm font-medium text-[#35433A]">
              시연용 선택지 통계 (가상 데이터)
            </summary>

            <p className="mt-2 text-xs leading-5 text-[#77796F]">
              가상 응답자 20명 · 실제 사용자 집계와 무관한 발표용 예시입니다.
            </p>

            <ul className="mt-4 space-y-4">
              {[
                {
                  label: "예쁘다고 말할래.",
                  count: 6
                },
                {
                  label: "솔직하게 내 취향은 아니라고 말할래.",
                  count: 4
                },
                {
                  label: "직접적인 평가를 피할래.",
                  count: 2
                },
                {
                  label: "상황에 따라 다를 것 같아.",
                  count: 8
                },
              ].map((option) => {
                const percentage = (option.count / 20) * 100;

                return (
                  <li
                    key={option.label}
                    className="space-y-2 text-sm"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-[#536056]">
                        {option.label}
                      </span>

                      <span className="shrink-0 text-[#35483E]">
                        {option.count}명 · {percentage.toFixed(1)}%
                      </span>
                    </div>

                    <div className="h-2.5 overflow-hidden rounded-full bg-[#E6E2D6]">
                      <div
                        className="h-full rounded-full bg-[#788B78]"
                        style={{ width: percentage + "%" }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </details>
        )}


      {isLoading ? (
        <div
          aria-live="polite"
          className="mt-8 rounded-[1.75rem] border border-dashed border-[#D8D5C9] bg-[#FBFAF6] px-6 py-12 text-center text-sm text-[#85867E]"
          role="status"
        >
          어제 사람들이 남긴 생각을 불러오고 있어요
        </div>
      ) : error && !feed ? (
        <div
          className="mt-8 rounded-[1.75rem] border border-[#E6E2D6] bg-[#FBFAF6] px-6 py-12 text-center text-sm leading-6 text-[#9A5E4E]"
          role="alert"
        >
          {error}
        </div>
      ) : feed?.question ? (
        <div className="mt-8 space-y-5">
          {feed.posts.length ? (
            ownOptionId ? (
              <>
                <section className="space-y-4">
                  <div>
                    <h2 className="text-sm font-medium text-[#687A67]">
                      5/6 · 같은 선택, 서로 다른 이유
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-[#77796F]">
                      선택은 같아도 각자가 공개한 문장과 키워드는 다를 수 있어요.
                    </p>
                  </div>
                  {sameChoicePosts.length ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {sameChoicePosts.map(renderPostIt)}
                    </div>
                  ) : (
                    <p className="rounded-xl bg-[#F1EFE6] p-4 text-sm text-[#77796F]">
                      같은 선택지를 고른 공개 의견은 아직 없어요.
                    </p>
                  )}
                </section>
                <section className="space-y-4">
                  <div>
                    <h2 className="text-sm font-medium text-[#687A67]">
                      다른 선택, 다른 관점
                    </h2>
                    <p className="mt-1 text-xs leading-5 text-[#77796F]">
                      다른 선택을 한 사람의 실제 공개 의견도 함께 살펴보세요.
                    </p>
                  </div>
                  {differentChoicePosts.length ? (
                    <div className="grid gap-4 sm:grid-cols-2">
                      {differentChoicePosts.map(renderPostIt)}
                    </div>
                  ) : (
                    <p className="rounded-xl bg-[#F1EFE6] p-4 text-sm text-[#77796F]">
                      다른 선택지를 고른 공개 의견은 아직 없어요.
                    </p>
                  )}
                </section>
              </>
            ) : (
              <section className="space-y-4">
                <div>
                  <h2 className="text-sm font-medium text-[#687A67]">
                    5/6 · 다른 관점 보기
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-[#77796F]">
                    선택지를 고른 뒤 내 생각과 연결해 대화할 수 있어요.
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {differentChoicePosts.map(renderPostIt)}
                </div>
              </section>
            )
          ) : (
            <p className="rounded-2xl border border-dashed border-[#D8D5C9] bg-[#FBFAF6] p-5 text-sm leading-6 text-[#77796F]">
              {feed.sameDay ? "5/6 · 다른 관점 만나기. 실제 사용자 의견은 내일 공개되므로 오늘은 참고 관점으로 비교해요." : "공개된 실제 사용자 의견이 아직 없어요. 참고 관점으로 살펴볼 수 있어요."}
            </p>
          )}

          {feed.hasComparisonContext && !completed && curriculum && recommendedView ? (
            <section className="rounded-2xl border border-[#DCE3D7] bg-[#FBFAF6] p-5">
              <h2 className="text-sm font-medium text-[#687A67]">5/6 · 다른 관점 만나기</h2>
              <p className="mt-2 text-xs">최초 선택과 다른 관점을 먼저 살펴보세요.</p>
              <article className="mt-4 rounded-xl bg-[#EAEDE5] p-4">
                <p className="text-xs text-[#687A67]">재구성된 관점 · 먼저 만나볼 관점</p>
                <h3 className="mt-2 font-medium">{recommendedView.name} ({recommendedView.school})</h3>
                <p className="mt-2 text-sm leading-7">{formatTone(recommendedView.description)}</p>
                <button type="button" disabled={isComparing || isGeneratingReflection || isSavingFinal} className="mt-3 rounded-full border px-4 py-2 text-sm" onClick={() => void generatePerspective("reference",null,recommendedView.id)}>이 관점과 비교하기</button>
              </article>
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium">다른 관점 더 보기</summary>
                {curriculum.views.filter(view => view.id !== recommendedView.id).map(view => (
                  <article key={view.id} className="mt-3 rounded-xl border p-4">
                    <p className="text-xs text-[#687A67]">재구성된 관점</p>
                    <h3 className="mt-2 font-medium">{view.name} ({view.school})</h3>
                    <p className="mt-2 text-sm leading-7">{formatTone(view.description)}</p>
                    <button type="button" disabled={isComparing || isGeneratingReflection || isSavingFinal} className="mt-3 rounded-full border px-4 py-2 text-sm" onClick={() => void generatePerspective("reference",null,view.id)}>이 관점과 비교하기</button>
                  </article>
                ))}
              </details>
              <p className="mt-3 text-xs text-[#77796F]">실제 사상가의 발언이 아닌 철학적 사상을 바탕으로 재구성한 설명입니다.</p>
            </section>
          ) : feed.hasComparisonContext && !completed ? (
            <div>
              <button
                className="min-h-12 rounded-full border border-[#9DA895] px-6 py-3 text-sm font-medium text-[#536650] transition hover:bg-[#F0F2EA] disabled:opacity-50"
                disabled={isComparing}
                onClick={() => void generatePerspective("reference")}
                type="button"
              >
                {isComparing
                  ? "참고 관점을 살펴보는 중…"
                  : feed.posts.length
                    ? "의견 선택 없이 참고 관점으로 넘어가기"
                    : "5단계 · 참고 관점으로 비교하기"}
              </button>
            </div>
          ) : null}

          {!feed.hasComparisonContext && feed.session && !completed ? (
            <div className="rounded-2xl bg-[#F1EEE4] p-5 text-sm leading-6 text-[#77796F]">
              <p>전날 토론을 마치지 않았다면 저장된 대화부터 이어갈 수 있어요.</p>
              <Link
                className="mt-4 inline-flex min-h-11 items-center rounded-full bg-[#35483E] px-5 text-sm text-white"
                href={`/chat?discussionSessionId=${encodeURIComponent(feed.session.id)}`}
              >
                전날 토론 이어하기
              </Link>
            </div>
          ) : null}

          {!feed.hasComparisonContext && !feed.session ? (
            <p className="rounded-2xl bg-[#F1EEE4] p-4 text-sm leading-6 text-[#77796F]">
              비교할 내 토론 기록이 아직 없습니다. 오늘 질문을 시작해 생각을 기록해 주세요.
            </p>
          ) : null}

          {perspective?.question && !completed ? (
            <section className="rounded-2xl border border-[#DCE3D7] bg-[#F1F4ED] p-5 sm:p-6">
              <p className="text-xs font-medium text-[#687A67]">
                {perspective.source === "reference"
                  ? `참고 관점${perspective.referencePerspective ? ` · ${perspective.referencePerspective}` : ""} · 실제 사용자의 의견이 아닙니다`
                  : "실제 사용자의 공개 의견과 비교"}
              </p>
              {perspective.source === "reference" && <div className="mt-3 text-sm leading-7 text-[#35433A]">{activeView ? <><p className="text-xs font-medium">재구성된 관점 · {activeView.school}</p><p>{formatTone(activeView.description)}</p></> : perspectiveExplanation(perspective.referencePerspective)}</div>}
              <p className="mt-3 text-sm leading-7 text-[#35433A]">
                {perspective.question}
              </p>

              <div className="mt-6 border-t border-[#DCE3D7] pt-5">
                <h2 className="text-sm font-medium">6/6 · 다시 정리하기</h2>
                <p className="mt-2 text-xs leading-5 text-[#77796F]">
                  다른 관점과 내 처음 이유를 함께 살펴봐요. 생각이 바뀌지
                  않았다면 그 이유를 적어도 괜찮아요.
                </p>
                <div className="mt-4">
                  <FinalReflectionSummary feed={feed} />
                </div>
                <label
                  className="mt-5 block text-xs font-medium"
                  htmlFor="reflection-note"
                >
                  {curriculum ? formatTone(curriculum.finalQuestion) : "다른 관점을 접한 뒤 내 최종 생각을 먼저 작성하기"}
                </label>
                <p className="mt-1 text-xs leading-5 text-[#77796F]">
                  생각이 달라지지 않았다면, 지금 입장을 유지하는 이유를 적어 주세요.
                </p>
                <textarea
                  className="mt-2 min-h-24 w-full resize-y rounded-xl border border-[#E4E1D7] bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-[#899984] disabled:opacity-60"
                  disabled={isGeneratingReflection}
                  id="reflection-note"
                  maxLength={2000}
                  onChange={(event) => setReflectionNote(event.target.value)}
                  value={reflectionNote}
                />
                <button
                  className="mt-4 min-h-11 rounded-full border border-[#9DA895] px-5 text-sm font-medium text-[#536650] hover:bg-[#F0F2EA] disabled:opacity-50"
                  disabled={isGeneratingReflection || !reflectionNote.trim()}
                  onClick={() => void generateFinalReflection()}
                  type="button"
                >
                  {isGeneratingReflection
                    ? "실제 답변을 바탕으로 정리하는 중…"
                    : feed.result?.reflection_draft
                      ? "새 고려점을 반영해 다시 정리하기"
                      : "내가 쓴 생각 다듬기"}
                </button>

                {feed.result?.reflection_draft ? (
                  <>
                    {feed.question?.is_test_question &&
                    reflectionIsCurrent &&
                    feed.result.related_perspectives.length ? (
                      <section className="mt-5 rounded-xl bg-white/75 p-4">
                        <h3 className="text-xs font-medium text-[#687A67]">
                          판단 근거와 맞닿는 철학적 관점
                        </h3>
                        <p className="mt-1 text-xs leading-5 text-[#77796F]">
                          유형 판정이 아니라, 이번 답변의 근거와 연결해 볼 수 있는
                          관점이에요.
                        </p>
                        <ul className="mt-3 space-y-2">
                          {feed.result.related_perspectives.map((item) => (
                            <li
                              className="text-sm leading-6 text-[#536056]"
                              key={item}
                            >
                              {item}
                            </li>
                          ))}
                        </ul>
                      </section>
                    ) : null}

                    <div className="mt-5 border-t border-[#DCE3D7] pt-5">
                      <h3 className="text-sm font-medium">내 최종 선택</h3>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {feed.options.map((option) => (
                          <button
                            aria-pressed={finalOptionId === option.id}
                            className={`rounded-full border px-3 py-2 text-xs transition ${
                              finalOptionId === option.id
                                ? "border-[#657A67] bg-[#EAEDE5] text-[#35483E]"
                                : "border-[#D9DED4] text-[#77796F] hover:border-[#AFB8A9]"
                            }`}
                            key={option.id}
                            onClick={() => setFinalOptionId(option.id)}
                            type="button"
                          >
                            {option.optionText}
                          </button>
                        ))}
                      </div>
                      <label
                        className="mt-4 block text-xs font-medium"
                        htmlFor="final-thought"
                      >
                        내 최종 문장 · 직접 작성하고 수정하기
                      </label>
                      <textarea
                        className="mt-2 min-h-24 w-full resize-y rounded-xl border border-[#E4E1D7] bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-[#899984]"
                        id="final-thought"
                        maxLength={1000}
                        onChange={(event) => setFinalStatement(event.target.value)}
                        value={finalStatement}
                      />
                      {feed.result.reflection_draft && <button type="button" className="mt-2 text-xs underline" onClick={() => setFinalStatement(feed.result?.reflection_draft?.slice(0, 1000) ?? "")}>AI 다듬은 문장 적용 (선택)</button>}
                      {feed.result.reflection_draft && <p className="mt-2 text-xs text-[#77796F]">다듬기 제안: {feed.result.reflection_draft}</p>}
                      {!reflectionIsCurrent ? (
                        <p className="mt-2 text-xs leading-5 text-[#9A5E4E]">
                          새 고려점을 수정했어요. 바뀐 내용을 반영하도록 다시
                          만들어 주세요.
                        </p>
                      ) : null}
                      <button
                        className="mt-4 min-h-11 rounded-full bg-[#35483E] px-5 text-sm text-white hover:bg-[#2C3D33] disabled:opacity-50"
                        disabled={isSavingFinal || isComparing || isGeneratingReflection || !reflectionIsCurrent || !finalStatement.trim()}
                        onClick={() => void saveFinalThought()}
                        type="button"
                      >
                        {isSavingFinal
                          ? "비석을 새기는 중…"
                          : "6단계 완료 · 토론 종료 및 비석 새기기"}
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            </section>
          ) : null}

          {completed && feed.result?.final_statement ? (
            <section id="discussion-complete" className="space-y-5 rounded-2xl border border-[#DCE3D7] bg-[#F1F4ED] p-5 sm:p-6">
              {freshlyCompleted ? (
                <div
                  aria-live="polite"
                  className="flex items-center gap-4 rounded-2xl border border-[#DCE3D7] bg-[#FBFAF6] p-4"
                  role="status"
                >

                  <div>
                    <p className="text-sm font-medium text-[#35483E]">
                      토론을 완성했어요!
                    </p>
                    <p className="mt-1 text-xs leading-5 text-[#77796F]">
                      오늘의 생각을 비석에 새기고 사유의 탑에 벽돌 하나를 더했어요.
                    </p>
                  </div>
                </div>
              ) : null}
              <div>
                <p className="text-xs font-medium tracking-[0.12em] text-[#687A67]">
                  최종 성찰
                </p>
                <h2 className="mt-2 text-lg font-medium text-[#35433A]">
                  다른 생각을 만난 뒤 내린 결론
                </h2>
              </div>
              <FinalReflectionSummary feed={feed} />
              <section className="rounded-2xl bg-white/75 p-4">
                <h3 className="text-xs font-medium text-[#687A67]">
                  다른 관점을 접한 뒤 새롭게 고려한 부분
                </h3>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-[#77796F]">
                  {feed.result.reflection_note}
                </p>
                <p className="mt-2 text-xs text-[#77796F]">
                  생각이 바뀌지 않았다면, 기존 입장을 유지한 이유도 기록할 수 있어요.
                </p>
              </section>
              {feed.question?.is_test_question &&
              feed.result.related_perspectives.length ? (
                <section className="rounded-2xl bg-white/75 p-4">
                  <h3 className="text-xs font-medium text-[#687A67]">
                    판단 근거와 맞닿는 철학적 관점
                  </h3>
                  <p className="mt-1 text-xs leading-5 text-[#77796F]">
                    확정적인 유형 판정이 아니라, 이 질문에서 작성한 근거와 연결해 볼
                    수 있는 관점입니다.
                  </p>
                  <ul className="mt-3 space-y-2">
                    {feed.result.related_perspectives.map((item) => (
                      <li
                        className="text-sm leading-6 text-[#536056]"
                        key={item}
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              <section className="rounded-2xl bg-white/75 p-4">
                <h3 className="font-medium">나의 생각과 연결해 볼 사상가 2명</h3>
                <p className="mt-1 text-xs text-[#77796F]">답변의 가치 관련 표현을 바탕으로 추천한 학습용 후보이며, 성향 진단이 아닙니다.</p>
                {(curriculum ? rankViews(curriculum, optionTextFor(feed, feed.result.final_option_id), [feed.result.final_statement, feed.result.reflection_note].join(" ")).map(v => ({name:v.name,view:v.school,description:v.description})) : philosopherSuggestions([feed.result.initial_reason, feed.result.provisional_reason, feed.result.final_statement].join(" ")).map(v=>({name:v.name,view:v.view,description:v.view}))).map(person => (
                  <div key={person.name} className="mt-3 rounded-xl border p-3 text-sm"><p className="font-medium">{person.name}</p><p>{person.view}</p><p className="mt-2 text-xs">재구성된 관점 · {formatTone(person.description)}</p><p className="mt-2 text-xs">지금을 산다면 (가상 적용): 이 관점을 오늘의 선택에 적용해 생각을 더 탐색해 볼 수 있어요.</p></div>
                ))}
              </section>
              <section className="rounded-2xl bg-white/75 p-4 text-sm">
                <h3 className="font-medium">에포니모이 통계 한 줄</h3>
                <p className="mt-2">{sample ? "가상 통계: " + sample.sampleCounts.map((n,i)=>String.fromCharCode(65+i)+" "+n+"명").join(" · ") + " (실제 통계 아님)." : feed.sameDay ? "실제 응답 통계는 다음 날 공개됩니다." : feed.statistics.distributionAvailable ? feed.statistics.options.map(o => o.optionText + " " + o.responsePercentage.toFixed(1) + "%").join(" · ") : "익명 통계가 아직 없거나 소규모 응답 보호를 위해 분포를 공개하지 않아요."}</p>
                <h3 className="mt-4 font-medium">다음 질문</h3>
                <p className="mt-2">{feed.classroom ? classroomQuestions[classroomQuestions.findIndex(q => q.title === feed.question?.title)+1]?.title ?? "수업 체험을 모두 마쳤어요. 사유의 탑을 확인해 보세요." : "다음 날 공개되는 질문에서 새로운 생각을 시작해 보세요."}</p>
                <Link className="mt-3 inline-block underline" href="/questions/today">오늘의 질문 확인</Link>
              </section>
              {feed.tombstone ? (
                <Tombstone
                  animate={freshlyCompleted}
                  createdAt={feed.tombstone.createdAt}
                  question={feed.question?.question_text ?? ""}
                  statement={feed.result.final_statement}
                  stoneId={feed.tombstone.id}
                />
              ) : (
                <p className="rounded-xl bg-[#FBFAF6] p-4 text-sm text-[#9A5E4E]">
                  비석 정보를 불러오지 못했습니다. 다시 새로고침해 주세요.
                </p>
              )}
            </section>
          ) : null}
        </div>
      ) : (
        <div className="mt-8 rounded-[1.75rem] border border-dashed border-[#D8D5C9] bg-[#FBFAF6] px-6 py-12 text-center sm:px-10">
          <span
            aria-hidden="true"
            className="mx-auto flex size-14 items-center justify-center rounded-full bg-[#F0EEE6] text-2xl text-[#788B78]"
          >
            ◌
          </span>
          <h2 className="mt-5 text-lg font-medium">
            {feed?.question ? "아직 공개된 의견이 없어요" : "어제의 질문을 찾지 못했어요"}
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-[#85867E]">
            에포니모이는 공개에 동의한 실제 사용자 의견만 보여줍니다. 의견이
            공개되면 이곳에서 만날 수 있어요.
          </p>
        </div>
      )}

      {error && feed && (
        <p className="mt-4 text-sm text-[#9A5E4E]" role="alert">
          {error}
        </p>
      )}

      <Link
        className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#35483E] px-6 py-3 text-sm font-medium text-[#F7F5EF] transition hover:bg-[#2C3D33] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E] sm:w-auto"
        href={completed ? "/" : "/questions/today"}
      >
        {completed ? "홈에서 사유의 탑 보기" : "오늘의 질문 보기"} <span aria-hidden="true">→</span>
      </Link>
    </>
  );
}
