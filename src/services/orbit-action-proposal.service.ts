import { z } from "zod";

export type OrbitActionProposal =
  | { action: "move_pointer"; x: number; y: number; target: string; reason: string }
  | { action: "click_primary"; target: string; reason: string }
  | { action: "open_app"; app_id: "chrome" | "telegram" | "notepad" | "calculator" | "explorer" | "paint"; reason: string }
  | { action: "google_search"; query: string; reason: string }
  | { action: "open_url"; url: string; reason: string };

const orbitActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move_pointer"), x: z.number().int().min(0).max(1000), y: z.number().int().min(0).max(1000), target: z.string().trim().min(1).max(120), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("click_primary"), target: z.string().trim().min(1).max(120), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("open_app"), app_id: z.enum(["chrome", "telegram", "notepad", "calculator", "explorer", "paint"]), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("google_search"), query: z.string().trim().min(1).max(500), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("open_url"), url: z.string().trim().min(9).max(2000).regex(/^https?:\/\//i), reason: z.string().trim().min(1).max(200) }).strict(),
]);

export const orbitActionToolDeclaration = {
  name: "propose_orbit_action",
  description: "فقط برای درخواست صریح کاربر یک پیشنهاد تک‌مرحله‌ای ORBIT بساز؛ ابزار هیچ اقدامی اجرا نمی‌کند. برای اجرای برنامه از open_app با شناسه مجاز، برای جست‌وجو از google_search و برای نشانی وب از open_url استفاده کن. برای تعامل دیداری با صفحه فقط با وجود تصویر مشترک‌شده، move_pointer یا click_primary پیشنهاد بده. اقدام حساس مانند ارسال پیام، پرداخت، حذف یا تأیید امنیتی را پیشنهاد نده.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["move_pointer", "click_primary", "open_app", "google_search", "open_url"] },
      x: { type: "integer", minimum: 0, maximum: 1000 },
      y: { type: "integer", minimum: 0, maximum: 1000 },
      target: { type: "string" },
      app_id: { type: "string", enum: ["chrome", "telegram", "notepad", "calculator", "explorer", "paint"] },
      query: { type: "string", maxLength: 500 },
      url: { type: "string", description: "فقط HTTP یا HTTPS" },
      reason: { type: "string" },
    },
    required: ["action", "reason"],
  },
} as const;

export function parseOrbitActionProposal(value: unknown): OrbitActionProposal | null {
  const parsed = orbitActionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
