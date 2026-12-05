"use client";

import Link from "next/link";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { AiCompanion } from "@/components/ai-companion";

type Message = {
  id: string;
  chat_session_id: string;
  role: "user" | "assistant";
  content: string;
  client_message_id: string | null;
  reply_to_message_id: string | null;
  created_at: string;
};

type RetryMessage = {
  clientMessageId: string;
  content: string;
};

type ApiError = {
  error?: string;
  code?: string;
};

type DiscussionDetails = {
  question: {
    scenario: string;
    question_text: string;
    publication_date: string;
  };
  options: { id: string; option_text: string; display_order: number }[];
  result: {
    provisional_option_id: string | null;
    provisional_reason: string | null;
    public_statement: string | null;
    statistics_consent: boolean;
    publication_consent: boolean;
  } | null;
};

const counterargumentRequestText =
  "다른 상황에서도 내 판단 기준을 살펴보고 싶어요.";

function messageForError(code?: string, fallback?: string) {
  switch (code) {
    case "UNAUTHENTICATED":
      return "대화를 저장하려면 먼저 로그인해 주세요.";
    case "SUPABASE_NOT_CONFIGURED":
      return "Supabase 서버 설정이 필요합니다. 환경변수를 확인해 주세요.";
    case "LLM_NOT_CONFIGURED":
      return "AI 연결 설정이 아직 준비되지 않았어요. 잠시 후 다시 시도해 주세요.";
    case "LLM_QUOTA_EXCEEDED":
      return "AI 사용 한도가 모두 사용되었어요. 잠시 후 다시 시도해 주세요.";
    case "LLM_RATE_LIMITED":
      return "AI 요청이 잠시 몰리고 있어요. 잠시 후 다시 시도해 주세요.";
    case "LLM_TIMEOUT":
      return "응답 시간이 길어지고 있어요. 다시 시도해 주세요.";
    case "LLM_UNAVAILABLE":
      return "AI와 연결하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.";
    case "MESSAGE_TOO_LONG":
      return "메시지는 2,000자 이내로 입력해 주세요.";
    case "DUPLICATE_MESSAGE":
      return "같은 메시지가 이미 전송 중이에요. 잠시 후 다시 확인해 주세요.";
    default:
      return fallback || "요청을 처리하지 못했어요. 다시 시도해 주세요.";
  }
}

async function getApiError(response: Response) {
  let payload: ApiError = {};
  try {
    payload = (await response.json()) as ApiError;
  } catch {
    payload = {};
  }
  return messageForError(payload.code, payload.error);
}

