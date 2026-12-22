import test from "node:test";
import assert from "node:assert/strict";
import { parseOrbitActionProposal } from "./orbit-action-proposal.service.js";

test("accepts bounded pointer movement and explicit visible click proposals", () => {
  assert.equal(parseOrbitActionProposal({ action: "move_pointer", x: 0, y: 1000, target: "دکمه ادامه", reason: "درخواست کاربر", confirmation: "نشانگر به مختصات هدف منتقل شود؟" })?.action, "move_pointer");
  assert.equal(parseOrbitActionProposal({ action: "click_primary", x: 500, y: 300, target: "دکمه تنظیمات", reason: "درخواست روشن کاربر", confirmation: "روی دکمه تنظیمات کلیک شود؟" })?.action, "click_primary");
  assert.equal(parseOrbitActionProposal({ action: "click_primary", target: "دکمه تنظیمات", reason: "درخواست روشن کاربر" }), null);
  assert.equal(parseOrbitActionProposal({ action: "click_primary", x: 500, y: 300, target: "ارسال پیام", reason: "درخواست روشن کاربر", confirmation: "ارسال پیام انجام شود؟" }), null);
});
test("accepts only allowlisted app launch, Google search, and HTTP(S) URL proposals", () => {
  assert.equal(parseOrbitActionProposal({ action: "open_app", app_id: "chrome", reason: "بازکردن مرورگر" })?.action, "open_app");
  assert.equal(parseOrbitActionProposal({ action: "google_search", query: "هوش مصنوعی", reason: "جست‌وجوی درخواستی" })?.action, "google_search");
  assert.equal(parseOrbitActionProposal({ action: "open_url", url: "https://example.com", reason: "بازکردن سایت" })?.action, "open_url");
  assert.equal(parseOrbitActionProposal({ action: "open_app", app_id: "powershell", reason: "bad" }), null);
  assert.equal(parseOrbitActionProposal({ action: "open_url", url: "javascript:alert(1)", reason: "bad" }), null);
});
test("rejects out-of-range coordinates, unknown actions, and extra fields", () => {
  assert.equal(parseOrbitActionProposal({ action: "move_pointer", x: 1001, y: 500, target: "هدف", reason: "دلیل", confirmation: "حرکت نشانگر تأیید شود؟" }), null);
  assert.equal(parseOrbitActionProposal({ action: "click_primary", target: "هدف", reason: "دلیل", shell: "not-allowed" }), null);
  assert.equal(parseOrbitActionProposal({ action: "type_text", text: "not-allowed", target: "هدف", reason: "دلیل" }), null);
});

test("accepts bounded Chrome tab navigation, inspection, and textbox proposals", () => {
  assert.equal(parseOrbitActionProposal({ action: "browser_start", reason: "شروع مرورگر" })?.action, "browser_start");
  assert.equal(parseOrbitActionProposal({ action: "browser_list_tabs", reason: "دیدن تب‌ها" })?.action, "browser_list_tabs");
  assert.equal(parseOrbitActionProposal({ action: "browser_navigate", target_id: "tab-123", url: "https://web.telegram.org/", reason: "بازکردن تلگرام وب" })?.action, "browser_navigate");
  assert.equal(parseOrbitActionProposal({ action: "browser_inspect", target_id: "tab-123", reason: "بررسی کادرهای صفحه" })?.action, "browser_inspect");
  assert.equal(parseOrbitActionProposal({ action: "browser_fill_textbox", target_id: "tab-123", index: 2, text: "سلام", reason: "نوشتن پیش‌نویس پیام" })?.action, "browser_fill_textbox");
  assert.equal(parseOrbitActionProposal({ action: "browser_navigate", target_id: "bad id", url: "https://example.com", reason: "bad" }), null);
  assert.equal(parseOrbitActionProposal({ action: "browser_fill_textbox", target_id: "tab-123", index: 60, text: "x", reason: "bad" }), null);
  assert.equal(parseOrbitActionProposal({ action: "browser_fill_textbox", target_id: "tab-123", index: 0, text: "x".repeat(5001), reason: "bad" }), null);
});

test("requires a bounded recipient-and-message confirmation for browser button clicks", () => {
  const valid = { action: "browser_click_control", target_id: "tab-123", index: 1, label: "ارسال", confirmation: "گیرنده: سارا | متن پیام: سلام، حالت چطوره؟", reason: "ارسال پیام درخواستی کاربر" };
  assert.equal(parseOrbitActionProposal(valid)?.action, "browser_click_control");
  assert.equal(parseOrbitActionProposal({ ...valid, confirmation: "ارسال" }), null);
  assert.equal(parseOrbitActionProposal({ ...valid, index: 60 }), null);
  assert.equal(parseOrbitActionProposal({ ...valid, label: "" }), null);
  assert.equal(parseOrbitActionProposal({ ...valid, shell: "not-allowed" }), null);
});
