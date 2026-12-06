"use client";
import { useEffect, useState } from "react";

export function DemoDayControl() {
  const [clock, setClock] = useState<{ serviceDate: string; offsetDays: number } | null>(null);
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
      if (!response.ok) throw new Error("시연 날짜를 변경하지 못했어요.");
      window.location.assign(offsetDays === 1 ? "/eponymoi" : "/");
    } catch (err) { setError(err instanceof Error ? err.message : "시연 날짜 변경 오류"); }
    finally { setBusy(false); }
  }
  if (!clock) return null;
  return (
    <section className="mx-auto max-w-xl p-5 text-sm">
      <p>시연 전용 날짜 · {clock.serviceDate}</p>
      <div className="mt-2 flex gap-3">
        <button type="button" disabled={busy || clock.offsetDays === 1} onClick={() => void shift(1)} className="rounded-full border px-4 py-2">다음 날로 시연</button>
        <button type="button" disabled={busy} onClick={() => void shift(0)} className="rounded-full border px-4 py-2">실제 날짜로 돌아가기</button>
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
