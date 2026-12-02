import test from "node:test";
import assert from "node:assert/strict";
import { DIAGNOSIS_SCHEMA, IMAGE_B64_MAX, gradeInfo, normalizeDiagnosis, userPrompt, validateDiagnoseInput } from "./diagnosis.ts";

const IMG = "A".repeat(200);

test("a well-formed model answer is kept as is", () => {
  const d = normalizeDiagnosis({
    image_usable: true, image_issue: "", acne_type: "화농성 여드름", is_pustular: true, iga_grade: 3,
    confidence: "보통", lesions: [{ type: "농포", count: 6, location: "오른쪽 볼" }],
    findings: "볼에 농포가 보여요.", note_reflection: "통증을 반영했어요.", doctor_comment: "짜지 마세요.",
    skin_condition: { hydration: 35, oiliness: 80, redness: 60, smoothness: 40, skin_type: "복합성", basis: "볼은 각질, T존은 번들거려요." },
    other_conditions: [{ name: "확장된 모공", level: "중간", note: "볼 모공이 커 보여요." }],
    action_plan: [{ when: "오늘 밤", action: "약산성 클렌저로 30초 세안", why: "자극을 줄여요." }], avoid: ["손으로 만지기"], referral: "피부과 진료 권장", referral_reason: "농포가 많아요.",
  });
  assert.equal(d.usable, true);
  assert.equal(d.acneType, "화농성 여드름");
  assert.equal(d.grade, 3);
  assert.equal(d.gradeLabel, "중등도");
  assert.deepEqual(d.lesions, [{ type: "농포", count: 6, location: "오른쪽 볼" }]);
  assert.equal(d.referral, "피부과 진료 권장");
  assert.deepEqual(d.skin, { hydration: 35, hydrationLabel: "건조한 편", oiliness: 80, oilLabel: "많음", redness: 60, rednessLabel: "뚜렷함", smoothness: 40, skinType: "복합성", basis: "볼은 각질, T존은 번들거려요." });
  assert.deepEqual(d.others, [{ name: "확장된 모공", level: "중간", note: "볼 모공이 커 보여요." }]);
  assert.deepEqual(d.plan, [{ when: "오늘 밤", action: "약산성 클렌저로 30초 세안", why: "자극을 줄여요." }]);
});

test("skin scores are clamped and their words always match the number", () => {
  const d = normalizeDiagnosis({ skin_condition: { hydration: 140, oiliness: -5, redness: "x", skin_type: "외계인" },
    action_plan: [{ when: "언젠가", action: "보습" }, { when: "오늘 밤", action: "" }], other_conditions: [{ level: "심함" }] });
  assert.equal(d.skin.hydration, 100);
  assert.equal(d.skin.hydrationLabel, "촉촉함");
  assert.equal(d.skin.oiliness, 0);
  assert.equal(d.skin.oilLabel, "유분 적음");
  assert.equal(d.skin.redness, 0);
  assert.equal(d.skin.skinType, "복합성");
  assert.deepEqual(d.plan, [{ when: "매일", action: "보습", why: "" }]);
  assert.deepEqual(d.others, []);
});

test("out-of-range or unknown values fall back to conservative defaults", () => {
  const d = normalizeDiagnosis({ iga_grade: 9, acne_type: "무좀", confidence: "확실", referral: "괜찮음",
    lesions: [{ type: "모름", count: 3 }, { type: "구진", count: -4, location: 7 }] });
  assert.equal(d.usable, false);
  assert.equal(d.grade, 4);
  assert.equal(d.acneType, "여드름으로 보기 어려움");
  assert.equal(d.confidence, "낮음");
  assert.equal(d.referral, "피부과 진료 권장");
  assert.deepEqual(d.lesions, [{ type: "구진", count: 0, location: "" }]);
});

