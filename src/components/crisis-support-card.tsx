"use client";
import Link from "next/link";
import { crisisSupportText } from "@/lib/llm/safety";

export function CrisisSupportCard({ onResume }: { onResume?: () => void } = {}) {
  return (
    <section role="alert" className="mx-auto max-w-3xl rounded-2xl border border-[#BDAE94] bg-[#FBFAF6] p-6">
      <h1 className="text-lg font-medium">지금은 네 안전이 먼저야</h1>
      <p className="mt-3 leading-7">{crisisSupportText}</p>
      <a className="mt-4 block font-medium underline" href="tel:109">자살예방상담전화 109</a>
      {onResume && <button className="mt-4 block underline" type="button" onClick={() => { if (window.confirm("지금 안전한 상태이고 철학 토론을 이어가고 싶나요? 위험하거나 불안하면 도움을 먼저 요청해 주세요.")) onResume(); }}>지금 안전해요 · 토론 이어가기</button>}
      <Link className="mt-4 block underline" href="/">대화 멈추고 홈으로</Link>
    </section>
  );
}
