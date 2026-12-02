import test from "node:test";
import assert from "node:assert/strict";
import { bounds, circleOutline, outlineLesion, outlinePath } from "./lesionOutline.ts";

/** 살색 바탕에 붉은 타원 하나를 그린 가짜 사진. */
function skin(width, height, blob) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4;
    const inside = blob && ((x - blob.cx) / blob.rx) ** 2 + ((y - blob.cy) / blob.ry) ** 2 <= 1;
    data[i] = inside ? 200 : 214; data[i + 1] = inside ? 110 : 178; data[i + 2] = inside ? 120 : 160; data[i + 3] = 255;
  }
  return { data, width, height };
}

test("finds the red blob and follows its real (oval) shape", () => {
  const img = skin(120, 100, { cx: 60, cy: 50, rx: 14, ry: 8 });
  const o = outlineLesion(img, 57, 52, 10);
  assert.equal(o.found, true);
  assert.ok(Math.abs(o.cx - 60) < 1.5 && Math.abs(o.cy - 50) < 1.5);
  const b = bounds(o.points);
  assert.ok(Math.abs((b.maxX - b.minX) - 28) < 4, `width ${b.maxX - b.minX}`);
  assert.ok(Math.abs((b.maxY - b.minY) - 16) < 4, `height ${b.maxY - b.minY}`);
});

test("plain skin with nothing red falls back to a circle of the given size", () => {
  const o = outlineLesion(skin(80, 80), 40, 40, 6);
  assert.equal(o.found, false);
  const b = bounds(o.points);
  assert.ok(Math.abs((b.maxX - b.minX) - 12) < 0.5);
});

test("points near the photo edge never read outside the image", () => {
  const img = skin(40, 40, { cx: 2, cy: 2, rx: 5, ry: 5 });
  assert.doesNotThrow(() => outlineLesion(img, 1, 1, 12));
  assert.doesNotThrow(() => outlineLesion(img, 39, 39, 30));
});

test("the svg path is closed and starts with a move", () => {
  const d = outlinePath(circleOutline(10, 10, 5).points);
  assert.match(d, /^M[\d.]+ [\d.]+ Q/);
  assert.match(d, / Z$/);
  assert.equal(outlinePath([[0, 0], [1, 1]]), "");
});
