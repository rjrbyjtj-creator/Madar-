import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";
import type { GeminiMessage } from "./gemini.service.js";

type CustomAIContext = {
  name?: string;
  role?: string;
  persona?: "balanced" | "friendly" | "buddy" | "witty";
  plannerContext?: string;
  availableFilesContext?: string;
  articleWriterContext?: string;
  studentProfileContext?: string;
  requestDeadlineMs?: number;
};

function endpointFromBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  if (!normalized) throw new AppError(503, "CUSTOM_AI_NOT_CONFIGURED", "نشانی سرور مدل سفارشی روی سرور REPLIK تنظیم نشده است.");
  return normalized.endsWith("/chat/completions") ? normalized : normalized + "/chat/completions";
}

export async function generateCustomOpenAIReply(
  messages: GeminiMessage[],
  context: CustomAIContext,
  requestedModelId?: string,
): Promise<{ text: string; planProposal?: undefined; planDeletionProposal?: undefined }> {
  const baseUrl = env.CUSTOM_AI_BASE_URL.trim();
  const apiKey = env.CUSTOM_AI_API_KEY.trim();
  if (!baseUrl || !apiKey) {
    throw new AppError(503, "CUSTOM_AI_NOT_CONFIGURED", "نشانی سرور مدل سفارشی یا کلید API روی سرور REPLIK تنظیم نشده است.");
  }
  let endpoint: string;
  try {
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "https:") throw new Error("HTTPS required");
    endpoint = endpointFromBaseUrl(parsed.toString());
  } catch {
    throw new AppError(503, "CUSTOM_AI_INVALID_BASE_URL", "نشانی سرور مدل سفارشی معتبر نیست؛ آدرس باید HTTPS و به انتهای /v1 باشد.");
  }

  const model = requestedModelId && requestedModelId !== "local-model"
    ? requestedModelId.trim()
    : env.CUSTOM_AI_MODEL.trim();
  if (!model) throw new AppError(503, "CUSTOM_AI_MODEL_NOT_CONFIGURED", "شناسه مدل سفارشی روی سرور تنظیم نشده است.");

  const systemParts = [
    "تو دستیار هوشمند REPLIK هستی. پاسخ را دقیق، روشن و متناسب با زبان کاربر ارائه کن.",
    context.name ? "نام کاربر: " + context.name : "",
    context.role ? "نقش کاربر: " + context.role : "",
    context.persona ? "سبک پاسخ: " + context.persona : "",
    context.studentProfileContext,
    context.plannerContext,
    context.availableFilesContext,
    context.articleWriterContext,
  ].filter((part): part is string => Boolean(part && part.trim()));
  const payload = {
    model,
    messages: [
      { role: "system", content: systemParts.join("\n\n") },
      ...messages.map((message) => ({
        role: message.role === "model" ? "assistant" : "user",
        content: message.content,
      })),
    ],
    temperature: 0.7,
    stream: false,
  };
  const remaining = context.requestDeadlineMs ? context.requestDeadlineMs - Date.now() : 30_000;
  if (remaining <= 0) throw new AppError(504, "CUSTOM_AI_TIMEOUT", "مهلت پاسخ‌گویی مدل سفارشی تمام شد.");
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + apiKey,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(Math.min(30_000, remaining)),
    });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === "TimeoutError" || /timeout|abort/i.test(error.message));
    throw new AppError(timeout ? 504 : 502, timeout ? "CUSTOM_AI_TIMEOUT" : "CUSTOM_AI_CONNECTION_FAILED",
      timeout ? "پاسخ مدل سفارشی در زمان مجاز دریافت نشد." : "اتصال به سرور مدل سفارشی برقرار نشد.");
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    console.error("[CUSTOM_AI] provider returned an error", { status: response.status, detail });
    const status = response.status === 401 || response.status === 403 ? 502 : response.status === 429 ? 429 : response.status >= 500 ? 502 : 400;
    throw new AppError(status, "CUSTOM_AI_PROVIDER_ERROR",
      response.status === 401 || response.status === 403
        ? "کلید API مدل سفارشی معتبر نیست یا دسترسی لازم را ندارد."
        : response.status === 429
          ? "محدودیت درخواست مدل سفارشی فعال شده است."
          : "سرور مدل سفارشی درخواست را نپذیرفت (HTTP " + response.status + ").");
  }
  let data: any;
  try { data = await response.json(); }
  catch { throw new AppError(502, "CUSTOM_AI_INVALID_RESPONSE", "پاسخ سرور مدل سفارشی قالب JSON معتبر ندارد."); }
  const text = data?.choices?.[0]?.message?.content;
  const output = typeof text === "string" ? text : Array.isArray(text)
    ? text.map((part: any) => typeof part?.text === "string" ? part.text : "").join("")
    : "";
  if (!output.trim()) throw new AppError(502, "CUSTOM_AI_EMPTY_RESPONSE", "مدل سفارشی پاسخ متنی معتبری برنگرداند.");
  return { text: output.trim() };
}
