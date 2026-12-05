"use client";

import { useState } from "react";

type ExistingPost = {
  id: string;
  isAnonymous: boolean;
  authorName: string | null;
  shareReason: boolean;
  publicReason: string | null;
  publishedAt: string;
  isHidden: boolean;
} | null;

type Props = {
  discussionSessionId: string;
  questionTitle: string;
  questionText: string;
  finalStatement: string;
  existingPost: ExistingPost;
};

type ApiError = { error?: string };

async function getError(response: Response, fallback: string) {
  let payload: ApiError = {};
  try {
    payload = (await response.json()) as ApiError;
  } catch {
    payload = {};
  }
  return payload.error ?? fallback;
}

export function AgoraPublishForm({
  discussionSessionId,
  questionTitle,
  questionText,
  finalStatement,
  existingPost,
}: Props) {
  const [post, setPost] = useState(existingPost);
  const [isAnonymous, setIsAnonymous] = useState(existingPost?.isAnonymous ?? true);
  const [authorName, setAuthorName] = useState(existingPost?.authorName ?? "");
  const [shareReason, setShareReason] = useState(existingPost?.shareReason ?? false);
  const [publicReason, setPublicReason] = useState(existingPost?.publicReason ?? "");
  const [confirmedNoPersonalInfo, setConfirmedNoPersonalInfo] = useState(false);
  const [confirmRevocation, setConfirmRevocation] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRevoking, setIsRevoking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function savePublication() {
    if (isSaving || post?.isHidden) {
      return;
    }

    setError(null);
    setNotice(null);
    setIsSaving(true);
    try {
      const response = await fetch("/api/agora", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discussionSessionId,
          isAnonymous,
          authorName: isAnonymous ? null : authorName,
          shareReason,
          publicReason: shareReason ? publicReason : null,
          confirmedNoPersonalInfo,
        }),
      });
      if (!response.ok) {
        throw new Error(await getError(response, "아고라 공개 설정을 저장하지 못했어요."));
      }
      const payload = (await response.json()) as {
        postId: string;
        publishedAt: string;
        isHidden: boolean;
      };
      setPost({
        id: payload.postId,
        isAnonymous,
        authorName: isAnonymous ? null : authorName.trim(),
        shareReason,
        publicReason: shareReason ? publicReason.trim() : null,
        publishedAt: payload.publishedAt,
        isHidden: payload.isHidden,
      });
      setConfirmedNoPersonalInfo(false);
      setNotice("확인한 내용만 아고라에 공개했어요.");
    } catch (saveError) {
      setError(
        saveError instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : saveError instanceof Error
            ? saveError.message
            : "아고라 공개 설정을 저장하지 못했어요.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function revokePublication() {
    if (!post || isRevoking) {
      return;
    }

    setError(null);
    setNotice(null);
    setIsRevoking(true);
    try {
      const response = await fetch(`/api/agora/posts/${encodeURIComponent(post.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(await getError(response, "아고라 공개를 철회하지 못했어요."));
      }
      setPost(null);
      setConfirmRevocation(false);
      setNotice("아고라 게시물과 연결된 공감·신고가 함께 삭제되었어요.");
    } catch (revokeError) {
      setError(
        revokeError instanceof TypeError
          ? "네트워크 연결을 확인해 주세요."
          : revokeError instanceof Error
            ? revokeError.message
            : "아고라 공개를 철회하지 못했어요.",
      );
    } finally {
      setIsRevoking(false);
    }
  }

  return (
    <section className="rounded-2xl border border-[#D9DFD2] bg-[#F0F3EB] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-[0.16em] text-[#687A67]">
            AGORA · PUBLIC RECORD
          </p>
          <h2 className="mt-2 text-lg font-medium">아고라에 최종 생각 공유하기</h2>
        </div>
        {post ? (
          <span className="rounded-full bg-white px-3 py-1 text-xs text-[#536650]">
            {post.isHidden ? "관리자 숨김" : "공개 중"}
          </span>
        ) : null}
      </div>

      <p className="mt-3 text-sm leading-6 text-[#687168]">
        전체 AI 대화와 비공개 판단 근거는 공개되지 않아요. 최종 생각만 기본 공개되며,
        판단 근거는 별도로 선택하고 작성한 경우에만 함께 게시돼요.
      </p>
      {post?.isHidden ? (
        <p className="mt-4 rounded-xl bg-white p-3 text-sm leading-6 text-[#9A5E4E]" role="status">
          이 게시물은 관리자에 의해 숨김 처리되어 아고라에 표시되지 않아요. 공개 설정을 수정할 수는 없지만 언제든 철회할 수 있어요.
        </p>
      ) : (
        <>
          <fieldset className="mt-5">
            <legend className="text-sm font-medium">공개 이름</legend>
            <div className="mt-3 flex flex-wrap gap-3">
              <label className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm">
                <input
                  checked={isAnonymous}
                  onChange={() => {
                    setIsAnonymous(true);
                    setConfirmedNoPersonalInfo(false);
                  }}
                  name="agora-author"
                  type="radio"
                />
                익명으로
              </label>
              <label className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm">
                <input
                  checked={!isAnonymous}
                  onChange={() => {
                    setIsAnonymous(false);
                    setConfirmedNoPersonalInfo(false);
                  }}
                  name="agora-author"
                  type="radio"
                />
                닉네임으로
              </label>
            </div>
            {!isAnonymous ? (
              <input
                className="mt-3 min-h-11 w-full rounded-xl border border-[#D9DFD2] bg-white px-4 text-sm outline-none focus:border-[#687A67]"
                maxLength={40}
                onChange={(event) => {
                  setAuthorName(event.target.value);
                  setConfirmedNoPersonalInfo(false);
                }}
                placeholder="아고라에 표시할 닉네임"
                value={authorName}
              />
            ) : null}
          </fieldset>

          <label className="mt-5 flex items-start gap-3 rounded-xl bg-white p-4 text-sm leading-6">
            <input
              checked={shareReason}
              className="mt-1"
              onChange={(event) => {
                setShareReason(event.target.checked);
                setConfirmedNoPersonalInfo(false);
              }}
              type="checkbox"
            />
            <span>
              내가 직접 선택한 판단 근거도 함께 공개할게요.
              <span className="mt-1 block text-xs text-[#85867E]">
                체크하지 않으면 근거는 공개되지 않아요.
              </span>
            </span>
          </label>
          {shareReason ? (
            <textarea
              className="mt-3 min-h-24 w-full rounded-xl border border-[#D9DFD2] bg-white p-4 text-sm leading-6 outline-none focus:border-[#687A67]"
              maxLength={500}
              onChange={(event) => {
                setPublicReason(event.target.value);
                setConfirmedNoPersonalInfo(false);
              }}
              placeholder="함께 공개할 판단 근거를 직접 적어 주세요."
              value={publicReason}
            />
          ) : null}

          <div className="mt-5 rounded-2xl border border-[#E1E3D8] bg-white p-4">
            <p className="text-xs font-medium text-[#687A67]">공개될 내용 미리보기</p>
            <p className="mt-3 text-xs text-[#85867E]">
              {isAnonymous ? "익명" : authorName.trim() || "닉네임"}
            </p>
            <p className="mt-1 text-sm font-medium">{questionTitle}</p>
            <p className="mt-1 text-xs leading-5 text-[#77796F]">{questionText}</p>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#35433A]">
              {finalStatement}
            </p>
            {shareReason ? (
              <p className="mt-3 whitespace-pre-wrap border-t border-[#EEECE5] pt-3 text-sm leading-6 text-[#687168]">
                {publicReason.trim() || "함께 공개할 판단 근거를 입력해 주세요."}
              </p>
            ) : null}
            <p className="mt-3 text-xs text-[#85867E]">관련 비석도 함께 표시됩니다.</p>
          </div>

          <label className="mt-4 flex items-start gap-3 text-sm leading-6">
            <input
              checked={confirmedNoPersonalInfo}
              className="mt-1"
              onChange={(event) => setConfirmedNoPersonalInfo(event.target.checked)}
              type="checkbox"
            />
            <span>
              공개 미리보기에 주소, 연락처, 계정 정보 등 개인정보가 포함되지 않은 것을 확인했어요.
            </span>
          </label>
        </>
      )}

      {error ? (
        <p className="mt-4 text-sm text-[#9A5E4E]" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="mt-4 text-sm text-[#536650]" role="status">
          {notice}
        </p>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-3">
        {!post?.isHidden ? (
          <button
            className="min-h-11 rounded-full bg-[#35483E] px-5 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              isSaving ||
              !confirmedNoPersonalInfo ||
              !finalStatement.trim() ||
              (!isAnonymous && !authorName.trim()) ||
              (shareReason && !publicReason.trim())
            }
            onClick={() => void savePublication()}
            type="button"
          >
            {isSaving
              ? "저장 중..."
              : post
                ? "공개 설정 저장"
                : "미리보기 내용으로 공유"}
          </button>
        ) : null}
        {post && !confirmRevocation ? (
          <button
            className="min-h-11 rounded-full border border-[#C7C4B8] px-5 text-sm text-[#687168]"
            onClick={() => setConfirmRevocation(true)}
            type="button"
          >
            공개 철회
          </button>
        ) : null}
        {post && confirmRevocation ? (
          <>
            <button
              className="min-h-11 rounded-full bg-[#9A5E4E] px-5 text-sm text-white disabled:opacity-50"
              disabled={isRevoking}
              onClick={() => void revokePublication()}
              type="button"
            >
              {isRevoking ? "철회 중..." : "게시물 삭제 확인"}
            </button>
            <button
              className="min-h-11 rounded-full border border-[#C7C4B8] px-5 text-sm"
              onClick={() => setConfirmRevocation(false)}
              type="button"
            >
              취소
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}
