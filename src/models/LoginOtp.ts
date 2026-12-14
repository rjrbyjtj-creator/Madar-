import mongoose, { type InferSchemaType } from "mongoose";

const { Schema, model } = mongoose;
const loginOtpSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  channel: { type: String, enum: ["email", "telegram"], required: true },
  codeHash: { type: String, required: true, select: false },
  attempts: { type: Number, default: 0, min: 0 },
  issuedAt: { type: Date, default: Date.now },
  expiresAt: { type: Date, required: true },
  consumedAt: { type: Date, default: null },
  cleanupAt: { type: Date, required: true, index: { expires: 0 } },
}, { timestamps: true, versionKey: false });
loginOtpSchema.index({ userId: 1, channel: 1, issuedAt: -1 });
export type LoginOtpDocument = InferSchemaType<typeof loginOtpSchema>;
export const LoginOtp = model<LoginOtpDocument>("LoginOtp", loginOtpSchema);
