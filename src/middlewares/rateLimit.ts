import type { Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { MongoRateLimitStore } from "./mongoRateLimitStore.js";

function limiter(options: {
  windowMinutes: number;
  limit: number;
  skipSuccessful?: boolean;
  sharedScope?: string;
}) {
  return rateLimit({
    windowMs: options.windowMinutes * 60 * 1000,
    limit: options.limit,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessful ?? false,
    ...(options.sharedScope ? { store: new MongoRateLimitStore(options.sharedScope) } : {}),
    handler: (_req: Request, res: Response) => {
      res.status(429).json({
        ok: false,
        code: "RATE_LIMITED",
        message: "درخواست‌های زیادی فرستادی. چند دقیقه‌ی دیگه دوباره امتحان کن.",
      });
    },
  });
}

// General traffic remains process-local to avoid a database write for every API call.
export const apiLimiter = limiter({ windowMinutes: 15, limit: 300 });

// Security-sensitive limits are shared atomically by both backend instances.
export const sendCodeLimiter = limiter({ windowMinutes: 10, limit: 10, sharedScope: "auth-send-code" });
export const verifyLimiter = limiter({ windowMinutes: 10, limit: 15, sharedScope: "auth-verify" });
export const loginLimiter = limiter({ windowMinutes: 15, limit: 10, skipSuccessful: true, sharedScope: "auth-login" });
export const aiChatLimiter = limiter({ windowMinutes: 10, limit: 20, sharedScope: "ai-chat" });
export const aiSpeechLimiter = limiter({ windowMinutes: 10, limit: 15, sharedScope: "ai-speech" });

// Live token issuance and voice-turn quotas are shared across Render and Railway.
export const aiLiveTokenLimiter = limiter({ windowMinutes: 10, limit: 8, sharedScope: "ai-live-token" });
export const aiVoiceTurnLimiter = limiter({ windowMinutes: 10, limit: 30, sharedScope: "ai-voice-turn" });
export const aiLiveSessionLimiter = limiter({ windowMinutes: 10, limit: 180, sharedScope: "ai-live-session" });
