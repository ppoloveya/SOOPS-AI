/**
 * 물어보기. 내 기록에 대한 질문에 분석 엔진의 숫자와 근거 날짜로만 답한다(규칙 기반, 언어 모델 없음).
 * 원칙(PRD 6장): 기록 대화에서는 진단·치료·제품 효과를 말하지 않고(사진 진단은 /diagnosis), 위험 신호는 병원 안내로 돌리고, 근거가 없으면 "아직 몰라요"라고 답한다.
 * 나중에 언어 모델을 붙이더라도 이 파일이 만든 구조화된 답(숫자와 날짜)만 문장으로 풀어 쓰게 한다.
 */
import type { DailyLog, RecoverySession } from "./types.ts";
import { CONTEXT_LABEL, EMOTION_LABEL, EXERCISE_LABEL } from "./types.ts";
import {
  analysisLogs, bestAndWorstDays, changeHeadline, dailyDiscomfort, lifestyleFactors, nextAction, recoveryType,
  type LifestyleFactor,
} from "./analysis.ts";
import { addDays } from "./experiment.ts";
import { experimentResult, experimentStatus, experimentTitle } from "./experiment.ts";

export type AnswerKind = "answer" | "unknown" | "refusal" | "safety";

export interface Answer {
  kind: AnswerKind;
  text: string;
  /** 답에 쓴 기록 날짜 */
  evidence: string[];
}

export const SUGGESTED_QUESTIONS = [
  "이번 주 뭐가 달라졌어?",
  "어제 왜 올랐어?",
  "가장 편했던 날은?",
  "나는 무슨 유형이야?",
  "오늘 뭐 하면 좋아?",
] as const;

const SAFETY = /(통증|아파|아프|따갑|열이|고름|진물|부어|부었|붓|출혈|피가 나|염증|알레르기|두드러기|물집|숨쉬)/;
const REFUSE = /(앰플.*(효과|좋아|낫|도움|때문)|효과가? ?(있|없)|치료|진단|무슨 병|병인|처방|약 ?(추천|먹)|제품 ?추천|의사)/;

const safetyAnswer = (): Answer => ({
  kind: "safety",
  text: "심한 통증, 열감, 고름이나 진물, 얼굴이 붓는 증상, 알레르기 반응이 있다면 이 앱의 기록으로 판단하지 말고 피부과 진료를 먼저 받아보세요.",
  evidence: [],
});

const refusalAnswer = (): Answer => ({
  kind: "refusal",
  text: "여드름 유형과 단계는 첫 화면의 'AI 피부 진단'에서 사진으로 확인해 보세요. 여기서는 내 기록에서 달라진 점이나 요인별 차이는 알려드릴 수 있어요. 예: \"이번 주 뭐가 달라졌어?\"",
  evidence: [],
});

const unknownAnswer = (why: string): Answer => ({
  kind: "unknown",
  text: `${why} 이렇게 물어보세요: ${SUGGESTED_QUESTIONS.slice(0, 3).map(q => `"${q}"`).join(", ")}`,
  evidence: [],
});

