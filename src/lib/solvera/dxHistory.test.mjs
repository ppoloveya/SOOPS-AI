import test from "node:test";
import assert from "node:assert/strict";
import { normalizeHistory, compare, daysBetween, toRecord } from "./dxHistory.ts";

const rec = (o = {}) => ({ at: "2026-12-01T00:00:00Z", demo: false, acneType: "x", grade: 2, total: 6, hydration: 40, oiliness: 60, redness: 50, smoothness: 50, ...o });

test("normalizeHistory drops malformed rows and sorts by time", () => {
  const out = normalizeHistory([rec({ at: "2026-12-03T00:00:00Z" }), { grade: "x" }, null, rec({ at: "2026-12-01T00:00:00Z" })]);
  assert.equal(out.length, 2);
  assert.ok(Date.parse(out[0].at) < Date.parse(out[1].at));
  assert.deepEqual(normalizeHistory("nope"), []);
});

test("compare marks direction correctly", () => {
  const ch = compare(rec(), rec({ total: 3, grade: 1, redness: 30, hydration: 55, smoothness: 45, oiliness: 70 }));
  const by = Object.fromEntries(ch.map(c => [c.key, c]));
  assert.equal(by.total.better, true);
  assert.equal(by.grade.better, true);
  assert.equal(by.redness.better, true);
  assert.equal(by.hydration.better, true);
  assert.equal(by.smoothness.better, false);
  assert.equal(by.oiliness.better, null);
});

test("unchanged value is neutral", () => {
  assert.equal(compare(rec(), rec()).every(c => c.better === null), true);
});

test("daysBetween", () => {
  assert.equal(daysBetween("2026-12-01T00:00:00Z", "2026-12-15T00:00:00Z"), 14);
  assert.equal(daysBetween("2026-12-15T00:00:00Z", "2026-12-01T00:00:00Z"), 0);
});

test("toRecord sums lesion counts", () => {
  const r = toRecord({ acneType: "a", grade: 2, lesions: [{ count: 2 }, { count: 3 }], skin: { hydration: 1, oiliness: 2, redness: 3, smoothness: 4 } }, true, "2026-12-01T00:00:00Z");
  assert.equal(r.total, 5);
  assert.equal(r.demo, true);
});
