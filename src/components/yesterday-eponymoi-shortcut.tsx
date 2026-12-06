"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type NotificationData = {
  question: {
    id: string;
    title: string;
    notificationText: string;
    publicationDate: string;
  } | null;
  isAuthenticated: boolean;
  destination: string;
};

function isNotificationData(value: unknown): value is NotificationData {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const question = candidate.question;
  return (
    typeof candidate.destination === "string" &&
    typeof candidate.isAuthenticated === "boolean" &&
    (question === null ||
      (typeof question === "object" &&
        "id" in question &&
        typeof question.id === "string" &&
        "title" in question &&
        typeof question.title === "string" &&
        "notificationText" in question &&
        typeof question.notificationText === "string" &&
        "publicationDate" in question &&
        typeof question.publicationDate === "string"))
  );
}

export function YesterdayEponymoiShortcut() {
  const [data, setData] = useState<NotificationData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadNotificationCopy() {
      try {
        const response = await fetch("/api/eponymoi/notification", {
          cache: "no-store",
        });
        if (response.status === 401) {
          if (active) setData({ question: null, isAuthenticated: false, destination: "/eponymoi" });
          return;
        }
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          const message =
            payload &&
            typeof payload === "object" &&
            "error" in payload &&
            typeof payload.error === "string"
              ? payload.error
              : "어제 질문 안내를 불러오지 못했습니다.";
          throw new Error(message);
        }
        if (!isNotificationData(payload)) {
          throw new Error("어제 질문 안내 응답을 확인할 수 없습니다.");
        }
        if (active) {
          setData(payload);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "어제 질문 안내를 불러오지 못했습니다.",
          );
        }
      }
    }

    void loadNotificationCopy();
    return () => {
      active = false;
    };
  }, []);

  const feedPath = data?.destination ?? "/eponymoi";
  const href = data && !data.isAuthenticated
    ? `/login?next=${encodeURIComponent(feedPath)}`
    : feedPath;

  return (
    <div>
      <Link
        aria-label={
          data?.question
            ? `어제 질문: ${data.question.notificationText} 에포니모이에서 다른 사람들 답 보기`
            : "어제 토론 마무리하기"
        }
        className="group flex min-h-24 items-center justify-between rounded-2xl bg-[#35483E] px-5 py-4 text-[#F7F5EF] shadow-[0_12px_30px_-20px_rgba(39,57,46,0.65)] transition hover:-translate-y-0.5 hover:bg-[#2C3D33] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#35483E]"
        href={href}
      >
        <span className="min-w-0">
          <span className="block text-[11px] tracking-wide text-[#C6D0C5]">
            어제의 사유
          </span>
          <span className="mt-2 block text-sm font-medium">
            어제 토론 마무리하기
          </span>
          {data?.question ? (
            <span className="mt-2 block text-xs leading-5 text-[#DFE4DA]">
              {data.question.notificationText}
            </span>
          ) : null}
        </span>
        <span
          aria-hidden="true"
          className="ml-3 shrink-0 text-xl text-[#E4CFA4] transition-transform group-hover:translate-x-1"
        >
          →
        </span>
      </Link>
      {error ? (
        <p className="mt-2 text-xs text-[#9A5E4E]" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
