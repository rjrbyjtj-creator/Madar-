import mongoose from "mongoose";

const { Schema, model } = mongoose;

const advisorRecordSchema = new Schema({
  id: { type: String, required: true, trim: true, maxlength: 64 },
  type: { type: String, enum: ["video", "task", "grade", "mock"], required: true },
  date: { type: String, required: true, match: /^\\d{4}-\\d{2}-\\d{2}$/ },
  subject: { type: String, trim: true, maxlength: 60, default: "" },
  title: { type: String, trim: true, maxlength: 160, default: "" },
  topic: { type: String, trim: true, maxlength: 100, default: "" },
  provider: { type: String, trim: true, maxlength: 24, default: "" },
  dueDate: { type: String, trim: true, maxlength: 10, default: "" },
  status: { type: String, trim: true, maxlength: 24, default: "" },
  watchedMinutes: { type: Number, min: 0, max: 10000, default: null },
  totalMinutes: { type: Number, min: 0, max: 10000, default: null },
  score: { type: Number, min: 0, max: 10000, default: null },
  outOf: { type: Number, min: 0.01, max: 10000, default: null },
  totalScore: { type: Number, min: 0, max: 10000, default: null },
  regionScore: { type: Number, min: 0, max: 10000, default: null },
  note: { type: String, trim: true, maxlength: 1000, default: "" },
}, { _id: false });

const studentAdvisorMemorySchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  records: { type: [advisorRecordSchema], default: [] },
}, { timestamps: true, versionKey: false });

export const StudentAdvisorMemory = model("StudentAdvisorMemory", studentAdvisorMemorySchema);
