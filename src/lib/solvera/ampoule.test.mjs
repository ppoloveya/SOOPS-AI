import test from "node:test";
import assert from "node:assert/strict";
import { ampouleFit, inAmpoule, AMPOULE } from "./ampoule.ts";

const ok = { grade: 1, pustular: false, referral: "홈케어로 지켜봐도 됨" };

test("mild home-care skin gets the ampoule step with only verified ingredients", () => {
  const f = ampouleFit(ok);
  assert.ok(f);
  assert.deepEqual(f.ingredients, [...AMPOULE.keyIngredients]);
  assert.ok(!/(개선|치료해|효과가 있)/.test(f.action));
  assert.ok(f.note.includes("치료제가 아니"));
});

test("doctor-first, pustular or severe skin never gets a product step", () => {
  assert.equal(ampouleFit({ ...ok, referral: "피부과 진료 권장" }), null);
  assert.equal(ampouleFit({ ...ok, referral: "빨리 피부과 진료 필요" }), null);
  assert.equal(ampouleFit({ ...ok, pustular: true }), null);
  assert.equal(ampouleFit({ ...ok, grade: 3 }), null);
});

test("ingredient match only flags real ampoule ingredients", () => {
  assert.equal(inAmpoule("지리산 찔레꽃 추출물"), true);
  assert.equal(inAmpoule("판테놀"), false);
  assert.equal(inAmpoule("세라마이드"), false);
});
