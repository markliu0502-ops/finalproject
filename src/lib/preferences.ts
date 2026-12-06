import type { Database } from "@/types/database";

export const ageGroups = [
  { value: "under_18", label: "14~17세" },
  { value: "18_24", label: "18–24세" },
  { value: "25_34", label: "25–34세" },
  { value: "35_44", label: "35–44세" },
  { value: "45_plus", label: "45세 이상" },
  { value: "prefer_not_to_say", label: "응답하지 않음" },
] as const;

export const interestAreas = [
  { value: "games", label: "게임" },
  { value: "books", label: "책" },
  { value: "movies", label: "영화·드라마" },
  { value: "music", label: "음악" },
  { value: "sports", label: "스포츠" },
  { value: "technology", label: "과학·기술" },
  { value: "nature", label: "자연·환경" },
  { value: "relationships", label: "인간관계" },
  { value: "career", label: "일·진로" },
  { value: "art", label: "예술" },
] as const;

export const occupationStatuses = [
  { value: "student", label: "학생" },
  { value: "employed", label: "직장인" },
  { value: "self_employed", label: "자영업·프리랜서" },
  { value: "between_jobs", label: "현재 직업 없음" },
  { value: "other", label: "기타" },
  { value: "prefer_not_to_say", label: "응답하지 않음" },
] as const;

export const philosophyLevels = [
  { value: "beginner", label: "처음 접해요" },
  { value: "general", label: "가끔 접해요" },
  { value: "advanced", label: "익숙한 편이에요" },
] as const;

export const conversationTones = [
  { value: "friendly", label: "친근한 대화" },
  { value: "calm", label: "차분한 대화" },
  { value: "serious", label: "진지한 토론" },
] as const;

export const questionDifficulties = [
  { value: "beginner", label: "입문" },
  { value: "normal", label: "일반" },
  { value: "advanced", label: "심화" },
] as const;

export const counterargumentStrengths = [
  { value: "gentle", label: "부드러운 반론" },
  { value: "balanced", label: "균형 잡힌 반론" },
  { value: "challenging", label: "도전적인 반론" },
] as const;

export const conversationLengths = [
  { value: "short", label: "짧게" },
  { value: "normal", label: "보통" },
  { value: "deep", label: "깊이 있게" },
] as const;

export type AgeGroup = (typeof ageGroups)[number]["value"];
export type InterestArea = (typeof interestAreas)[number]["value"];
export type OccupationStatus = (typeof occupationStatuses)[number]["value"];
export type PhilosophyLevel = (typeof philosophyLevels)[number]["value"];
export type ConversationTone = (typeof conversationTones)[number]["value"];
export type QuestionDifficulty = (typeof questionDifficulties)[number]["value"];
export type CounterargumentStrength =
  (typeof counterargumentStrengths)[number]["value"];
export type ConversationLength = (typeof conversationLengths)[number]["value"];

export type UserPreferenceValues = {
  ageGroup: AgeGroup | null;
  interests: InterestArea[];
  occupationStatus: OccupationStatus | null;
  philosophyLevel: PhilosophyLevel | null;
  tone: ConversationTone;
  difficulty: QuestionDifficulty;
  counterargumentStrength: CounterargumentStrength;
  conversationLength: ConversationLength;
};

export type SavedConversationPreferences = Pick<
  Database["public"]["Tables"]["user_preferences"]["Row"],
  | "interests"
  | "occupation_status"
  | "philosophy_level"
  | "conversation_tone"
  | "question_difficulty"
  | "counterargument_strength"
  | "conversation_length"
>;

export const defaultUserPreferenceValues: UserPreferenceValues = {
  ageGroup: null,
  interests: [],
  occupationStatus: null,
  philosophyLevel: null,
  tone: "friendly",
  difficulty: "normal",
  counterargumentStrength: "balanced",
  conversationLength: "normal",
};

export function toConversationPreferences(
  preferences: SavedConversationPreferences,
): UserPreferenceValues {
  return {
    ageGroup: null,
    interests: preferences.interests,
    occupationStatus: preferences.occupation_status,
    philosophyLevel: preferences.philosophy_level,
    tone: preferences.conversation_tone,
    difficulty: preferences.question_difficulty,
    counterargumentStrength: preferences.counterargument_strength,
    conversationLength: preferences.conversation_length,
  };
}

const interestLabels = Object.fromEntries(
  interestAreas.map((option) => [option.value, option.label]),
) as Record<InterestArea, string>;
const occupationLabels = Object.fromEntries(
  occupationStatuses.map((option) => [option.value, option.label]),
) as Record<OccupationStatus, string>;

export function buildPersonalizationInstructions(
  preferences: UserPreferenceValues,
) {
  const lines = [
    "다음은 사용자가 고른 대화 방식 참고 설정이야. 이를 표현과 예시의 난이도에만 반영하고, 사용자의 기존 가치관을 강화하거나 결론을 정해주지 마.",
    `대화 톤: ${preferences.tone === "friendly" ? "친근하고 편안한 한국어 존댓말로" : preferences.tone === "calm" ? "차분하고 서두르지 않는 존댓말로" : "진지하고 신중한 존댓말로"}.`,
    `질문 난이도: ${preferences.difficulty === "beginner" ? "전문 용어 없이 일상적인 말로" : preferences.difficulty === "advanced" ? "필요하면 가치가 충돌하는 복합적인 일상 상황까지" : "익숙한 일상 표현과 적당한 깊이로"}.`,
    `철학 지식 수준: ${preferences.philosophyLevel === "beginner" ? "철학 용어와 이론을 설명 없이 사용하지 않기" : preferences.philosophyLevel === "advanced" ? "필요한 경우 더 깊은 관점도 소개하되 용어를 풀어서 설명하기" : "개념은 쉽게 설명하고 일상 사례와 연결하기"}.`,
    `반론 강도: ${preferences.counterargumentStrength === "gentle" ? "다른 가능성을 부담 없이 제안하기" : preferences.counterargumentStrength === "challenging" ? "존중을 유지하면서 판단의 전제와 예외를 분명하게 살펴보기" : "공감과 비판적 검토를 균형 있게 하기"}.`,
    `대화 길이: ${preferences.conversationLength === "short" ? "짧고 간결하게" : preferences.conversationLength === "deep" ? "필요한 배경과 생각의 연결을 충분히 살펴보되 한 번에 핵심 질문 하나만 하기" : "적당한 설명과 핵심 질문 하나로 답하기"}.`,
  ];

  if (preferences.interests.length > 0) {
    lines.push(
      `관심 분야: ${preferences.interests.map((interest) => interestLabels[interest]).join(", ")}. 관련 예시는 도움이 될 때만 자연스럽게 활용하고 억지로 끼워 넣지 않기.`,
    );
  }
  if (preferences.occupationStatus) {
    lines.push(
      `생활 맥락: ${occupationLabels[preferences.occupationStatus]}. 관련 사례가 실제 질문과 맞닿을 때만 참고하기.`,
    );
  }

  lines.push(
    "이 설정은 AI의 말투와 질문 구성에만 적용하고, 공통 일일 질문·사용자의 실제 답·저장된 타인 의견은 변경하지 않기.",
  );
  return lines.join("\n");
}

