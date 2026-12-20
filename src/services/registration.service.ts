import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { RegistrationOtp } from "../models/RegistrationOtp.js";
import { User } from "../models/User.js";
import { AppError, isDuplicateKeyError } from "../utils/errors.js";
import { hashPassword } from "../utils/security.js";
import { signAccessToken, TOKEN_TTL } from "../utils/token.js";
import { toPublicUser, type PublicUser } from "./auth.service.js";
import { sendEmailCode } from "./email.service.js";

type Input = { channel: "email"; email: string; name: string; pass: string };
const hash = (email: string, code: string) =>
  createHmac("sha256", env.JWT_SECRET).update("signup:" + email + ":" + code).digest("hex");

export async function requestRegistrationCode(input: Input): Promise<{ resendAfter: number; expiresIn: number }> {
  if (await User.exists({ email: input.email })) {
    throw new AppError(409, "EMAIL_TAKEN", "این ایمیل قبلاً ثبت‌نام کرده. وارد شو.");
  }
  const last = await RegistrationOtp.findOne({ email: input.email, channel: "email", consumedAt: null })
    .sort({ issuedAt: -1 }).select("issuedAt").lean();
  if (last) {
    const wait = Math.ceil(env.OTP_RESEND_SECONDS - (Date.now() - last.issuedAt.getTime()) / 1000);
    if (wait > 0) throw new AppError(429, "OTP_COOLDOWN", `بعد از ${wait} ثانیه می‌تونی دوباره کد بگیری.`, { retryAfter: wait });
  }
  const code = String(randomInt(100000, 1000000));
  await RegistrationOtp.updateMany({ email: input.email, channel: "email", consumedAt: null }, { $set: { consumedAt: new Date() } });
  const doc = await RegistrationOtp.create({
    email: input.email, channel: "email", destination: input.email,
    codeHash: hash(input.email, code),
    registrationData: { name: input.name, email: input.email, passwordHash: await hashPassword(input.pass) },
    expiresAt: new Date(Date.now() + env.OTP_EXPIRES_MINUTES * 60000),
  });
  try {
    await sendEmailCode(input.email, code, env.OTP_EXPIRES_MINUTES);
  } catch (error) {
    await RegistrationOtp.deleteOne({ _id: doc._id });
    throw error;
  }
  return { resendAfter: env.OTP_RESEND_SECONDS, expiresIn: env.OTP_EXPIRES_MINUTES * 60 };
}

export async function completeRegistration(input: { email: string; code: string }): Promise<{ token: string; user: PublicUser }> {
  const doc = await RegistrationOtp.findOne({
    email: input.email, channel: "email", consumedAt: null, expiresAt: { $gt: new Date() },
  }).sort({ issuedAt: -1 }).select("+codeHash +registrationData");
  if (!doc) throw new AppError(400, "OTP_NOT_FOUND", "کد فعال نیست یا منقضی شده. کد جدید بگیر.");
  const attempt = doc as typeof doc & { attempts: number; registrationData: Record<string, any> };
  if (attempt.attempts >= 5) throw new AppError(429, "OTP_ATTEMPTS_EXCEEDED", "تعداد تلاش‌های اشتباه زیاد بود. کد جدید بگیر.");
  const expected = Buffer.from(hash(input.email, input.code), "hex");
  const actual = Buffer.from(doc.codeHash, "hex");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await RegistrationOtp.updateOne({ _id: doc._id }, { $inc: { attempts: 1 } });
    throw new AppError(400, "INVALID_CODE", "کد اشتباه است. دوباره امتحان کن.");
  }
  try {
    const user = await User.create({
      ...attempt.registrationData,
      isEmailVerified: true,
      isPhoneVerified: false,
      isTelegramVerified: false,
    });
    await RegistrationOtp.updateOne({ _id: doc._id }, { $set: { consumedAt: new Date() } });
    const token = signAccessToken({ id: String(user._id), role: user.role }, TOKEN_TTL.default);
    return { token, user: toPublicUser(user) };
  } catch (error) {
    if (isDuplicateKeyError(error)) throw new AppError(409, "ALREADY_REGISTERED", "با این ایمیل قبلاً ثبت‌نام شده. وارد شو.");
    throw error;
  }
}
