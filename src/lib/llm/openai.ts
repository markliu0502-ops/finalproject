import {
  ChatProviderError,
  defaultChatSystemPrompt,
  type ChatTurn,
} from "@/lib/llm/types";

type OpenAIErrorBody = {
  error?: {
    code?: string;
    message?: string;
  };
};

type OpenAIResponseBody = {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
  error?: {
    code?: string;
    message?: string;
  };
};

function readProviderError(body: unknown) {
  if (!body || typeof body !== "object" || !("error" in body)) {
    return {};
  }

  const error = (body as OpenAIErrorBody).error;
  return {
    code: error?.code,
    message: error?.message,
  };
}

export async function createOpenAIChatCompletion(
  turns: ChatTurn[],
  prompt = defaultChatSystemPrompt,
) {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new ChatProviderError(
      "OPENAI_API_KEY is not configured.",
      "LLM_NOT_CONFIGURED",
      503,
    );
  }

  let response: Response;

  try {
    response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        messages: [{ role: "system", content: prompt }, ...turns],
        max_completion_tokens: 300,
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(45_000),
    });
} catch (error) {
    const err = error as Error & {
      cause?: {
        name?: string;
        code?: string;
      };
    };

    console.error("[OpenAI Connection Error]", {
      name: err?.name,
      causeName: err?.cause?.name,
      causeCode: err?.cause?.code,
    });

    if (error instanceof Error && error.name === "TimeoutError") {
      throw new ChatProviderError(
        "The model request timed out.",
        "LLM_TIMEOUT",
        504,
      );
    }

    throw new ChatProviderError(
      "The model provider could not be reached.",
      "LLM_UNAVAILABLE",
      503,
    );
  }

  let body: OpenAIResponseBody;
  try {
    body = (await response.json()) as OpenAIResponseBody;
  } catch {
    if (!response.ok) {
      body = {};
    } else {
      throw new ChatProviderError(
        "The model provider returned an invalid response.",
        "LLM_INVALID_RESPONSE",
        502,
      );
    }
  }


if (!response.ok) {
    const providerError = readProviderError(body);

    console.error("[OpenAI API Error]", {
      status: response.status,
      code: providerError.code,
      requestId: response.headers.get("x-request-id"),
    });

    if (
      providerError.code === "insufficient_quota" ||
      providerError.code === "billing_hard_limit_reached"
    ) {
      throw new ChatProviderError(
        "The model provider quota has been exhausted.",
        "LLM_QUOTA_EXCEEDED",
        402,
      );
    }

    if (response.status === 429) {
      throw new ChatProviderError(
        "The model provider rate limit was reached.",
        "LLM_RATE_LIMITED",
        429,
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new ChatProviderError(
        "The model provider rejected the configured API key.",
        "LLM_NOT_CONFIGURED",
        503,
      );
    }

    throw new ChatProviderError(
      "The model provider could not complete the request.",
      "LLM_UNAVAILABLE",
      response.status >= 500 ? 503 : 502,
    );
  }

  const content = body.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new ChatProviderError(
      "The model provider returned an empty response.",
      "LLM_INVALID_RESPONSE",
      502,
    );
  }

  return content;
}
