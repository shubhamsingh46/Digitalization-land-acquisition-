import { env } from "../../config/env.js";
import { ApiError } from "../../shared/api-error.js";

type AiClientConfig = { baseUrl: string; token?: string; timeoutMs: number };
type FetchLike = typeof fetch;

export function createAiServiceClient(config: AiClientConfig, fetcher: FetchLike = fetch) {
  async function request<T>(
    path: string,
    options: { method: "POST"; body: unknown; requestId: string },
  ): Promise<T> {
    if (!config.token || config.token.length < 32)
      throw new ApiError(503, "AI_SERVICE_NOT_CONFIGURED", "The AI service is not configured.");
    try {
      const response = await fetcher(new URL(path, config.baseUrl), {
        method: options.method,
        headers: {
          "X-Internal-Service-Token": config.token,
          "X-Request-ID": options.requestId,
          ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
          Accept: "application/json",
        },
        body: options.body instanceof FormData ? options.body : JSON.stringify(options.body),
        signal: AbortSignal.timeout(config.timeoutMs),
      });
      if (!response.ok) {
        if (response.status === 422 || response.status === 415)
          throw new ApiError(
            502,
            "AI_SERVICE_REJECTED_REQUEST",
            "The AI service could not process this request.",
          );
        throw new ApiError(502, "AI_SERVICE_UNAVAILABLE", "The AI service returned an error.");
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof DOMException && error.name === "TimeoutError")
        throw new ApiError(504, "AI_SERVICE_TIMEOUT", "AI analysis took too long. Try again later.");
      throw new ApiError(503, "AI_SERVICE_UNAVAILABLE", "The AI service could not be reached.");
    }
  }

  return {
    predictDelay: <T>(body: unknown, requestId: string) =>
      request<T>("/v1/delay/predict", { method: "POST", body, requestId }),
    decisionSupport: <T>(body: unknown, requestId: string) =>
      request<T>("/v1/decision-support", { method: "POST", body, requestId }),
    analyzeDocument: <T>(body: FormData, requestId: string) =>
      request<T>("/v1/documents/analyze", { method: "POST", body, requestId }),
  };
}

export const aiServiceClient = createAiServiceClient({
  baseUrl: env.AI_SERVICE_URL,
  token: env.AI_SERVICE_TOKEN,
  timeoutMs: env.AI_SERVICE_TIMEOUT_MS,
});
