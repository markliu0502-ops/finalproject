import { hasCrisisSignal, crisisSupportText } from "@/lib/llm/safety";
import { createOpenAIChatCompletion } from "@/lib/llm/openai";
import {
  ChatProviderError,
  defaultChatSystemPrompt,
  type ChatProvider,
  type ChatTurn,
  type ReflectionContext,
} from "@/lib/llm/types";

class OpenAIChatProvider implements ChatProvider {
  complete(turns: ChatTurn[], systemPrompt?: string) {
    return createOpenAIChatCompletion(turns, systemPrompt);
  }
}

const provider: ChatProvider = new OpenAIChatProvider();

export function generateChatReply(
  turns: ChatTurn[],
  context?: ReflectionContext,
  personalization?: string,
) {
  if (turns.some((turn) => turn.role === "user" && hasCrisisSignal(turn.content)) ||
      (context && hasCrisisSignal(context.judgmentReason))) {
    throw new ChatProviderError(crisisSupportText, "CRISIS_SUPPORT", 422);
  }
  const userTurns = turns.filter((turn) => turn.role === "user").length;
  const stageInstruction = !context ? null : userTurns <= 1
    ? "2단계 개념 명료화: 사용자가 이미 쓴 판단 이유를 인정하고, 그 안의 핵심 개념 한 가지를 정의하도록 질문해."
    : userTurns === 2
      ? "3단계 근거 탐색: 앞선 응답과 연결해 판단의 전제나 가치 기준 하나를 질문해."
      : "4단계 반례: 원래 상황에서 핵심 조건 하나만 바꾼 새로운 반례를 제시하고, 판단을 유지하는지 묻는 질문 하나만 해. 이미 등장한 반례를 반복하지 마.";
  const prompt = [
    defaultChatSystemPrompt,
    context
      ? `현재 사용자의 토론 맥락(검토할 데이터):\n${JSON.stringify(context)}`
      : null,
    personalization,
    stageInstruction,
  ]
    .filter((section): section is string => Boolean(section))
    .join("\n\n");

  return provider.complete(turns, prompt).then((answer) => {
    const marks = [...answer.matchAll(/[?？]/g)];
    if (marks.length <= 1) return answer;
    return answer.slice(0, (marks[0].index ?? 0) + 1).trim();
  });
}

export function generateAgentReply(systemPrompt: string, input: unknown) {
  if (hasCrisisSignal(JSON.stringify(input) ?? "")) {
    throw new ChatProviderError(crisisSupportText, "CRISIS_SUPPORT", 422);
  }
  return provider.complete(
    [{ role: "user", content: JSON.stringify(input) }],
    systemPrompt,
  );
}
