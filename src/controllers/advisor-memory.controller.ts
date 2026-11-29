import mongoose from "mongoose";
import { z } from "zod";
import type { Request, Response } from "express";
import { StudentAdvisorMemory } from "../models/StudentAdvisorMemory.js";
import { AppError } from "../utils/errors.js";

type AuthUser = { _id: mongoose.Types.ObjectId; role?: string };

function student(res: Response): AuthUser {
  const user = res.locals.user as AuthUser;
  if (!user || user.role !== "student") {
    throw new AppError(403, "STUDENT_ONLY", "ثبت گزارش مشاوره فقط برای حساب دانش‌آموزی فعال است.");
  }
  return user;
}

const common = {
  date: z.string().regex(/^\\d{4}-\\d{2}-\\d{2}$/),
  note: z.string().trim().max(1000).optional().default(""),
};
const recordSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("video"),
    subject: z.string().trim().min(1).max(60),
    topic: z.string().trim().max(100).optional().default(""),
    title: z.string().trim().min(1).max(160),
    provider: z.literal("maz").default("maz"),
    date: common.date,
    totalMinutes: z.number().int().min(1).max(10000),
    watchedMinutes: z.number().int().min(0).max(10000),
    status: z.enum(["completed", "in_progress"]),
    note: common.note,
  }).superRefine((value, ctx) => {
    if (value.watchedMinutes > value.totalMinutes) {
      ctx.addIssue({ code: "custom", path: ["watchedMinutes"], message: "مدت مشاهده نمی‌تواند از مدت کل ویدئو بیشتر باشد." });
    }
  }),
  z.object({
    type: z.literal("task"),
    subject: z.string().trim().min(1).max(60),
    title: z.string().trim().min(1).max(160),
    date: common.date,
    dueDate: z.string().regex(/^$|^\\d{4}-\\d{2}-\\d{2}$/).optional().default(""),
    status: z.enum(["pending", "in_progress", "completed"]),
    note: common.note,
  }),
  z.object({
    type: z.literal("grade"),
    subject: z.string().trim().min(1).max(60),
    provider: z.enum(["school", "maz", "ghalamchi"]),
    date: common.date,
    score: z.number().min(0).max(10000),
    outOf: z.number().min(0.01).max(10000),
    note: common.note,
  }).superRefine((value, ctx) => {
    if (value.score > value.outOf) {
      ctx.addIssue({ code: "custom", path: ["score"], message: "نمره کسب‌شده نمی‌تواند از نمره کل بیشتر باشد." });
    }
  }),
  z.object({
    type: z.literal("mock"),
    title: z.string().trim().min(1).max(160),
    provider: z.enum(["maz", "ghalamchi", "other"]),
    date: common.date,
    totalScore: z.number().min(0).max(10000).nullable().optional().default(null),
    regionScore: z.number().min(0).max(10000).nullable().optional().default(null),
    note: common.note,
  }),
]);

export async function getAdvisorRecords(_req: Request, res: Response): Promise<void> {
  const user = student(res);
  const memory = await StudentAdvisorMemory.findOne({ user: user._id })
    .select("records updatedAt").lean();
  res.setHeader("Cache-Control", "no-store");
  res.json({ ok: true, records: memory?.records ?? [] });
}

export async function createAdvisorRecord(req: Request, res: Response): Promise<void> {
  const user = student(res);
  const parsed = recordSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_ADVISOR_RECORD", "اطلاعات گزارش معتبر نیست؛ فیلدها و مقادیر را بررسی کن.");
  }
  const record = {
    id: new mongoose.Types.ObjectId().toString(),
    ...parsed.data,
  };
  const memory = await StudentAdvisorMemory.findOneAndUpdate(
    { user: user._id },
    { $push: { records: { $each: [record], $slice: -1000 } } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  ).select("records updatedAt").lean();
  const saved = memory?.records?.find((item: { id?: string }) => item.id === record.id);
  if (!saved) throw new AppError(500, "ADVISOR_RECORD_SAVE_FAILED", "ذخیره گزارش انجام نشد؛ دوباره تلاش کن.");
  res.setHeader("Cache-Control", "no-store");
  res.status(201).json({ ok: true, record: saved });
}
