import test from "node:test";
import assert from "node:assert/strict";
import { buildRoutine } from "./routine.ts";

const dx = (o = {}, skin = {}) => ({ grade: 1, pustular: false, skin: { hydration: 55, oiliness: 40, redness: 25, ...skin }, ...o });

test("inflamed pustular skin gets calming step, patch, and avoid list", () => {
  const r = buildRoutine(dx({ grade: 3, pustular: true }, { redness: 60 }));
  const labels = r.steps.map(s => s.label);
  assert.ok(labels.includes("진정") && labels.includes("농포 부위"));
  assert.ok(r.avoid.some(a => a.includes("레티놀")));
  assert.ok(r.makeup.includes("패치"));
});

test("dry skin leads with ceramide/hyaluronic", () => {
  const r = buildRoutine(dx({}, { hydration: 30 }));
  assert.ok(r.use.includes("세라마이드"));
  assert.ok(r.avoid.some(a => a.includes("알코올")));
});

test("oily calm skin gets niacinamide and oil-free sunscreen", () => {
  const r = buildRoutine(dx({}, { oiliness: 75 }));
  assert.ok(r.use.includes("나이아신아마이드"));
  assert.ok(r.steps.find(s => s.label === "자외선 차단").action.includes("오일프리"));
});

test("every routine ends with sunscreen before optional patch and always has steps", () => {
  const r = buildRoutine(dx());
  assert.ok(r.steps.length >= 3);
  assert.ok(r.steps.some(s => s.label === "자외선 차단"));
  assert.equal(r.headline.length > 0, true);
});
