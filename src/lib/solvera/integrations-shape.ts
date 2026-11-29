/** 외부 연동(캘린더·건강)으로 들어온 저장값 검증. storage.ts가 불러와 쓰므로 분석 코드를 가져오지 않는다(순환 방지). */
import { CONTEXT_KEYS, EXERCISE_KEYS, type ContextKey, type ExerciseKey, type HealthData, type HealthDay } from "./types.ts";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_DAYS = 120;

/** 날짜별 맥락. 알려진 범주만 남기고 "none"은 버린다. 오래된 날짜부터 잘라 최근 120일만 둔다. */
export function normalizeCalendarContexts(raw: unknown): Record<string, ContextKey[]> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, ContextKey[]> = {};
  for (const [date, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!ISO.test(date) || !Array.isArray(v)) continue;
    const keys = [...new Set(v.filter((k): k is ContextKey => typeof k === "string" && (CONTEXT_KEYS as readonly string[]).includes(k) && k !== "none"))];
    if (keys.length) out[date] = keys;
  }
  const dates = Object.keys(out).sort().slice(-MAX_DAYS);
  if (!dates.length) return undefined;
  return Object.fromEntries(dates.map(d => [d, out[d]]));
}

export function normalizeHealth(raw: unknown): HealthData | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const h = raw as { days?: unknown; importedAt?: unknown };
  if (!h.days || typeof h.days !== "object") return undefined;
  const out: Record<string, HealthDay> = {};
  for (const [date, v] of Object.entries(h.days as Record<string, unknown>)) {
    if (!ISO.test(date) || !v || typeof v !== "object") continue;
    const d = v as Partial<HealthDay>;
    const day: HealthDay = {};
    if (typeof d.sleepMinutes === "number" && d.sleepMinutes >= 30 && d.sleepMinutes <= 20 * 60) day.sleepMinutes = Math.round(d.sleepMinutes);
    if (typeof d.bedtime === "string" && HHMM.test(d.bedtime)) day.bedtime = d.bedtime;
    if (typeof d.wakeTime === "string" && HHMM.test(d.wakeTime)) day.wakeTime = d.wakeTime;
    if (typeof d.exerciseType === "string" && (EXERCISE_KEYS as readonly string[]).includes(d.exerciseType) && d.exerciseType !== "none") day.exerciseType = d.exerciseType as ExerciseKey;
    if (Object.keys(day).length) out[date] = day;
  }
  const dates = Object.keys(out).sort().slice(-MAX_DAYS);
  if (!dates.length) return undefined;
  return { days: Object.fromEntries(dates.map(d => [d, out[d]])), importedAt: typeof h.importedAt === "string" ? h.importedAt : "" };
}
