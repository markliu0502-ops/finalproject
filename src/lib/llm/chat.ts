import { createOpenAIChatCompletion } from "@/lib/llm/openai";
import {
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
  const prompt = [
    defaultChatSystemPrompt,
    context
      ? `현재 사용자의 토론 맥락(검토할 데이터):\n${JSON.stringify(context)}`
      : null,
    personalization,
  ]
    .filter((section): section is string => Boolean(section))
    .join("\n\n");

  return provider.complete(turns, prompt);
}

export function generateAgentReply(systemPrompt: string, input: unknown) {
  return provider.complete(
    [{ role: "user", content: JSON.stringify(input) }],
    systemPrompt,
  );
}
