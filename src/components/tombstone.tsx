"use client";

import { useState } from "react";

type TombstoneProps = {
  stoneId: string;
  createdAt: string;
  question: string;
  statement: string;
  animate?: boolean;
};

function getExcerpt(statement: string) {
  const firstSentence = statement.trim().split(/(?<=[.!?。！？])\s*/u)[0] ?? statement;
  return firstSentence.length > 120
    ? `${firstSentence.slice(0, 117).trimEnd()}…`
    : firstSentence;
}

function formatDiscussionDate(createdAt: string) {
  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "long",
    timeZone: "Asia/Seoul",
  }).format(new Date(createdAt));
}

export function Tombstone({
  stoneId,
  createdAt,
  question,
  statement,
  animate = false,
}: TombstoneProps) {
  const [showFullStatement, setShowFullStatement] = useState(false);
  const excerpt = getExcerpt(statement);
  const hasLongStatement = excerpt !== statement.trim();
  const stoneGradientId = `tombstone-stone-${stoneId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <div className="mx-auto w-full max-w-md">
      <article
        className={`relative mx-auto aspect-[0.82] w-full ${
          animate ? "tombstone-reveal" : ""
        }`}
      >
        <svg
          aria-hidden="true"
          className="absolute inset-0 size-full drop-shadow-[0_16px_22px_rgba(74,62,47,0.16)]"
          fill="none"
          viewBox="0 0 440 540"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id={stoneGradientId} x1="86" x2="351" y1="62" y2="499">
              <stop stopColor="#F2E8D8" />
              <stop offset="1" stopColor="#D6C6AC" />
            </linearGradient>
          </defs>
          <path
            d="M70 507h300v19H70z"
            fill="#C5B397"
            stroke="#AFA087"
            strokeWidth="2"
          />
          <path
            d="M86 507V180a134 134 0 0 1 268 0v327H86Z"
            fill={`url(#${stoneGradientId})`}
            stroke="#AFA087"
            strokeWidth="3"
          />
          <path
            d="M105 489V181a115 115 0 0 1 230 0v308"
            stroke="#C1B194"
            strokeWidth="2"
          />
          <path d="M127 215h186M127 475h186" stroke="#BDAE94" strokeWidth="1.5" />
          <path
            d="M163 181c0-25 25-42 57-42s57 17 57 42"
            stroke="#BDAE94"
            strokeLinecap="round"
            strokeWidth="2"
          />
          <path
            d="M192 166v-12m28 12v-17m28 17v-12"
            stroke="#BDAE94"
            strokeLinecap="round"
            strokeWidth="2"
          />
        </svg>

        <div className="absolute inset-x-[23%] bottom-[15%] top-[25%] flex flex-col items-center text-center text-[#665B49]">
          <p className="text-[9px] font-medium tracking-[0.13em] sm:text-[10px]">
            INSCRIPTION · {stoneId.slice(0, 8).toUpperCase()}
          </p>
          <p className="mt-1 text-[9px] text-[#80735F] sm:text-[10px]">
            {formatDiscussionDate(createdAt)}
          </p>
          <p className="mt-4 line-clamp-2 text-[10px] font-medium leading-4 sm:text-xs">
            {question}
          </p>
          <div className="my-3 h-px w-8 bg-[#BDAE94]" />
          <p
            className={`text-xs font-medium leading-5 sm:text-sm sm:leading-6 ${
              animate ? "tombstone-engraving" : ""
            }`}
          >
            {getExcerpt(statement)}
          </p>
          {hasLongStatement ? (
            <button
              aria-expanded={showFullStatement}
              className="mt-auto rounded-full px-2 py-1 text-[9px] underline decoration-[#9C8D74] underline-offset-2 hover:text-[#35483E] sm:text-[10px]"
              onClick={() => setShowFullStatement((shown) => !shown)}
              type="button"
            >
              {showFullStatement ? "전체 문장 접기" : "전체 문장 보기"}
            </button>
          ) : null}
        </div>
      </article>

      {showFullStatement ? (
        <p className="mt-3 whitespace-pre-wrap rounded-xl border border-[#D8CBB7] bg-[#F2E8D8] p-4 text-sm leading-6 text-[#665B49]">
          {statement}
        </p>
      ) : null}

      {animate ? (
        <p
          aria-live="polite"
          className="brick-award mt-4 rounded-full bg-[#E9DDC9] px-4 py-3 text-center text-sm font-medium text-[#536650]"
          role="status"
        >
          새로운 사유의 벽돌을 얻었어요.
        </p>
      ) : null}
    </div>
  );
}
