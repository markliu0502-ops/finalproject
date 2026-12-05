"use client";

import { useState } from "react";
import { AgoraFeed } from "@/components/agora-feed";
import { DiscussionHistory } from "@/components/discussion-history";

type Tab = "mine" | "agora";

export function HistoryTabs() {
  const [activeTab, setActiveTab] = useState<Tab>("mine");

  return (
    <div className="mt-8">
      <div
        aria-label="히스토리 탭"
        className="inline-flex rounded-full border border-[#E2DFD4] bg-[#FBFAF6] p-1"
        role="tablist"
      >
        <button
          aria-controls="my-history-panel"
          aria-selected={activeTab === "mine"}
          className={`min-h-11 rounded-full px-5 text-sm transition-colors ${
            activeTab === "mine"
              ? "bg-[#35483E] text-white"
              : "text-[#687168] hover:text-[#35483E]"
          }`}
          id="my-history-tab"
          onClick={() => setActiveTab("mine")}
          role="tab"
          type="button"
        >
          나의 기록
        </button>
        <button
          aria-controls="agora-panel"
          aria-selected={activeTab === "agora"}
          className={`min-h-11 rounded-full px-5 text-sm transition-colors ${
            activeTab === "agora"
              ? "bg-[#35483E] text-white"
              : "text-[#687168] hover:text-[#35483E]"
          }`}
          id="agora-tab"
          onClick={() => setActiveTab("agora")}
          role="tab"
          type="button"
        >
          아고라
        </button>
      </div>

      <div
        aria-labelledby="my-history-tab"
        className={activeTab === "mine" ? "block" : "hidden"}
        id="my-history-panel"
        role="tabpanel"
        tabIndex={0}
      >
        {activeTab === "mine" ? <DiscussionHistory /> : null}
      </div>
      <div
        aria-labelledby="agora-tab"
        className={activeTab === "agora" ? "block" : "hidden"}
        id="agora-panel"
        role="tabpanel"
        tabIndex={0}
      >
        {activeTab === "agora" ? <AgoraFeed /> : null}
      </div>
    </div>
  );
}
