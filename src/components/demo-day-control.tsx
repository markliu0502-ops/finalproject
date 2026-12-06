"use client";
import { classroomQuestions } from "@/lib/classroom";
import { useEffect, useState } from "react";

export function DemoDayControl() {
  const [clock, setClock] = useState<{ serviceDate: string; offsetDays: number; classroom?: boolean } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    fetch("/api/dev/clock", { cache: "no-store" }).then(async (response) => {
      if (response.ok && active) setClock(await response.json());
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  async function shift(offsetDays: number) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/dev/clock", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ offsetDays }),
      });
      if (!response.ok) { const payload = await response.json(); throw new Error(payload.error ?? "시연 날짜를 변경하지 못했어요."); }
      window.location.assign("/");
    } catch (err) { setError(err instanceof Error ? err.message : "시연 날짜 변경 오류"); }
    finally { setBusy(false); }
  }
  if (!clock) return null;
  return (
    <section className="mx-auto max-w-xl p-5 text-sm">
      <p>{clock.classroom ? `체험 ${clock.offsetDays + 1}일차` : `시연 전용 날짜 · ${clock.serviceDate}`}</p>
      {clock.classroom && <p className="mt-2 font-medium">{classroomQuestions[clock.offsetDays]?.title ?? "마지막 토론 마무리"}</p>}
      <div className="mt-2 flex gap-3">
        <button type="button" disabled={busy || clock.offsetDays >= (clock.classroom ? 3 : 1)} onClick={() => void shift(clock.offsetDays + 1)} className="rounded-full border px-4 py-2">체험용 · 다음 날로</button>
        <button type="button" disabled={busy} onClick={() => { if (!clock.classroom || window.confirm("내 체험용 토론과 벽돌만 삭제하고 1일차로 돌아갈까요?")) void shift(0); }} className="rounded-full border px-4 py-2">{clock.classroom ? "체험 초기화" : "실제 날짜로 돌아가기"}</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
