import mongoose from "mongoose";
import type { Request, Response } from "express";
import { ExamLibrary } from "../models/ExamLibrary.js";
import { Conversation } from "../models/Conversation.js";
import { AppError } from "../utils/errors.js";

type AuthenticatedUser = { _id: mongoose.Types.ObjectId };

async function importLegacyExams(userId: mongoose.Types.ObjectId): Promise<void> {
  const conversations = await Conversation.find({ user: userId, isAdvisor: { $ne: true } })
    .select("_id title messages")
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();
  const pending: Array<Record<string, unknown>> = [];
  for (const conversation of conversations) {
    (conversation.messages ?? []).forEach((message, index) => {
      if (message.role !== "model" || !message.examPaper?.html) return;
      pending.push({
        updateOne: {
          filter: { user: userId, conversationId: conversation._id, sourceMessageIndex: index },
          update: {
            $setOnInsert: {
              user: userId,
              conversationId: conversation._id,
              sourceMessageIndex: index,
              title: conversation.title || message.examPaper.filename || "آزمون ذخیره‌شده",
              subject: "آزمون ذخیره‌شده",
              paperHtml: message.examPaper.html,
              answerKeyHtml: message.answerKeyPaper?.html || "",
              legacy: true,
              questionCount: 0,
              totalScore: 0,
            },
          },
          upsert: true,
        },
      });
    });
  }
  if (pending.length) await ExamLibrary.bulkWrite(pending as never[], { ordered: false });
}

export async function listLibraryExams(_req: Request, res: Response): Promise<void> {
  const user = res.locals.user as AuthenticatedUser;
  await importLegacyExams(user._id);
  const exams = await ExamLibrary.find({ user: user._id })
    .select("_id title subject grade field duration totalScore questionCount legacy progress.status progress.answers progress.currentQuestion createdAt updatedAt")
    .sort({ updatedAt: -1 })
    .limit(200)
    .lean();
  res.json({
    ok: true,
    exams: exams.map((exam) => ({
      id: String(exam._id),
      title: exam.title,
      subject: exam.subject,
      grade: exam.grade,
      field: exam.field,
      duration: exam.duration,
      totalScore: exam.totalScore,
      questionCount: exam.questionCount,
      legacy: Boolean(exam.legacy),
      status: exam.progress?.status ?? "not_started",
      answeredCount: exam.progress?.answers instanceof Map
        ? exam.progress.answers.size
        : Object.keys(exam.progress?.answers ?? {}).length,
      currentQuestion: exam.progress?.currentQuestion ?? 1,
      createdAt: exam.createdAt,
      updatedAt: exam.updatedAt,
    })),
  });
}

export async function getLibraryExam(req: Request, res: Response): Promise<void> {
  const user = res.locals.user as AuthenticatedUser;
  const id = String(req.params.id ?? "");
  if (!mongoose.isValidObjectId(id)) throw new AppError(400, "INVALID_EXAM_ID", "شناسه آزمون معتبر نیست.");
  const exam = await ExamLibrary.findOne({ _id: id, user: user._id }).lean();
  if (!exam) throw new AppError(404, "EXAM_NOT_FOUND", "آزمون پیدا نشد.");
  const answers = exam.progress?.answers instanceof Map
    ? Object.fromEntries(exam.progress.answers)
    : exam.progress?.answers ?? {};
  res.json({
    ok: true,
    exam: {
      id: String(exam._id),
      title: exam.title,
      subject: exam.subject,
      grade: exam.grade,
      field: exam.field,
      duration: exam.duration,
      totalScore: exam.totalScore,
      questionCount: exam.questionCount,
      questions: exam.questions ?? [],
      answerKey: exam.answerKey ?? [],
      paperHtml: exam.paperHtml,
      answerKeyHtml: exam.answerKeyHtml,
      legacy: Boolean(exam.legacy),
      progress: {
        answers,
        currentQuestion: exam.progress?.currentQuestion ?? 1,
        status: exam.progress?.status ?? "not_started",
        startedAt: exam.progress?.startedAt ?? null,
        completedAt: exam.progress?.completedAt ?? null,
      },
    },
  });
}

export async function saveLibraryExamProgress(req: Request, res: Response): Promise<void> {
  const user = res.locals.user as AuthenticatedUser;
  const id = String(req.params.id ?? "");
  if (!mongoose.isValidObjectId(id)) throw new AppError(400, "INVALID_EXAM_ID", "شناسه آزمون معتبر نیست.");
  const parsedAnswers = req.body?.answers;
  const currentQuestion = Number(req.body?.currentQuestion ?? 1);
  const status = req.body?.status;
  if (!parsedAnswers || typeof parsedAnswers !== "object" || Array.isArray(parsedAnswers) ||
      !Number.isInteger(currentQuestion) || currentQuestion < 1 ||
      !["not_started", "in_progress", "completed"].includes(status)) {
    throw new AppError(400, "INVALID_EXAM_PROGRESS", "اطلاعات پیشرفت آزمون معتبر نیست.");
  }
  const answers: Record<string, string> = {};
  for (const [key, value] of Object.entries(parsedAnswers as Record<string, unknown>)) {
    if (!/^\d{1,2}$/.test(key) || typeof value !== "string" || value.length > 5000) {
      throw new AppError(400, "INVALID_EXAM_ANSWER", "یکی از پاسخ‌ها معتبر نیست.");
    }
    answers[key] = value;
  }
  const exam = await ExamLibrary.findOne({ _id: id, user: user._id });
  if (!exam) throw new AppError(404, "EXAM_NOT_FOUND", "آزمون پیدا نشد.");
  if (exam.legacy) throw new AppError(409, "LEGACY_EXAM_READ_ONLY", "این آزمون قدیمی فقط برای مشاهده و دریافت فایل در دسترس است.");
  const now = new Date();
  const progress = exam.progress!;
  progress.answers = answers as never;
  progress.currentQuestion = Math.min(currentQuestion, Math.max(1, exam.questionCount));
  progress.status = status;
  if (status !== "not_started" && !progress.startedAt) progress.startedAt = now;
  if (status === "completed") progress.completedAt = now;
  else progress.completedAt = null;
  await exam.save();
  res.json({ ok: true, status: progress.status, updatedAt: exam.updatedAt });
}