export function ChatInterface() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [discussionSessionId, setDiscussionSessionId] = useState<string | null>(
    null,
  );
  const [counterargumentRequestId, setCounterargumentRequestId] = useState<
    string | null
  >(null);
  const [discussionDetails, setDiscussionDetails] =
    useState<DiscussionDetails | null>(null);
  const [selectedProvisionalOptionId, setSelectedProvisionalOptionId] =
    useState("");
  const [provisionalReason, setProvisionalReason] = useState("");
  const [publicStatement, setPublicStatement] = useState("");
  const [statisticsConsent, setStatisticsConsent] = useState(false);
  const [publicationConsent, setPublicationConsent] = useState(false);
  const [isSavingProvisional, setIsSavingProvisional] = useState(false);
  const [isGeneratingStatement, setIsGeneratingStatement] = useState(false);
  const [provisionalSaved, setProvisionalSaved] = useState(false);
  const [discussionError, setDiscussionError] = useState<string | null>(null);
  const [statementError, setStatementError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [retryMessage, setRetryMessage] = useState<RetryMessage | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;

    async function loadConversation() {
      try {
        const requestedDiscussionSessionId = new URLSearchParams(
          window.location.search,
        ).get("discussionSessionId");
        setDiscussionSessionId(requestedDiscussionSessionId);

        const sessionResponse = await fetch("/api/chat/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            discussionSessionId: requestedDiscussionSessionId,
          }),
        });
        if (!sessionResponse.ok) {
          throw new Error(await getApiError(sessionResponse));
        }

        const sessionPayload = (await sessionResponse.json()) as {
          sessionId: string;
        };
        if (!active) {
          return;
        }
        setSessionId(sessionPayload.sessionId);

        const historyResponse = await fetch(
          `/api/chat/messages?sessionId=${encodeURIComponent(sessionPayload.sessionId)}`,
        );
        if (!historyResponse.ok) {
          throw new Error(await getApiError(historyResponse));
        }

        const historyPayload = (await historyResponse.json()) as {
          messages: Message[];
        };
        if (!active) {
          return;
        }

        setMessages(historyPayload.messages);
        const repliedTo = new Set(
          historyPayload.messages
            .map((item) => item.reply_to_message_id)
            .filter((id): id is string => id !== null),
        );
        const pending = [...historyPayload.messages]
          .reverse()
          .find(
            (item) =>
              item.role === "user" &&
              item.client_message_id !== null &&
              !repliedTo.has(item.id),
          );
        if (pending?.client_message_id) {
          setRetryMessage({
            clientMessageId: pending.client_message_id,
            content: pending.content,
          });
          if (
            pending.content === counterargumentRequestText &&
            requestedDiscussionSessionId
          ) {
            setCounterargumentRequestId(pending.client_message_id);
          }
          setSendError("아직 답변이 저장되지 않은 메시지가 있어요.");
        }

        if (requestedDiscussionSessionId) {
          try {
            const detailsResponse = await fetch(
              `/api/discussions/session?discussionSessionId=${encodeURIComponent(requestedDiscussionSessionId)}`,
              { cache: "no-store" },
            );
            if (!detailsResponse.ok) {
              throw new Error(await getApiError(detailsResponse));
            }
            const details = (await detailsResponse.json()) as DiscussionDetails;
            if (!active) {
              return;
            }
            setDiscussionDetails(details);
            setSelectedProvisionalOptionId(
              details.result?.provisional_option_id ??
                details.options[0]?.id ??
                "",
            );
            setProvisionalReason(details.result?.provisional_reason ?? "");
            setPublicStatement(details.result?.public_statement ?? "");
            setStatisticsConsent(details.result?.statistics_consent ?? false);
            setPublicationConsent(details.result?.publication_consent ?? false);
            setProvisionalSaved(Boolean(details.result?.provisional_option_id));
          } catch (error) {
            if (active) {
              setDiscussionError(
                error instanceof TypeError
                  ? "토론 내용을 불러오지 못했습니다. 네트워크를 확인해 주세요."
                  : error instanceof Error
                    ? error.message
                    : "토론 내용을 불러오지 못했습니다.",
              );
            }
          }
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof TypeError
              ? "네트워크 연결을 확인하고 다시 시도해 주세요."
              : error instanceof Error
                ? error.message
                : "대화를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadConversation();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  async function sendMessage(content: string, clientMessageId: string) {
    if (!sessionId || isSending) {
      return;
    }

    setSendError(null);
    setIsSending(true);

    setMessages((current) => {
      if (current.some((item) => item.client_message_id === clientMessageId)) {
        return current;
      }
      return [
        ...current,
        {
          id: `pending-${clientMessageId}`,
          chat_session_id: sessionId,
          role: "user",
          content,
          client_message_id: clientMessageId,
          reply_to_message_id: null,
          created_at: new Date().toISOString(),
        },
      ];
    });

    try {
      const response = await fetch("/api/chat/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: content, clientMessageId }),
      });

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const payload = (await response.json()) as {
        userMessage: Message;
        assistantMessage: Message;
      };
      setMessages((current) => [
        ...current.filter(
          (item) => item.client_message_id !== clientMessageId,
        ),
        payload.userMessage,
        payload.assistantMessage,
      ]);
      setRetryMessage(null);
      setDraft("");
    } catch (error) {
      setRetryMessage({ clientMessageId, content });
      setSendError(
        error instanceof TypeError
          ? "네트워크 연결을 확인하고 같은 메시지를 다시 보내 주세요."
          : error instanceof Error
            ? error.message
            : "메시지를 보내지 못했어요. 다시 시도해 주세요.",
      );
    } finally {
      setIsSending(false);
    }
  }

  async function requestCounterargument(retryId?: string) {
    if (!discussionSessionId || isSending) {
      return;
    }

    const clientMessageId =
      retryId ?? counterargumentRequestId ?? crypto.randomUUID();
    setCounterargumentRequestId(clientMessageId);
    setSendError(null);
    setIsSending(true);

    try {
      const response = await fetch("/api/agents/counterargument", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ discussionSessionId, clientMessageId }),
      });

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const payload = (await response.json()) as {
        userMessage: Message;
        assistantMessage: Message;
      };
      setMessages((current) => [
        ...current.filter(
          (item) => item.client_message_id !== clientMessageId,
        ),
        payload.userMessage,
        payload.assistantMessage,
      ]);
      setRetryMessage(null);
      setCounterargumentRequestId(null);
    } catch (error) {
      setRetryMessage({
        clientMessageId,
        content: counterargumentRequestText,
      });
      setSendError(
        error instanceof TypeError
          ? "네트워크 연결을 확인하고 같은 질문을 다시 요청해 주세요."
          : error instanceof Error
            ? error.message
            : "다른 상황에서 생각을 살펴보지 못했어요. 다시 시도해 주세요.",
      );
    } finally {
      setIsSending(false);
    }
  }

  async function saveProvisionalAnswer() {
    if (!discussionSessionId || !selectedProvisionalOptionId || isSavingProvisional) {
      return;
    }

    setDiscussionError(null);
    setIsSavingProvisional(true);
    try {
      const response = await fetch("/api/discussions/provisional", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discussionSessionId,
          optionId: selectedProvisionalOptionId,
          reason: provisionalReason,
          publicStatement: publicationConsent ? publicStatement : null,
          statisticsConsent,
          publicationConsent,
        }),
      });

      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      setProvisionalSaved(true);
    } catch (error) {
      setDiscussionError(
        error instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 저장해 주세요."
          : error instanceof Error
            ? error.message
            : "잠정 입장을 저장하지 못했습니다.",
      );
    } finally {
      setIsSavingProvisional(false);
    }
  }

  async function generatePublicStatement() {
    if (
      !discussionSessionId ||
      !selectedProvisionalOptionId ||
      !provisionalReason.trim() ||
      isGeneratingStatement
    ) {
      setStatementError("잠정 선택과 판단 근거를 먼저 입력해 주세요.");
      return;
    }

    setStatementError(null);
    setIsGeneratingStatement(true);
    try {
      const response = await fetch("/api/agents/public-statement", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          discussionSessionId,
          optionId: selectedProvisionalOptionId,
          reason: provisionalReason,
        }),
      });
      if (!response.ok) {
        throw new Error(await getApiError(response));
      }

      const payload = (await response.json()) as { statement: string };
      setPublicStatement(payload.statement);
      setProvisionalSaved(false);
    } catch (error) {
      setStatementError(
        error instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : error instanceof Error
            ? error.message
            : "공개 문장 초안을 만들지 못했습니다.",
      );
    } finally {
      setIsGeneratingStatement(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();

    if (!content) {
      setSendError("메시지를 입력해 주세요.");
      return;
    }
    if (content.length > 2000) {
      setSendError("메시지는 2,000자 이내로 입력해 주세요.");
      return;
    }
    if (retryMessage) {
      setSendError("먼저 답변을 받지 못한 메시지를 다시 보내 주세요.");
      return;
    }

    void sendMessage(content, crypto.randomUUID());
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  const composerDisabled =
    isLoading || !sessionId || isSending || retryMessage !== null || !!loadError;

  return (
    <main className="min-h-screen bg-[#F7F5EF] text-[#28352D]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 sm:px-10">
        <Link aria-label="필로소테라피 홈" className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#35483E] text-sm text-[#F7F5EF]">
            필
          </span>
          <span className="text-sm font-semibold tracking-[0.12em]">
            필로소테라피
          </span>
        </Link>
        <nav className="flex items-center gap-4">
          <Link
            className="text-sm text-[#687A67] hover:text-[#35483E]"
            href="/settings/preferences"
          >
            대화 설정
          </Link>
          <Link className="text-sm text-[#74776E] hover:text-[#35483E]" href="/">
            나가기
          </Link>
        </nav>
      </header>

      <section className="mx-auto flex min-h-[calc(100vh-88px)] max-w-3xl flex-col px-4 pb-6 sm:px-8">
        <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] px-4 py-3">
          <AiCompanion className="companion-idle size-12 shrink-0" />
          <div>
            <h1 className="text-sm font-medium">생각을 함께 들여다볼게요</h1>
            <p className="mt-1 text-xs text-[#85867E]">
              정답을 찾기보다, 당신의 이유를 궁금해하는 대화예요.
            </p>
          </div>
          <span className="ml-auto hidden rounded-full bg-[#F0EEE6] px-3 py-1 text-[11px] text-[#788B78] sm:inline-flex">
            AI 사유 동반자
          </span>
        </div>

        <div
          aria-label="대화 메시지"
          aria-live="polite"
          className="flex-1 space-y-5 overflow-y-auto rounded-[1.75rem] border border-[#E6E2D6] bg-[#FBFAF6] p-4 sm:p-7"
          role="log"
        >
          {isLoading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-[#85867E]">
              <span className="size-2 animate-pulse rounded-full bg-[#788B78]" />
              대화를 준비하고 있어요
            </div>
          ) : loadError ? (
            <div className="mx-auto max-w-md py-12 text-center" role="alert">
              <p className="text-base font-medium">{loadError}</p>
              <p className="mt-3 text-sm leading-6 text-[#85867E]">
                대화 기록을 저장하고 불러오려면 Supabase와 로그인이 필요합니다.
              </p>
              <Link
                className="mt-6 inline-flex rounded-full border border-[#D7D5CA] px-5 py-2.5 text-sm text-[#35483E] hover:bg-[#F0EEE6]"
                href="/"
              >
                홈으로 돌아가기
              </Link>
            </div>
          ) : (
            <>
              {messages.length === 0 && (
                <div className="flex items-start gap-3">
                  <AiCompanion className="mt-1 size-9 shrink-0" />
                  <p className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#F0EEE6] px-4 py-3 text-sm leading-7 text-[#4C554C]">
                    천천히 생각해도 괜찮아요. 지금 마음에 가장 먼저 떠오르는
                    생각은 무엇인가요?
                  </p>
                </div>
              )}
              {messages.map((message) => (
                <div
                  className={`flex items-end gap-3 ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                  key={message.id}
                >
                  {message.role === "assistant" && (
                    <AiCompanion className="mb-1 size-9 shrink-0" />
                  )}
                  <div className="max-w-[85%]">
                    <p
                      className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-7 ${
                        message.role === "user"
                          ? "rounded-br-sm bg-[#35483E] text-[#F7F5EF]"
                          : "rounded-bl-sm bg-[#F0EEE6] text-[#4C554C]"
                      }`}
                    >
                      {message.content}
                    </p>
                    {retryMessage?.clientMessageId ===
                      message.client_message_id && (
                      <button
                        className="mt-2 text-xs font-medium text-[#687A67] underline decoration-[#B8C0B2] underline-offset-4 hover:text-[#35483E] disabled:opacity-50"
                        disabled={isSending}
                        onClick={() =>
                          message.content === counterargumentRequestText &&
                          discussionSessionId
                            ? void requestCounterargument(
                                retryMessage.clientMessageId,
                              )
                            : void sendMessage(
                                retryMessage.content,
                                retryMessage.clientMessageId,
                              )
                        }
                        type="button"
                      >
                        {isSending
                          ? "응답을 기다리는 중…"
                          : message.content === counterargumentRequestText &&
                              discussionSessionId
                            ? "다른 상황 질문 다시 받기"
                            : "이 메시지 다시 보내기"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {isSending && (
                <div
                  aria-label="AI 응답 생성 중"
                  className="flex items-end gap-3"
                  role="status"
                >
                  <AiCompanion className="mb-1 size-9 shrink-0" />
                  <div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-[#F0EEE6] px-5 py-4">
                    <span className="size-1.5 animate-bounce rounded-full bg-[#788B78]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-[#788B78] [animation-delay:120ms]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-[#788B78] [animation-delay:240ms]" />
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {!loadError && sendError && (
          <p className="mt-3 text-sm text-[#9A5E4E]" role="alert">
            {sendError}
          </p>
        )}

        {!loadError && discussionSessionId && (
          <button
            className="mt-3 self-start rounded-full border border-[#D7D5CA] px-4 py-2 text-xs font-medium text-[#687A67] transition hover:bg-[#EFEEE5] disabled:cursor-not-allowed disabled:opacity-50"
            disabled={isLoading || isSending || !sessionId}
            onClick={() => void requestCounterargument()}
            type="button"
          >
            다른 상황에서도 내 판단 살펴보기
          </button>
        )}

        {!loadError && discussionSessionId && (
          <section className="mt-4 rounded-2xl border border-[#E6E2D6] bg-[#FBFAF6] p-5">
            <h2 className="text-sm font-medium">내일 광장에 올라갈 내 한 줄</h2>
            <p className="mt-2 text-xs leading-6 text-[#85867E]">
              대화와 잠정 판단 근거를 바탕으로 AI가 한 문장 초안을 만들어요.
              초안은 확인 없이 공개되지 않으며, 두 동의 항목은 서로 독립적입니다.
            </p>
            {discussionDetails ? (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {discussionDetails.options.map((option) => (
                    <button
                      aria-pressed={selectedProvisionalOptionId === option.id}
                      className={`rounded-full border px-3 py-2 text-xs transition ${
                        selectedProvisionalOptionId === option.id
                          ? "border-[#657A67] bg-[#EAEDE5] text-[#35483E]"
                          : "border-[#E4E1D7] text-[#77796F] hover:border-[#AFB8A9]"
                      }`}
                      key={option.id}
                      onClick={() => {
                        setSelectedProvisionalOptionId(option.id);
                        setProvisionalSaved(false);
                      }}
                      type="button"
                    >
                      {option.option_text}
                    </button>
                  ))}
                </div>
                <label className="mt-4 block text-xs font-medium" htmlFor="provisional-reason">
                  지금 이 선택을 한 이유
                </label>
                <textarea
                  className="mt-2 min-h-20 w-full resize-y rounded-xl border border-[#E4E1D7] bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-[#899984]"
                  id="provisional-reason"
                  maxLength={2000}
                  onChange={(event) => {
                    setProvisionalReason(event.target.value);
                    setProvisionalSaved(false);
                  }}
                  placeholder="처음 생각과 달라졌다면 무엇이 영향을 주었나요?"
                  value={provisionalReason}
                />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <label className="flex items-start gap-2 text-xs leading-5 text-[#77796F]">
                    <input
                      checked={statisticsConsent}
                      className="mt-1 accent-[#35483E]"
                      onChange={(event) => {
                        setStatisticsConsent(event.target.checked);
                        setProvisionalSaved(false);
                      }}
                      type="checkbox"
                    />
                    익명 통계에 참여하기
                  </label>
                  <label className="flex items-start gap-2 text-xs leading-5 text-[#77796F]">
                    <input
                      checked={publicationConsent}
                      className="mt-1 accent-[#35483E]"
                      onChange={(event) => {
                        setPublicationConsent(event.target.checked);
                        setProvisionalSaved(false);
                      }}
                      type="checkbox"
                    />
                    이 문장을 광장에 공개하기
                  </label>
                </div>
                <label className="mt-4 block text-xs font-medium" htmlFor="public-statement">
                  한 줄 초안 · 직접 수정할 수 있어요
                </label>
                <textarea
                  className="mt-2 min-h-20 w-full resize-y rounded-xl border border-[#E4E1D7] bg-white px-3 py-2 text-sm leading-6 outline-none focus:border-[#899984]"
                  id="public-statement"
                  maxLength={300}
                  onChange={(event) => {
                    setPublicStatement(event.target.value);
                    setProvisionalSaved(false);
                  }}
                  placeholder="AI 초안을 받아 직접 다듬거나, 처음부터 작성해 주세요."
                  value={publicStatement}
                />
                <button
                  className="mt-3 min-h-10 rounded-full border border-[#D7D5CA] px-4 text-xs font-medium text-[#687A67] transition hover:bg-[#F0EEE6] disabled:opacity-50"
                  disabled={isGeneratingStatement}
                  onClick={() => void generatePublicStatement()}
                  type="button"
                >
                  {isGeneratingStatement ? "대화에서 핵심을 찾는 중…" : "AI 초안 받기"}
                </button>
                {statementError ? (
                  <p className="mt-2 text-xs text-[#9A5E4E]" role="alert">
                    {statementError}
                  </p>
                ) : null}
                <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-[#77796F]">
                  <span>
                    이 초안은 아직 나만 볼 수 있어요. 공개에 동의하면 다른 사람에게
                    표시될 문장을 아래에서 미리 확인할 수 있습니다.
                  </span>
                </label>
                {publicationConsent && (
                  <p className="mt-3 rounded-xl bg-[#F0F2EA] p-4 text-sm leading-6 text-[#35433A]">
                    공개될 문장 미리보기: {publicStatement.trim() || "한 줄을 입력해 주세요."}
                  </p>
                )}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    className="min-h-10 rounded-full bg-[#35483E] px-4 text-xs font-medium text-[#F7F5EF] transition hover:bg-[#2C3D33] disabled:cursor-not-allowed disabled:opacity-50"
                    disabled={isSavingProvisional}
                    onClick={() => void saveProvisionalAnswer()}
                    type="button"
                  >
                    {isSavingProvisional ? "저장하는 중…" : "잠정 입장 저장"}
                  </button>
                  {provisionalSaved && (
                    <div className="text-xs leading-6 text-[#687A67]" role="status">
                      <p>
                        오늘 너의 생각을 기록했어. 내일은 같은 질문에 다른 사람들이 어떤
                        이유로 답했는지 함께 살펴보자.
                      </p>
                      <p className="mt-1">
                        {publicationConsent
                          ? "동의한 한 줄은 다음 날 공개됩니다."
                          : "공개 동의와 관계없이 토론은 계속할 수 있어요."}
                      </p>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <p className="mt-4 text-xs text-[#9A5E4E]" role="alert">
                {discussionError ?? "토론 내용을 불러오는 중입니다."}
              </p>
            )}
            {discussionError && discussionDetails && (
              <p className="mt-3 text-xs text-[#9A5E4E]" role="alert">
                {discussionError}
              </p>
            )}
          </section>
        )}

        <form
          className="mt-4 rounded-2xl border border-[#E2DFD4] bg-[#FBFAF6] p-3 shadow-[0_8px_24px_-20px_rgba(39,57,46,0.5)]"
          onSubmit={handleSubmit}
        >
          <label className="sr-only" htmlFor="chat-message">
            메시지 입력
          </label>
          <textarea
            className="max-h-36 min-h-14 w-full resize-y bg-transparent px-2 py-2 text-sm leading-6 outline-none placeholder:text-[#A2A197] disabled:cursor-not-allowed"
            disabled={composerDisabled}
            id="chat-message"
            maxLength={2000}
            onChange={(event) => {
              setDraft(event.target.value);
              if (sendError && !retryMessage) {
                setSendError(null);
              }
            }}
            onKeyDown={handleComposerKeyDown}
            placeholder={
              retryMessage
                ? "먼저 실패한 메시지를 다시 보내 주세요"
                : "지금 떠오르는 생각을 적어보세요…"
            }
            value={draft}
          />
          <div className="flex items-center justify-between border-t border-[#EEECE4] px-2 pt-2">
            <span className="text-[11px] text-[#A2A197]">
              Enter 전송 · Shift + Enter 줄 바꿈 · {draft.length}/2,000
            </span>
            <button
              className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#35483E] px-4 text-sm font-medium text-[#F7F5EF] transition hover:bg-[#2C3D33] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35483E] disabled:cursor-not-allowed disabled:opacity-40"
              disabled={
                composerDisabled || !draft.trim() || draft.length > 2000
              }
              type="submit"
            >
              {isSending ? "생각 중" : "보내기"}
              <span aria-hidden="true">↑</span>
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}
