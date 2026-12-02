import mongoose from "mongoose";

const { Schema, model } = mongoose;

const examLibrarySchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
    sourceMessageIndex: { type: Number, required: true, default: 0 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    subject: { type: String, required: true, trim: true, maxlength: 80 },
    grade: { type: String, default: "", maxlength: 80 },
    field: { type: String, default: "", maxlength: 80 },
    duration: { type: String, default: "", maxlength: 40 },
    totalScore: { type: Number, default: 0 },
    questionCount: { type: Number, default: 0 },
    questions: { type: [Schema.Types.Mixed], default: [] },
    answerKey: { type: [Schema.Types.Mixed], default: [] },
    paperHtml: { type: String, default: "" },
    answerKeyHtml: { type: String, default: "" },
    legacy: { type: Boolean, default: false },
    progress: {
      answers: { type: Map, of: String, default: {} },
      currentQuestion: { type: Number, default: 1 },
      status: { type: String, enum: ["not_started", "in_progress", "completed"], default: "not_started" },
      startedAt: { type: Date, default: null },
      completedAt: { type: Date, default: null },
    },
  },
  { timestamps: true },
);

examLibrarySchema.index({ user: 1, updatedAt: -1 });
examLibrarySchema.index({ user: 1, conversationId: 1, sourceMessageIndex: 1 }, { unique: true });

export const ExamLibrary = model("ExamLibrary", examLibrarySchema);
