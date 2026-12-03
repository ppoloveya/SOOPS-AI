import test from "node:test";
import assert from "node:assert/strict";
import { uvWord, pmWord, humidityWord, gauges, careTips, pickToday } from "./todayCare.ts";

const w = (o = {}) => ({ uv: 4, temp: 18, humidity: 55, pm25: 10, ...o });

test("level words follow WHO UV and Korean PM2.5 bands", () => {
  assert.equal(uvWord(2).word, "낮음"); assert.equal(uvWord(6).word, "높음"); assert.equal(uvWord(9).word, "매우 높음"); assert.equal(uvWord(11).word, "위험");
  assert.equal(pmWord(15).word, "좋음"); assert.equal(pmWord(36).word, "나쁨"); assert.equal(pmWord(80).word, "매우 나쁨");
  assert.equal(humidityWord(30).word, "건조"); assert.equal(humidityWord(50).word, "쾌적"); assert.equal(humidityWord(80).word, "습함");
});

test("gauges omit PM2.5 when missing", () => {
  assert.equal(gauges(w()).length, 4);
  assert.equal(gauges(w({ pm25: undefined })).length, 3);
});

test("strong UV and bad dust lead the tips, capped at 4", () => {
  const t = careTips(w({ uv: 9, pm25: 80, humidity: 30, temp: 30 }), { hydration: 40, oiliness: 70, redness: 60 });
  assert.equal(t.length, 4);
  assert.ok(t[0].text.includes("자외선"));
  assert.ok(t[1].text.includes("미세먼지"));
});

test("calm day returns one fallback tip", () => {
  const t = careTips(w({ uv: 1, pm25: 8, humidity: 50, temp: 18 }));
  assert.equal(t.length, 1);
});

test("skin-aware tip appears for red skin under sun", () => {
  assert.ok(careTips(w({ uv: 4 }), { hydration: 50, oiliness: 40, redness: 70 }).some(x => x.text.includes("붉은 기")));
});

test("pickToday takes latest date or null", () => {
  assert.equal(pickToday({}), null);
  assert.equal(pickToday({ "2026-12-02": w({ uv: 1 }), "2026-12-03": w({ uv: 2 }) }).uv, 2);
});
