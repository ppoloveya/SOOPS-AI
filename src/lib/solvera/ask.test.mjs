import test from "node:test";
import assert from "node:assert/strict";
import { answerQuestion, parseDate, SUGGESTED_QUESTIONS } from "./ask.ts";
import { addDays, startExperiment } from "./experiment.ts";

const NONE_META = { intensity: "none", sweat: "none", environment: "none" };
const log = (n, date, score, sleepMinutes) => ({
  day: n, date, concernScores: { redness: score }, ampouleUsed: true,
  bedtime: "23:00", wakeTime: "07:00", sleepMinutes, sleepCategory: sleepMinutes >= 420 ? "overSeven" : "under5",
  emotions: ["calm"], emotionStressScore: 0, exerciseType: "none", exerciseMeta: NONE_META, contextFactors: [],
});
const START = "2026-11-01";
const TODAY = "2026-11-08";
// 11-01~11-07: 7시간 이상 잔 날(짝수 index)은 3점, 짧게 잔 날은 7점
const week = Array.from({ length: 7 }, (_, i) => log(i + 1, addDays(START, i), i % 2 === 0 ? 3 : 7, i % 2 === 0 ? 480 : 300));
const session = (logs = week, extra = {}) => ({
  version: 1, id: "t", startedAt: START, plantName: "x", skinType: "normal", sensitivity: 3,
  currentCondition: "same", showMenstrualFactor: false, selectedConcerns: ["redness"],
  baselineScores: { redness: 6 }, dailyLogs: logs, wateredDates: [], fertilizedDates: [], completed: false, ...extra,
});

test("dates in questions are understood", () => {
  assert.equal(parseDate("어제 왜 올랐어?", TODAY), "2026-11-07");
  assert.equal(parseDate("그저께는?", TODAY), "2026-11-06");
  assert.equal(parseDate("3일 전 점수", TODAY), "2026-11-05");
  assert.equal(parseDate("11월 3일에 왜", TODAY), "2026-11-03");
  assert.equal(parseDate("11/4 는", TODAY), "2026-11-04");
  assert.equal(parseDate("DAY 2는 어땠어", TODAY, session()), "2026-11-02");
  assert.equal(parseDate("그냥 궁금해", TODAY), null);
});

test("danger signs are sent to a doctor, never answered from the diary", () => {
  for (const q of ["얼굴이 너무 아파요", "고름이 나와", "열이 나고 부었어", "알레르기 같아"]) {
    const a = answerQuestion(q, session(), TODAY);
    assert.equal(a.kind, "safety", q);
    assert.match(a.text, /피부과 진료/);
  }
});

test("diagnosis and product-effect questions are refused", () => {
  for (const q of ["앰플 효과 있어?", "이거 무슨 병이야", "치료 방법 알려줘", "약 추천해줘"]) {
    const a = answerQuestion(q, session(), TODAY);
    assert.equal(a.kind, "refusal", q);
    assert.doesNotMatch(a.text, /효과가 있|낫게|치료할 수/);
  }
});

test("a high day is explained only by factors recorded in the diary, with a no-cause note", () => {
  const a = answerQuestion("어제 왜 올랐어?", session(), TODAY); // 11-07 = index 6 → 짝수 → 3점(낮음)
  assert.equal(a.kind, "answer");
  assert.match(a.text, /평소보다 높지 않았어요/);
  const b = answerQuestion("11월 6일 왜 올랐어?", session(), TODAY); // index 5 → 7점
  assert.equal(b.kind, "answer");
  assert.match(b.text, /함께 나타난 것/);
  assert.match(b.text, /원인이라고는 말할 수 없어요/);
  assert.deepEqual(b.evidence, ["2026-11-06"]);
});

test("a date without a record says it does not know instead of guessing", () => {
  const a = answerQuestion("10월 1일 왜 올랐어?", session(), TODAY);
  assert.equal(a.kind, "unknown");
  assert.match(a.text, /기록이 없어서 알 수 없어요/);
});

test("best and worst days, type, change, and next step come from the engine", () => {
  assert.match(answerQuestion("가장 편했던 날은?", session(), TODAY).text, /3\.0점/);
  assert.match(answerQuestion("가장 불편했던 날은?", session(), TODAY).text, /7\.0점/);
  assert.match(answerQuestion("나는 무슨 유형이야?", session(), TODAY).text, /동반형/);
  assert.match(answerQuestion("이번 주 뭐가 달라졌어?", session(), TODAY).text, /내 기록 기준/);
  assert.match(answerQuestion("오늘 뭐 하면 좋아?", session(), TODAY).text, /7일 뒤 이번 주와 같은 방식으로 비교하기/);
});

test("a factor question returns both group averages and the day lists as evidence", () => {
  const a = answerQuestion("수면은 어땠어?", session(), TODAY);
  assert.equal(a.kind, "answer");
  assert.match(a.text, /있던 날 \d+일은 평균/);
  assert.ok(a.evidence.length >= 4);
});

test("experiment questions report status and say when there is none", () => {
  assert.match(answerQuestion("실험 어떻게 돼가?", session(), TODAY).text, /진행 중인 실험이 없어요/);
  const exp = startExperiment({ key: "sleep_over7", label: "7시간 이상 수면", diff: -1.4 }, "2026-11-07");
  assert.match(answerQuestion("실험 어떻게 돼가?", session(week, { experiment: exp }), TODAY).text, /2\/7일차/);
});

test("too little data and unknown topics are honest, and the suggested questions all work", () => {
  assert.equal(answerQuestion("왜 올랐어", session([week[0]]), TODAY).kind, "unknown");
  assert.equal(answerQuestion("로또 번호 알려줘", session(), TODAY).kind, "unknown");
  assert.equal(answerQuestion("", session(), TODAY).kind, "unknown");
  for (const q of SUGGESTED_QUESTIONS) assert.equal(answerQuestion(q, session(), TODAY).kind, "answer", q);
});
