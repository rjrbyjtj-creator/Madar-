import { z } from "zod";

export type OrbitActionProposal =
  | { action: "move_pointer"; x: number; y: number; target: string; reason: string; confirmation: string }
  | { action: "click_primary"; x: number; y: number; target: string; reason: string; confirmation: string }
  | { action: "open_app"; app_id: "chrome" | "telegram" | "notepad" | "calculator" | "explorer" | "paint"; reason: string }
  | { action: "google_search"; query: string; reason: string }
  | { action: "open_url"; url: string; reason: string }
  | { action: "browser_start"; reason: string }
  | { action: "browser_list_tabs"; reason: string }
  | { action: "browser_navigate"; target_id: string; url: string; reason: string }
  | { action: "browser_inspect"; target_id: string; reason: string }
  | { action: "browser_fill_textbox"; target_id: string; index: number; text: string; reason: string }
  | { action: "browser_click_control"; target_id: string; index: number; label: string; confirmation: string; reason: string }
  | { action: "run_python"; code: string; reason: string };

const orbitActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("move_pointer"), x: z.number().int().min(0).max(1000), y: z.number().int().min(0).max(1000), target: z.string().trim().min(1).max(120), reason: z.string().trim().min(1).max(200), confirmation: z.string().trim().min(8).max(500) }).strict(),
  z.object({ action: z.literal("click_primary"), x: z.number().int().min(0).max(1000), y: z.number().int().min(0).max(1000), target: z.string().trim().min(1).max(120), reason: z.string().trim().min(1).max(200), confirmation: z.string().trim().min(8).max(500) }).strict(),
  z.object({ action: z.literal("open_app"), app_id: z.enum(["chrome", "telegram", "notepad", "calculator", "explorer", "paint"]), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("google_search"), query: z.string().trim().min(1).max(500), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("open_url"), url: z.string().trim().min(9).max(2000).regex(/^https?:\/\//i), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("browser_start"), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("browser_list_tabs"), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("browser_navigate"), target_id: z.string().trim().regex(/^[a-zA-Z0-9-]{1,128}$/), url: z.string().trim().min(9).max(2048).regex(/^https?:\/\//i), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("browser_inspect"), target_id: z.string().trim().regex(/^[a-zA-Z0-9-]{1,128}$/), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("browser_fill_textbox"), target_id: z.string().trim().regex(/^[a-zA-Z0-9-]{1,128}$/), index: z.number().int().min(0).max(59), text: z.string().min(1).max(5000), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("browser_click_control"), target_id: z.string().trim().regex(/^[a-zA-Z0-9-]{1,128}$/), index: z.number().int().min(0).max(59), label: z.string().trim().min(1).max(120), confirmation: z.string().trim().min(8).max(500), reason: z.string().trim().min(1).max(200) }).strict(),
  z.object({ action: z.literal("run_python"), code: z.string().trim().min(1).max(6000), reason: z.string().trim().min(1).max(200) }).strict(),
]);

export const orbitActionToolDeclaration = {
  name: "propose_orbit_action",
  description: "فقط برای درخواست صریح کاربر یک پیشنهاد تک‌مرحله‌ای ORBIT بساز؛ ابزار هیچ اقدامی اجرا نمی‌کند. برای محاسبات آموزشی که اجرای کد واقعاً به دقت کمک می‌کند، از run_python با کد کوتاه استفاده کن؛ کد نباید import داشته باشد، به فایل/شبکه/سیستم‌عامل دسترسی بزند یا از JavaScript استفاده کند. این کد فقط پس از تأیید کاربر در محیط محلی محدود Pyodide اجرا می‌شود. برای برنامه‌ها از open_app، برای جست‌وجو از google_search، برای لینک از open_url و فقط با مجوز مستقل مرورگر از browser_start، browser_list_tabs، browser_navigate، browser_inspect یا browser_fill_textbox استفاده کن. browser_fill_textbox فقط متن را در کادر می‌گذارد و نباید ارسال یا ثبت کند. برای حرکت نشانگر، move_pointer باید x و y صحیح نسبی بین ۰ تا ۱۰۰۰، target، reason و confirmation دقیق داشته باشد. برای کلیک دیداری فقط از click_primary با x و y نسبی، target واضح، reason و confirmation دقیق استفاده کن؛ مختصات را فقط از فریم نمایشگر محاسبه کن و هرگز حدس نزن. برای کلیک روی کنترل‌های Chrome فقط از browser_click_control استفاده کن و فقط اگر کاربر صریحاً همان اقدام را خواسته باشد. کلیک ارسال پیام فقط وقتی مجاز است که کاربر صریحاً ارسال را خواسته و گیرنده و متن دقیق پیام در گفتگو مشخص باشند؛ فیلد confirmation باید دقیقاً خلاصهٔ قابل‌مشاهدهٔ «گیرنده + متن پیام» را داشته باشد تا کاربر پیش از کلیک آن را تأیید کند. هرگز پرداخت، خرید، حذف یا تأیید امنیتی را پیشنهاد نده.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["move_pointer", "click_primary", "open_app", "google_search", "open_url", "browser_start", "browser_list_tabs", "browser_navigate", "browser_inspect", "browser_fill_textbox", "browser_click_control", "run_python"] },
      x: { type: "integer", minimum: 0, maximum: 1000 },
      y: { type: "integer", minimum: 0, maximum: 1000 },
      target: { type: "string" },
      app_id: { type: "string", enum: ["chrome", "telegram", "notepad", "calculator", "explorer", "paint"] },
      query: { type: "string", maxLength: 500 },
      url: { type: "string", description: "فقط HTTP یا HTTPS" },
      target_id: { type: "string", description: "شناسه تب Chrome که از فهرست تب‌ها دریافت شده است." },
      index: { type: "integer", minimum: 0, maximum: 59 },
      text: { type: "string", maxLength: 5000 },
      label: { type: "string", maxLength: 120 },
      confirmation: { type: "string", maxLength: 500 },
      code: { type: "string", maxLength: 6000, description: "کد آموزشی Python کوتاه و بدون import، فایل، شبکه، shell یا دسترسی سیستم‌عامل." },
      reason: { type: "string" },
    },
    required: ["action", "reason"],
  },
} as const;

const SENSITIVE_ORBIT_TARGET_RE = /\\b(send|send message|submit|delete|remove|purchase|buy|pay|payment|checkout|transfer|publish|post|confirm|authorize|accept|reject|decline|archive|reset|logout|unsubscribe|invite|share|upload)\\b|ارسال|ثبت|حذف|پاک(?:سازی|کردن)?|پرداخت|خرید|انتقال|پول|تأیید|تایید|مجوز|امنیت|خروج از حساب/i;

export function parseOrbitActionProposal(value: unknown): OrbitActionProposal | null {
  const parsed = orbitActionSchema.safeParse(value);
  if (!parsed.success) return null;
  if (parsed.data.action === "click_primary" && SENSITIVE_ORBIT_TARGET_RE.test(parsed.data.target)) return null;
  return parsed.data;
}