test("lesion spots keep only valid 0~1 positions and known types", () => {
  const d = normalizeDiagnosis({ image_usable: true, spots: [
    { type: "농포", x: 0.4, y: 0.6, r: 0.04 }, { type: "농포", x: 1.4, y: 0.2 }, { type: "모름", x: 0.1, y: 0.1 }, { type: "구진", x: "0.5", y: 0.5 }, null,
  ] });
  assert.deepEqual(d.spots, [{ type: "농포", x: 0.4, y: 0.6, r: 0.04 }]);
  assert.equal(normalizeDiagnosis({ image_usable: true, spots: [{ type: "구진", x: 0.5, y: 0.5 }] }).spots[0].r, 0.03);
  assert.equal(normalizeDiagnosis({ image_usable: true, spots: [{ type: "구진", x: 0.5, y: 0.5, r: 3 }] }).spots[0].r, 0.25);
  const many = normalizeDiagnosis({ image_usable: true, spots: Array.from({ length: 40 }, () => ({ type: "구진", x: 0.5, y: 0.5 })) });
  assert.equal(many.spots.length, 24);
  assert.deepEqual(normalizeDiagnosis({ image_usable: false, spots: [{ type: "농포", x: 0.4, y: 0.6 }] }).spots, []);
});

test("pus-filled lesions mark the result as pustular even if the flag is missing", () => {
  const d = normalizeDiagnosis({ image_usable: true, lesions: [{ type: "농포", count: 2, location: "턱" }] });
  assert.equal(d.pustular, true);
});

test("garbage input never throws", () => {
  for (const raw of [null, undefined, 3, "x", []]) assert.equal(normalizeDiagnosis(raw).grade, 0);
});

test("grade info clamps and rounds", () => {
  assert.equal(gradeInfo(-1).grade, 0);
  assert.equal(gradeInfo(2.4).label, "경증");
  assert.equal(gradeInfo(7).label, "중증");
});

test("requests need consent, a photo and a sane size", () => {
  assert.throws(() => validateDiagnoseInput({ image: IMG }), /동의/);
  assert.throws(() => validateDiagnoseInput({ consent: true }), /사진이 없어요/);
  assert.throws(() => validateDiagnoseInput({ consent: true, image: "A".repeat(IMAGE_B64_MAX + 1) }), /너무 커요/);
  assert.throws(() => validateDiagnoseInput({ consent: true, image: IMG + "<script>" }), /형식/);
  const ok = validateDiagnoseInput({ consent: true, image: IMG, mediaType: "image/gif", note: "  아파요 ".repeat(200) });
  assert.equal(ok.mediaType, "image/jpeg");
  assert.ok(ok.note.length <= 600);
});

test("the prompt quotes the user's note or says there is none", () => {
  assert.match(userPrompt("볼이 욱신거려요"), /볼이 욱신거려요/);
  assert.match(userPrompt(""), /사진만/);
});

test("every schema property is required (structured outputs needs it)", () => {
  assert.deepEqual([...DIAGNOSIS_SCHEMA.required].sort(), Object.keys(DIAGNOSIS_SCHEMA.properties).sort());
});

test("every demo case survives normalization intact (no field falls back)", async () => {
  const { DEMO_CASES } = await import("./demoCases.ts");
  for (const c of DEMO_CASES) {
    const d = normalizeDiagnosis(c.raw);
    assert.equal(d.usable, true, c.id);
    assert.equal(d.acneType, c.raw.acne_type, c.id);
    assert.equal(d.grade, c.raw.iga_grade, c.id);
    assert.equal(d.spots.length, c.raw.spots.length, c.id);
    assert.equal(d.plan.length, c.raw.action_plan.length, c.id);
    assert.equal(d.others.length, c.raw.other_conditions.length, c.id);
    assert.equal(d.skin.skinType, c.raw.skin_condition.skin_type, c.id);
    assert.equal(d.referral, c.raw.referral, c.id);
    assert.ok(c.note.length <= 600 && c.photo.startsWith("/demo/"), c.id);
  }
});
