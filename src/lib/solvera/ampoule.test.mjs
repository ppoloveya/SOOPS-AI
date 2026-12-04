import test from "node:test";
import assert from "node:assert/strict";
import { ampouleFit, ampouleLink, inAmpoule, AMPOULE } from "./ampoule.ts";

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

const skin = { hydration: 35, oiliness: 40, redness: 55 };

test("link card always exists: use for home care, later (no usage advice) for doctor-first", () => {
  const u = ampouleLink({ ...ok, skin });
  assert.equal(u.mode, "use");
  assert.ok(u.body.includes("수분 35") && u.body.includes("홍조 55"));
  const l = ampouleLink({ ...ok, pustular: true, referral: "피부과 진료 권장", skin });
  assert.equal(l.mode, "later");
  assert.ok(l.body.includes("권하지 않아요"));
  assert.ok(!/(개선|치료해)/.test(u.body + l.body));
});
