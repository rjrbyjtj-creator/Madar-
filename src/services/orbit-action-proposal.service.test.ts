import test from "node:test";
import assert from "node:assert/strict";
import { parseOrbitActionProposal } from "./orbit-action-proposal.service.js";

test("accepts a bounded normalized pointer movement proposal", () => {
  assert.deepEqual(parseOrbitActionProposal({
    action: "move_pointer",
    x: 0,
    y: 1000,
    target: "دکمه ادامه",
    reason: "کاربر خواسته نشانگر به این دکمه منتقل شود",
  }), {
    action: "move_pointer",
    x: 0,
    y: 1000,
    target: "دکمه ادامه",
    reason: "کاربر خواسته نشانگر به این دکمه منتقل شود",
  });
});

test("accepts a primary click proposal with an explicit visible target", () => {
  assert.equal(parseOrbitActionProposal({
    action: "click_primary",
    target: "دکمه باز کردن تنظیمات",
    reason: "کاربر صریحاً درخواست باز کردن تنظیمات را داده است",
  })?.action, "click_primary");
});

test("rejects out-of-range coordinates and unknown action fields", () => {
  assert.equal(parseOrbitActionProposal({
    action: "move_pointer", x: 1001, y: 500, target: "هدف", reason: "دلیل",
  }), null);
  assert.equal(parseOrbitActionProposal({
    action: "click_primary", target: "هدف", reason: "دلیل", shell: "not-allowed",
  }), null);
  assert.equal(parseOrbitActionProposal({
    action: "type_text", text: "not-allowed", target: "هدف", reason: "دلیل",
  }), null);
});
