import { z } from "zod";

export type OrbitActionProposal =
  | { action: "move_pointer"; x: number; y: number; target: string; reason: string }
  | { action: "click_primary"; target: string; reason: string };

const orbitActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("move_pointer"),
    x: z.number().int().min(0).max(1000),
    y: z.number().int().min(0).max(1000),
    target: z.string().trim().min(1).max(120),
    reason: z.string().trim().min(1).max(200),
  }).strict(),
  z.object({
    action: z.literal("click_primary"),
    target: z.string().trim().min(1).max(120),
    reason: z.string().trim().min(1).max(200),
  }).strict(),
]);

export const orbitActionToolDeclaration = {
  name: "propose_orbit_action",
  description: "فقط وقتی کاربر صریحاً درخواست انجام یک کار با نشانگر موس داده و تصویر صفحه در همین پیام موجود است، یک پیشنهاد تک‌مرحله‌ای برای حرکت نشانگر یا کلیک بساز. این ابزار هیچ اقدامی اجرا نمی‌کند. مختصات حرکت را به‌صورت درصد هزارم از گوشه بالا-چپ تصویر مشترک‌شده (۰ تا ۱۰۰۰) بده. هرگز برای کلیک بدون هدف دیداری روشن پیشنهاد نده. اگر صفحه مبهم است سؤال بپرس.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      action: { type: "string", enum: ["move_pointer", "click_primary"] },
      x: { type: "integer", minimum: 0, maximum: 1000, description: "مختصات افقی نرمال‌شده؛ فقط برای move_pointer" },
      y: { type: "integer", minimum: 0, maximum: 1000, description: "مختصات عمودی نرمال‌شده؛ فقط برای move_pointer" },
      target: { type: "string", description: "توصیف کوتاه هدف قابل مشاهده در تصویر" },
      reason: { type: "string", description: "دلیل کوتاه این اقدام" },
    },
    required: ["action", "target", "reason"],
  },
} as const;

export function parseOrbitActionProposal(value: unknown): OrbitActionProposal | null {
  const parsed = orbitActionSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
