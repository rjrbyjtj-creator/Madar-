import mongoose from "mongoose";
import { z } from "zod";
import { Plan } from "../models/Plan.js";

const taskSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120),
  type: z.enum(["study", "video", "test", "note"]),
  start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  done: z.boolean().default(false),
}).refine((task) => task.end > task.start, { message: "Invalid task time range." });

const proposalSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tasks: z.array(taskSchema).max(100),
  note: z.string().max(4000).default(""),
});

export type PlannerProposal = z.infer<typeof proposalSchema>;

export type PlannerDeletionProposal = {
  items: Array<{ date: string; taskId: string; title: string; start: string; end: string }>;
};

export const plannerToolDeclarations = [
  {
    name: "get_my_plans",
    description: "برنامه‌های ذخیره‌شده همین دانش‌آموز را برای بازه تاریخ مشخص بخوان. هر وقت دانش‌آموز گفت برنامه‌ام را ببین، بررسی کن، امروز یا فردای من چه برنامه‌ای دارد یا درباره برنامه‌اش نظر بده، این ابزار را اجرا کن. این ابزار فقط خواندنی است.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        from: { type: "string", description: "شروع بازه به فرمت YYYY-MM-DD" },
        activity: { type: "string", minLength: 4, maxLength: 110, description: "توضیح کوتاه فارسی برای نمایش کاری که همین حالا شروع می‌شود؛ بدون زنجیره فکر خصوصی." },
        to: { type: "string", description: "پایان بازه به فرمت YYYY-MM-DD" },
      },
      required: ["from", "to", "activity"],
    },
  },
  {
    name: "propose_delete_plans",
    description: "درخواست صریح دانش‌آموز برای حذف فعالیت‌های مشخص‌شده از برنامه ذخیره‌شده را به پیش‌نویس حذف تبدیل کن. ابتدا با get_my_plans شناسه و تاریخ دقیق فعالیت‌ها را پیدا کن. این ابزار چیزی را حذف نمی‌کند؛ فقط پس از تأیید روشن دانش‌آموز در رابط چت حذف انجام می‌شود. اگر چند فعالیت وجود دارد و منظور دقیق نیست، سؤال روشن‌کننده بپرس و همه برنامه را حدس‌زده حذف نکن.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        activity: { type: "string", minLength: 4, maxLength: 110, description: "توضیح کوتاه فارسی برای نمایش کاری که همین حالا شروع می‌شود؛ بدون زنجیره فکر خصوصی." },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 30,
          items: {
            type: "object",
            properties: {
              date: { type: "string", description: "تاریخ میلادی فعالیت به فرمت YYYY-MM-DD" },
              taskId: { type: "string", description: "شناسه دقیق فعالیت که از get_my_plans به دست آمده" },
            },
            required: ["date", "taskId"],
          },
        },
      },
      required: ["items", "activity"],
    },
  },
  {
    name: "propose_plan",
    description: "یک پیش‌نویس برنامه برای تاریخ مشخص بساز تا به دانش‌آموز نشان داده شود. این ابزار چیزی را ذخیره نمی‌کند؛ ثبت فقط پس از تأیید صریح دانش‌آموز در رابط چت انجام می‌شود.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "تاریخ برنامه به فرمت YYYY-MM-DD" },
        activity: { type: "string", minLength: 4, maxLength: 110, description: "توضیح کوتاه فارسی برای نمایش کاری که همین حالا شروع می‌شود؛ بدون زنجیره فکر خصوصی." },
        tasks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              type: { type: "string", enum: ["study", "video", "test", "note"] },
              start: { type: "string", description: "ساعت شروع HH:mm" },
              end: { type: "string", description: "ساعت پایان HH:mm" },
              done: { type: "boolean" },
            },
            required: ["id", "title", "type", "start", "end", "done"],
          },
        },
        note: { type: "string" },
      },
      required: ["date", "tasks", "activity"],
    },
  },
] as const;

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export async function executePlannerTool(
  name: string,
  args: unknown,
  userId: mongoose.Types.ObjectId,
): Promise<{ result: Record<string, unknown>; proposal?: PlannerProposal; deletionProposal?: PlannerDeletionProposal }> {
  if (name === "get_my_plans") {
    const parsed = z.object({
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }).safeParse(args);
    if (!parsed.success || !validDate(parsed.data.from) || !validDate(parsed.data.to) || parsed.data.from > parsed.data.to) {
      return { result: { ok: false, error: "بازه تاریخ معتبر نیست. از فرمت YYYY-MM-DD استفاده کن." } };
    }
    const days = (Date.parse(parsed.data.to + "T00:00:00Z") - Date.parse(parsed.data.from + "T00:00:00Z")) / 86400000;
    if (days > 90) return { result: { ok: false, error: "بازه خواندن برنامه حداکثر ۹۰ روز است." } };
    const plans = await Plan.find({
      user: userId,
      date: { $gte: parsed.data.from, $lte: parsed.data.to },
    }).select("date tasks note").sort({ date: 1 }).limit(91).lean();
    console.info("[PLANS] ai-tool-read", {
      from: parsed.data.from,
      to: parsed.data.to,
      count: plans.length,
      taskCount: plans.reduce((sum, day) => sum + (day.tasks?.length ?? 0), 0),
    });
    return {
      result: {
        ok: true,
        from: parsed.data.from,
        to: parsed.data.to,
        count: plans.length,
        plans: plans.map((day) => ({
          date: day.date,
          tasks: (day.tasks ?? []).map((task) => ({
            id: task.id,
            title: task.title,
            type: task.type,
            start: task.start,
            end: task.end,
            done: Boolean(task.done),
          })),
          note: day.note || "",
        })),
      },
    };
  }

  if (name === "propose_delete_plans") {
    const parsed = z.object({
      items: z.array(z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        taskId: z.string().trim().min(1).max(64),
      })).min(1).max(30),
    }).safeParse(args);
    if (!parsed.success || parsed.data.items.some((item) => !validDate(item.date))) {
      return { result: { ok: false, error: "فهرست فعالیت‌های درخواستی برای حذف معتبر نیست." } };
    }
    const unique = new Set(parsed.data.items.map((item) => item.date + "|" + item.taskId));
    if (unique.size !== parsed.data.items.length) {
      return { result: { ok: false, error: "یک فعالیت در فهرست حذف تکرار شده است." } };
    }
    const verified: PlannerDeletionProposal["items"] = [];
    for (const item of parsed.data.items) {
      const day = await Plan.findOne({ user: userId, date: item.date }).select("date tasks").lean();
      const task = day?.tasks?.find((entry) => entry.id === item.taskId);
      if (!task) {
        return { result: { ok: false, error: "یکی از فعالیت‌ها دیگر در برنامه ذخیره‌شده پیدا نمی‌شود. دوباره برنامه را بخوان." } };
      }
      verified.push({
        date: item.date,
        taskId: task.id,
        title: task.title,
        start: task.start,
        end: task.end,
      });
    }
    return {
      result: {
        ok: true,
        message: "پیش‌نویس حذف آماده شد؛ هنوز هیچ فعالیتی حذف نشده و باید تأیید دانش‌آموز گرفته شود.",
        itemCount: verified.length,
        items: verified,
      },
      deletionProposal: { items: verified },
    };
  }

  if (name === "propose_plan") {
    const parsed = proposalSchema.safeParse(args);
    if (!parsed.success || !validDate(parsed.data.date)) {
      return { result: { ok: false, error: "پیش‌نویس برنامه معتبر نیست. تاریخ، ساعت‌ها و نوع فعالیت‌ها را بررسی کن." } };
    }
    return {
      result: { ok: true, message: "پیش‌نویس آماده شد؛ هنوز ذخیره نشده و منتظر تأیید دانش‌آموز است.", date: parsed.data.date, taskCount: parsed.data.tasks.length },
      proposal: parsed.data,
    };
  }

  return { result: { ok: false, error: "ابزار ناشناخته است." } };
}
