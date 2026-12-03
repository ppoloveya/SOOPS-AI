/**
 * 진단 기록. 결과 수치만 이 기기(localStorage)에 남긴다. 사진은 저장하지 않는다.
 * 같은 사람의 진단을 시간순으로 이어 변화(좋아졌는지)를 보여주는 데 쓴다.
 */
import type { Diagnosis } from "./diagnosis.ts";

export const DX_HISTORY_KEY = "soopsai.dx.history.v1";
export const DX_HISTORY_MAX = 30;

export interface DxRecord {
  at: string;
  demo: boolean;
  acneType: string;
  grade: number;
  total: number;
  hydration: number;
  oiliness: number;
  redness: number;
  smoothness: number;
}

export function toRecord(d: Diagnosis, demo: boolean, at = new Date().toISOString()): DxRecord {
  return {
    at, demo, acneType: d.acneType, grade: d.grade,
    total: d.lesions.reduce((n, l) => n + l.count, 0),
    hydration: d.skin.hydration, oiliness: d.skin.oiliness, redness: d.skin.redness, smoothness: d.skin.smoothness,
  };
}

export function normalizeHistory(raw: unknown): DxRecord[] {
  if (!Array.isArray(raw)) return [];
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const out: DxRecord[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const grade = num(o.grade), total = num(o.total), hy = num(o.hydration), oi = num(o.oiliness), re = num(o.redness), sm = num(o.smoothness);
    if (typeof o.at !== "string" || Number.isNaN(Date.parse(o.at)) || grade === null || total === null || hy === null || oi === null || re === null || sm === null) continue;
    out.push({ at: o.at, demo: o.demo === true, acneType: typeof o.acneType === "string" ? o.acneType : "", grade, total, hydration: hy, oiliness: oi, redness: re, smoothness: sm });
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(-DX_HISTORY_MAX);
}

export function loadHistory(): DxRecord[] {
  if (typeof window === "undefined") return [];
  try { return normalizeHistory(JSON.parse(localStorage.getItem(DX_HISTORY_KEY) ?? "[]")); } catch { return []; }
}

export function appendHistory(rec: DxRecord): DxRecord[] {
  const next = normalizeHistory([...loadHistory(), rec]);
  try { localStorage.setItem(DX_HISTORY_KEY, JSON.stringify(next)); } catch { /* 저장 공간 부족·비공개 모드 */ }
  return next;
}

export function clearHistory() {
  try { localStorage.removeItem(DX_HISTORY_KEY); } catch { /* 무시 */ }
}

export interface Change { key: "total" | "grade" | "redness" | "hydration" | "oiliness" | "smoothness"; label: string; from: number; to: number; delta: number; better: boolean | null }

/** 직전 기록 대비 변화. total·grade·redness는 낮을수록, hydration·smoothness는 높을수록 좋다. 유분은 좋고 나쁨을 가르지 않는다. */
export function compare(prev: DxRecord, cur: DxRecord): Change[] {
  const mk = (key: Change["key"], label: string, dir: "down" | "up" | "none"): Change => {
    const from = prev[key], to = cur[key], delta = to - from;
    const better = delta === 0 || dir === "none" ? null : dir === "down" ? delta < 0 : delta > 0;
    return { key, label, from, to, delta, better };
  };
  return [mk("total", "병변 수", "down"), mk("grade", "IGA 단계", "down"), mk("redness", "홍조", "down"), mk("hydration", "수분", "up"), mk("smoothness", "피부결", "up"), mk("oiliness", "유분", "none")];
}

/** 첫 기록 이후 지난 일수. */
export function daysBetween(a: string, b: string) {
  return Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000));
}
