import test from "node:test";
import assert from "node:assert/strict";
import { PHOTO_MAX_SIDE, comparePair, fitWithin, isPhotoDate } from "./photos.ts";

test("large photos are scaled down to the long side limit and keep their shape", () => {
  assert.deepEqual(fitWithin(4000, 3000), { width: PHOTO_MAX_SIDE, height: 768 });
  assert.deepEqual(fitWithin(3000, 4000), { width: 768, height: PHOTO_MAX_SIDE });
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 });
  assert.deepEqual(fitWithin(1024, 1024), { width: 1024, height: 1024 });
});

test("empty or invalid sizes never produce a drawing size", () => {
  assert.deepEqual(fitWithin(0, 500), { width: 0, height: 0 });
  assert.deepEqual(fitWithin(500, -1), { width: 0, height: 0 });
});

test("the comparison uses the oldest and the newest photo and needs at least two", () => {
  assert.equal(comparePair([]), null);
  assert.equal(comparePair([{ date: "2026-11-01" }]), null);
  const pair = comparePair([{ date: "2026-11-05" }, { date: "2026-11-01" }, { date: "2026-11-09" }]);
  assert.equal(pair.first.date, "2026-11-01");
  assert.equal(pair.latest.date, "2026-11-09");
});

test("only ISO dates are accepted as photo keys", () => {
  assert.equal(isPhotoDate("2026-11-28"), true);
  for (const bad of ["", "2026-1-5", "11-28", "yesterday", "../x"]) assert.equal(isPhotoDate(bad), false, bad);
});