/** 질문에서 날짜를 찾는다. 상대 표현(어제 등), 월/일, 날짜 표기, 현재 주기의 N일차를 지원한다. */
export function parseDate(question: string, today: string, session?: RecoverySession): string | null {
  const q = question.replace(/\s+/g, " ");
  if (/그저께|그제/.test(q)) return addDays(today, -2);
  if (/어제/.test(q)) return addDays(today, -1);
  if (/오늘/.test(q)) return today;
  const ago = q.match(/(\d{1,2}) ?일 ?전/);
  if (ago) return addDays(today, -Number(ago[1]));
  const md = q.match(/(\d{1,2}) ?월 ?(\d{1,2}) ?일/) ?? q.match(/(\d{1,2})\/(\d{1,2})/);
  if (md) {
    const [, m, d] = md;
    const date = `${today.slice(0, 4)}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    return Number.isNaN(Date.parse(`${date}T00:00:00Z`)) ? null : date;
  }
  const nth = q.match(/(?:DAY ?|day ?)(\d)|(\d) ?일차/);
  if (nth && session) return session.dailyLogs[Number(nth[1] ?? nth[2]) - 1]?.date ?? null;
  return null;
}

const avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const fmt = (n: number) => n.toFixed(1);

function describeDay(log: DailyLog): string {
  const parts = [`수면 ${Math.floor(log.sleepMinutes / 60)}시간${log.sleepMinutes % 60 ? ` ${log.sleepMinutes % 60}분` : ""}`];
  if (log.exerciseType !== "none") parts.push(EXERCISE_LABEL[log.exerciseType]);
  for (const e of log.emotions.slice(0, 2)) parts.push(EMOTION_LABEL[e]);
  for (const c of log.contextFactors) if (c !== "none") parts.push(CONTEXT_LABEL[c]);
  return parts.join(", ");
}

function whyDay(session: RecoverySession, date: string, today: string): Answer {
  const logs = analysisLogs(session);
  const log = logs.find(l => l.date === date);
  if (!log) return unknownAnswer(`${date.slice(5)}에는 기록이 없어서 알 수 없어요.`);
  const score = dailyDiscomfort(log, session.selectedConcerns);
  if (score === null) return unknownAnswer(`${date.slice(5)}에는 점수 기록이 없어요.`);
  const prev = logs
    .filter(l => l.date < date && l.date >= addDays(date, -7))
    .map(l => dailyDiscomfort(l, session.selectedConcerns))
    .filter((v): v is number => v !== null);
  if (!prev.length) return unknownAnswer(`${date.slice(5)} 앞의 일주일 기록이 없어서 비교할 수 없어요.`);
  const base = avg(prev);
  const diff = score - base;
  const dayLabel = date === today ? "오늘" : date === addDays(today, -1) ? "어제" : date.slice(5);
  const head = `${dayLabel}(${date.slice(5)}) 점수는 ${fmt(score)}점, 직전 일주일 평균은 ${fmt(base)}점이었어요.`;
  if (diff < 0.5) {
    return { kind: "answer", text: `${head} 평소보다 높지 않았어요. 그날 기록: ${describeDay(log)}.`, evidence: [date] };
  }
  const factors = lifestyleFactors(session, { includeAll: true });
  const hits: string[] = [];
  const evidence = [date];
  for (const f of factors) {
    if (hits.length >= 2) break;
    const present = f.withDates.includes(date);
    const absent = f.withoutDates.includes(date);
    if (present && f.diff > 0) {
      hits.push(`"${f.label}"이 있던 날은 평균 ${fmt(f.withAvg)}점, 없던 날은 ${fmt(f.withoutAvg)}점이었는데 그날은 해당돼요${f.clear ? "" : "(잠정)"}`);
    } else if (absent && f.diff < 0) {
      hits.push(`"${f.label}"이 있던 날은 평균 ${fmt(f.withAvg)}점으로 낮았는데 그날은 없었어요${f.clear ? "" : "(잠정)"}`);
    }
  }
  const body = hits.length
    ? `함께 나타난 것: ${hits.join(" / ")}.`
    : "내 기록에서 뚜렷하게 함께 나타난 요인은 찾지 못했어요.";
  return {
    kind: "answer",
    text: `${head} 평소보다 ${fmt(diff)}점 높았어요. 그날 기록: ${describeDay(log)}. ${body} 내 기록에서 함께 보인 것이고 원인이라고는 말할 수 없어요.`,
    evidence,
  };
}

function factorAnswer(factors: LifestyleFactor[], q: string): Answer | null {
  const compact = q.replace(/\s+/g, "");
  const byLabel = factors.find(f => compact.includes(f.label.replace(/\s+/g, "")));
  const byCategory = !byLabel && /수면|잠|못 ?잤|늦게 ?잤/.test(q) ? factors.find(f => f.category === "sleep")
    : !byLabel && /운동|땀/.test(q) ? factors.find(f => f.category === "exercise" || f.category === "environment")
    : !byLabel && /감정|스트레스|기분|예민|긴장/.test(q) ? factors.find(f => f.category === "emotion")
    : !byLabel && /날씨|습도|자외선|미세먼지|건조/.test(q) ? factors.find(f => f.category === "weather")
    : !byLabel && /술|음주|여행|야외|생리/.test(q) ? factors.find(f => f.category === "context")
    : undefined;
  const f = byLabel ?? byCategory;
  if (!f) return null;
  const tail = f.clear ? "" : " 아직 날이 적어 잠정이에요.";
  return {
    kind: "answer",
    text: `"${f.label}"이 있던 날 ${f.withDays}일은 평균 ${fmt(f.withAvg)}점, 없던 날 ${f.withoutDays}일은 평균 ${fmt(f.withoutAvg)}점이었어요(차이 ${f.diff > 0 ? "+" : ""}${fmt(f.diff)}점).${tail} 내 기록에서 함께 보인 것이고 원인이라고는 말할 수 없어요.`,
    evidence: [...f.withDates, ...f.withoutDates],
  };
}

export function answerQuestion(question: string, session: RecoverySession, today: string): Answer {
  const q = question.trim();
  if (!q) return unknownAnswer("질문을 입력해 주세요.");
  if (SAFETY.test(q)) return safetyAnswer();
  if (REFUSE.test(q)) return refusalAnswer();

  const scored = analysisLogs(session).filter(l => dailyDiscomfort(l, session.selectedConcerns) !== null);
  if (scored.length < 2) return unknownAnswer("아직 기록이 2일도 안 돼서 말씀드릴 게 없어요. 하루만 더 기록해 보세요.");

  if (/(왜|어째서|이유).*(올랐|나빠|나빴|안 ?좋|심해|높)|(올랐|나빠|나빴|안 ?좋|심해|높).*(왜|이유)/.test(q)) {
    const date = parseDate(q, today, session) ?? scored[scored.length - 1].date;
    return whyDay(session, date, today);
  }

  const notable = bestAndWorstDays(session);
  if (/(가장|제일).*(?<!불)(편했|좋았|나았)/.test(q) && notable) {
    const d = notable.best;
    return { kind: "answer", text: `가장 편했던 날은 ${d.date.slice(5)}, ${fmt(d.score)}점이었어요. 그날 기록: ${d.tags.join(", ")}. 그날과 다른 날의 차이가 무엇 때문인지는 알 수 없어요.`, evidence: [d.date] };
  }
  if (/(가장|제일).*(불편|나빴|안 ?좋았|심했)/.test(q) && notable) {
    const d = notable.worst;
    return { kind: "answer", text: `가장 불편했던 날은 ${d.date.slice(5)}, ${fmt(d.score)}점이었어요. 그날 기록: ${d.tags.join(", ")}. 그날과 다른 날의 차이가 무엇 때문인지는 알 수 없어요.`, evidence: [d.date] };
  }

  const factors = lifestyleFactors(session, { includeAll: true });

  if (/실험/.test(q)) {
    const exp = session.experiment;
    if (!exp) return { kind: "answer", text: "진행 중인 실험이 없어요. 대시보드의 \"오늘의 한 가지\"에서 이번 주 실험을 시작할 수 있어요.", evidence: [] };
    const st = experimentStatus(exp, today);
    if (!st.ended) return { kind: "answer", text: `${experimentTitle(exp)} 실험 ${st.dayNumber}/${exp.days}일차예요. 해봤어요 ${st.doneCount}일을 표시했어요.`, evidence: exp.doneDates };
    const r = experimentResult(session, exp);
    return { kind: "answer", text: `${experimentTitle(exp)} 실험이 끝났어요. ${r.text}`, evidence: exp.doneDates };
  }

  if (/(유형|나는 무슨|어떤 ?형)/.test(q)) {
    const t = recoveryType(session, lifestyleFactors(session));
    return { kind: "answer", text: `지금은 "${t.label}"${t.tentative ? "(잠정)" : ""}이에요. ${t.desc}`, evidence: [] };
  }

  if (/(달라|변했|변화|나아졌|좋아졌)/.test(q) || /이번 ?주.*어땠/.test(q)) {
    const c = changeHeadline(session);
    if (!c) return unknownAnswer("비교할 고민 점수가 아직 없어요.");
    return { kind: "answer", text: `${c.title}. ${c.detail} 내 기록 기준이에요.`, evidence: [] };
  }

  if (/((뭘|뭐|무엇).*(해야|하면|할까|좋)|다음|제안|오늘의)/.test(q)) {
    const a = nextAction(lifestyleFactors(session));
    return { kind: "answer", text: `${a.title}. ${a.steps.join(" / ")}`, evidence: [] };
  }

  const byFactor = factorAnswer(factors, q);
  if (byFactor) return byFactor;

  return unknownAnswer("그 질문에는 내 기록으로 답할 수 있는 근거가 아직 없어요.");
}
