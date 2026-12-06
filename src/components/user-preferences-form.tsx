"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ageGroups,
  conversationLengths,
  conversationTones,
  counterargumentStrengths,
  defaultUserPreferenceValues,
  interestAreas,
  occupationStatuses,
  philosophyLevels,
  questionDifficulties,
  type UserPreferenceValues,
} from "@/lib/preferences";

type PreferenceOption = { value: string; label: string };
type PreferenceResponse = {
  preferences: UserPreferenceValues;
  saved: boolean;
  error?: string;
};

function optionValue<const T extends readonly PreferenceOption[]>(
  options: T,
  value: string,
): T[number]["value"] | null {
  return options.find((option) => option.value === value)?.value ?? null;
}

function SelectField<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
  optional = false,
}: {
  id: string;
  label: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (value: T | null) => void;
  optional?: boolean;
}) {
  return (
    <label className="block text-sm font-medium" htmlFor={id}>
      {label}
      {optional && <span className="ml-2 text-xs font-normal text-[#929187]">선택</span>}
      <select
        className="mt-2 min-h-12 w-full rounded-xl border border-[#E4E1D7] bg-[#FBFAF6] px-4 text-sm font-normal text-[#35483E] outline-none focus:border-[#899984] focus:ring-2 focus:ring-[#899984]/20"
        id={id}
        onChange={(event) => onChange(optionValue(options, event.target.value))}
        value={value ?? ""}
      >
        {optional && <option value="">선택하지 않음</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function UserPreferencesForm() {
  const [preferences, setPreferences] = useState<UserPreferenceValues>(
    defaultUserPreferenceValues,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadPreferences() {
      try {
        const response = await fetch("/api/preferences", { cache: "no-store" });
        const payload = (await response.json()) as PreferenceResponse;
        if (!response.ok) {
          throw new Error(payload.error ?? "사전 정보를 불러오지 못했습니다.");
        }
        if (active) {
          setPreferences(payload.preferences);
          setSaved(false);
        }
      } catch (loadError) {
        if (active) {
          setError(
            loadError instanceof TypeError
              ? "네트워크 연결을 확인하고 다시 시도해 주세요."
              : loadError instanceof Error
                ? loadError.message
                : "사전 정보를 불러오지 못했습니다.",
          );
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadPreferences();
    return () => {
      active = false;
    };
  }, []);

  function updatePreferences(update: Partial<UserPreferenceValues>) {
    setPreferences((current) => ({ ...current, ...update }));
    setSaved(false);
    setMessage(null);
    setError(null);
  }

  async function savePreferences() {
    setIsSaving(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/preferences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });
      const payload = (await response.json()) as PreferenceResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "사전 정보를 저장하지 못했습니다.");
      }
      setPreferences(payload.preferences);
      setSaved(true);
      setMessage("대화 설정을 저장했어요. 다음 AI 응답부터 반영됩니다.");
    } catch (saveError) {
      setError(
        saveError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 저장해 주세요."
          : saveError instanceof Error
            ? saveError.message
            : "사전 정보를 저장하지 못했습니다.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deletePreferences() {
    if (
      isDeleting ||
      !window.confirm("저장된 사전 정보를 삭제하고 기본 대화 설정으로 되돌릴까요?")
    ) {
      return;
    }

    setIsDeleting(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/preferences", { method: "DELETE" });
      const payload = (await response.json()) as PreferenceResponse;
      if (!response.ok) {
        throw new Error(payload.error ?? "사전 정보를 삭제하지 못했습니다.");
      }
      setPreferences(defaultUserPreferenceValues);
      setSaved(false);
      setMessage("저장된 사전 정보를 삭제하고 기본 설정으로 되돌렸어요.");
    } catch (deleteError) {
      setError(
        deleteError instanceof TypeError
          ? "네트워크 연결을 확인하고 다시 시도해 주세요."
          : deleteError instanceof Error
            ? deleteError.message
            : "사전 정보를 삭제하지 못했습니다.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const disabled = isLoading || isSaving || isDeleting;

  return (
    <main className="min-h-screen bg-[#F7F5EF] text-[#28352D]">
      <header className="mx-auto flex max-w-4xl items-center justify-between px-6 py-6 sm:px-10">
        <Link className="flex items-center gap-3" href="/">
          <span className="flex size-10 items-center justify-center rounded-full bg-[#35483E] text-sm text-[#F7F5EF]">
            필
          </span>
          <span className="text-sm font-semibold tracking-[0.12em]">
            필로소테라피
          </span>
        </Link>
        <Link className="text-sm text-[#74776E] hover:text-[#35483E]" href="/">
          홈으로
        </Link>
      </header>

      <section className="mx-auto max-w-3xl px-6 pb-20 pt-9 sm:px-10">
        <p className="text-xs font-medium tracking-[0.2em] text-[#798675]">
          YOUR CONVERSATION SETTINGS
        </p>
        <h1 className="mt-4 text-4xl font-medium tracking-[-0.05em] sm:text-5xl">
          나를 위한 대화 설정
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-7 text-[#77796F]">
          원하는 항목만 선택해 주세요. 관심 분야와 선호 방식은 AI의 말투와 예시를
          조정하는 데만 사용하고, 오늘의 공통 질문이나 내 생각을 바꾸지는 않아요.
        </p>
        <p className="mt-2 text-xs leading-6 text-[#929187]">
          정확한 주소, 회사명, 학교명 등은 입력하지 않습니다. 연령대와 생활
          상태는 선택 사항이며, 언제든 삭제할 수 있어요.
        </p>

        {isLoading ? (
          <div
            className="mt-9 rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] px-6 py-16 text-center text-sm text-[#85867E]"
            role="status"
          >
            설정을 불러오고 있어요
          </div>
        ) : error && !saved ? (
          <div
            className="mt-9 rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] px-6 py-12 text-center"
            role="alert"
          >
            <p className="text-base font-medium">{error}</p>
            <p className="mt-3 text-sm leading-6 text-[#85867E]">
              개인 설정은 로그인한 계정에 저장됩니다.
            </p>
          </div>
        ) : (
          <>
            <div className="mt-9 space-y-8">
              <section className="rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-7">
                <h2 className="text-lg font-medium">나에 대해 알려주기</h2>
                <p className="mt-2 text-xs leading-6 text-[#85867E]">
                  모두 선택 사항이에요. 연령대는 계정에만 저장하며 AI에 전달하지 않고,
                  답변하지 않은 정보도 전달하지 않습니다.
                </p>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  <SelectField
                    id="age-group"
                    label="연령대"
                    onChange={(ageGroup) => updatePreferences({ ageGroup })}
                    options={ageGroups}
                    optional
                    value={preferences.ageGroup}
                  />
                  <SelectField
                    id="occupation-status"
                    label="직업 또는 학업 상태"
                    onChange={(occupationStatus) =>
                      updatePreferences({ occupationStatus })
                    }
                    options={occupationStatuses}
                    optional
                    value={preferences.occupationStatus}
                  />
                  <SelectField
                    id="philosophy-level"
                    label="철학적 지식 수준"
                    onChange={(philosophyLevel) =>
                      updatePreferences({ philosophyLevel })
                    }
                    options={philosophyLevels}
                    optional
                    value={preferences.philosophyLevel}
                  />
                </div>

                <fieldset className="mt-6">
                  <legend className="text-sm font-medium">
                    관심 분야 <span className="ml-2 text-xs font-normal text-[#929187]">선택</span>
                  </legend>
                  <p className="mt-1 text-xs leading-5 text-[#929187]">
                    여러 개 선택할 수 있어요. AI가 관련 예시를 들 때 참고합니다.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {interestAreas.map((interest) => {
                      const checked = preferences.interests.includes(interest.value);
                      return (
                        <label
                          className={`cursor-pointer rounded-full border px-3 py-2 text-xs transition ${
                            checked
                              ? "border-[#657A67] bg-[#EAEDE5] text-[#35483E]"
                              : "border-[#E4E1D7] text-[#77796F] hover:border-[#AFB8A9]"
                          }`}
                          key={interest.value}
                        >
                          <input
                            aria-label={interest.label}
                            checked={checked}
                            className="sr-only"
                            onChange={(event) => {
                              const interests = event.target.checked
                                ? [...preferences.interests, interest.value]
                                : preferences.interests.filter(
                                    (value) => value !== interest.value,
                                  );
                              updatePreferences({ interests });
                            }}
                            type="checkbox"
                          />
                          {interest.label}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              </section>

              <section className="rounded-3xl border border-[#E6E2D6] bg-[#FBFAF6] p-5 sm:p-7">
                <h2 className="text-lg font-medium">대화 방식</h2>
                <p className="mt-2 text-xs leading-6 text-[#85867E]">
                  AI 모델의 기술적 설정이 아니라, 대화에 사용하는 표현과 질문 구성을 조정합니다.
                </p>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  <SelectField
                    id="conversation-tone"
                    label="대화 톤"
                    onChange={(tone) => {
                      if (tone) updatePreferences({ tone });
                    }}
                    options={conversationTones}
                    value={preferences.tone}
                  />
                  <SelectField
                    id="question-difficulty"
                    label="질문 난이도"
                    onChange={(difficulty) => {
                      if (difficulty) updatePreferences({ difficulty });
                    }}
                    options={questionDifficulties}
                    value={preferences.difficulty}
                  />
                  <SelectField
                    id="counterargument-strength"
                    label="반론 강도"
                    onChange={(counterargumentStrength) => {
                      if (counterargumentStrength) {
                        updatePreferences({ counterargumentStrength });
                      }
                    }}
                    options={counterargumentStrengths}
                    value={preferences.counterargumentStrength}
                  />
                  <SelectField
                    id="conversation-length"
                    label="대화 길이"
                    onChange={(conversationLength) => {
                      if (conversationLength) {
                        updatePreferences({ conversationLength });
                      }
                    }}
                    options={conversationLengths}
                    value={preferences.conversationLength}
                  />
                </div>
              </section>
            </div>

            {error && (
              <p className="mt-5 text-sm text-[#9A5E4E]" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="mt-5 text-sm text-[#536B5C]" role="status">
                {message}
              </p>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                className="min-h-12 rounded-full bg-[#35483E] px-6 py-3 text-sm font-medium text-[#F7F5EF] transition hover:bg-[#2C3D33] disabled:cursor-not-allowed disabled:opacity-50"
                disabled={disabled}
                onClick={() => void savePreferences()}
                type="button"
              >
                {isSaving ? "저장하는 중…" : "설정 저장"}
              </button>
              <button
                className="min-h-12 rounded-full border border-[#D7D5CA] px-5 py-3 text-sm text-[#77796F] transition hover:bg-[#F0EEE6] disabled:cursor-not-allowed disabled:opacity-50"
                disabled={disabled || isDeleting}
                onClick={() => void deletePreferences()}
                type="button"
              >
                {isDeleting ? "삭제하는 중…" : "저장 정보 삭제"}
              </button>
              {saved && <span className="text-xs text-[#687A67]">저장됨</span>}
            </div>
          </>
        )}
      </section>
    </main>
  );
}
