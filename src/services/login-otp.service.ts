import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { LoginOtp } from "../models/LoginOtp.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/errors.js";
import { EMAIL_RE, normalizeDigits, normalizePhone } from "../utils/normalize.js";
import { signAccessToken, TOKEN_TTL } from "../utils/token.js";
import { sendTelegramCode } from "./telegram.service.js";
import { toPublicUser, type PublicUser } from "./auth.service.js";

type Channel = "telegram";
const Challenge: any = LoginOtp;
const codeHash = (userId: string, channel: Channel, code: string) =>
  createHmac("sha256", env.JWT_SECRET).update("login:" + userId + ":" + channel + ":" + code).digest("hex");
const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a, "hex"), right = Buffer.from(b, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
};

async function findLoginUser(identifier: string): Promise<any | null> {
  const value = normalizeDigits(identifier).trim().toLowerCase();
  if (!value || value.length > 254) return null;
  if (EMAIL_RE.test(value)) return User.findOne({ email: value }).select("name email phone role isActive isEmailVerified isTelegramVerified telegramChatId telegramUsername schoolName officialSchoolName grade fieldOfStudy createdAt");
  const phone = normalizePhone(value);
  if (phone) return User.findOne({ phone }).select("name email phone role isActive isEmailVerified isTelegramVerified telegramChatId telegramUsername schoolName officialSchoolName grade fieldOfStudy createdAt");
  const handle = value.replace(/^@/, "");
  return User.findOne({ telegramUsername: handle }).select("name email phone role isActive isEmailVerified isTelegramVerified telegramChatId telegramUsername schoolName officialSchoolName grade fieldOfStudy createdAt");
}

export async function requestLoginCode(input: { identifier: string; channel: Channel }): Promise<{ resendAfter: number; expiresIn: number; destination: string }> {
  const user = await findLoginUser(input.identifier);
  const eligible = !!user && user.isActive && !!user.telegramChatId && user.isTelegramVerified === true;
  if (!eligible) return {
    resendAfter: env.OTP_RESEND_SECONDS,
    expiresIn: env.OTP_EXPIRES_MINUTES * 60,
    destination: "تلگرام متصل به حساب",
  };

  const now = new Date();
  const previous = await Challenge.findOne({ userId: user._id, channel: input.channel, consumedAt: null })
    .sort({ issuedAt: -1 }).select("issuedAt").lean();
  if (previous) {
    const elapsed = Math.floor((now.getTime() - previous.issuedAt.getTime()) / 1000);
    if (elapsed < env.OTP_RESEND_SECONDS) {
      const retryAfter = env.OTP_RESEND_SECONDS - elapsed;
      throw new AppError(429, "OTP_COOLDOWN", `بعد از ${retryAfter} ثانیه می‌تونی دوباره کد بگیری.`, { retryAfter });
    }
  }

  await Challenge.updateMany({ userId: user._id, channel: input.channel, consumedAt: null }, { $set: { consumedAt: now } });
  const code = String(randomInt(100_000, 1_000_000));
  const challenge = await Challenge.create({
    userId: user._id, channel: input.channel,
    codeHash: codeHash(String(user._id), input.channel, code),
    issuedAt: now,
    expiresAt: new Date(now.getTime() + env.OTP_EXPIRES_MINUTES * 60_000),
    cleanupAt: new Date(now.getTime() + 20 * 60_000),
  });
  try {
    await sendTelegramCode(user.telegramChatId, code, env.OTP_EXPIRES_MINUTES);
  } catch (error) {
    await Challenge.deleteOne({ _id: challenge._id });
    throw error;
  }
  return {
    resendAfter: env.OTP_RESEND_SECONDS,
    expiresIn: env.OTP_EXPIRES_MINUTES * 60,
    destination: "تلگرام متصل به حساب",
  };
}

export async function verifyLoginCode(input: { identifier: string; channel: Channel; code: string; remember: boolean }): Promise<{ token: string; user: PublicUser }> {
  const user = await findLoginUser(input.identifier);
  if (!user || !user.isActive || !user.telegramChatId || user.isTelegramVerified !== true) {
    throw new AppError(400, "INVALID_CODE", "کد اشتباه است یا منقضی شده. دوباره امتحان کن.");
  }
  const now = new Date();
  const candidate = await Challenge.findOne({
    userId: user._id, channel: input.channel, consumedAt: null, expiresAt: { $gt: now },
  }).sort({ issuedAt: -1 }).select("+codeHash attempts");
  if (!candidate) throw new AppError(400, "OTP_NOT_FOUND", "کدی برای این حساب فعال نیست یا منقضی شده. کد جدید بگیر.");

  const attempt = await Challenge.findOneAndUpdate(
    { _id: candidate._id, consumedAt: null, attempts: { $lt: 5 }, expiresAt: { $gt: now } },
    { $inc: { attempts: 1 } }, { new: true },
  ).select("+codeHash attempts");
  if (!attempt) throw new AppError(429, "OTP_ATTEMPTS_EXCEEDED", "تعداد تلاش‌های اشتباه زیاد بود. کد جدید بگیر.");
  if (!safeEqual(attempt.codeHash, codeHash(String(user._id), input.channel, input.code))) {
    throw new AppError(400, "INVALID_CODE", "کد اشتباه است. دوباره امتحان کن.", { attemptsLeft: Math.max(0, 5 - attempt.attempts) });
  }
  const consumed = await Challenge.updateOne({ _id: attempt._id, consumedAt: null }, { $set: { consumedAt: now } });
  if (consumed.modifiedCount !== 1) throw new AppError(400, "OTP_ALREADY_USED", "این کد قبلاً استفاده شده است.");
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: now } });
  const token = signAccessToken(
    { id: String(user._id), role: user.role },
    input.remember ? TOKEN_TTL.remember : TOKEN_TTL.session,
  );
  const freshUser = await User.findById(user._id);
  if (!freshUser) throw new AppError(404, "USER_NOT_FOUND", "حساب کاربری پیدا نشد.");
  return { token, user: toPublicUser(freshUser) };
}
