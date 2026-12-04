/**
 * 진단 리포트와 숲사이 앰플을 잇는 규칙. 서버·AI 호출 없음.
 * 확인된 사실만 쓴다: 제품명·용량·"지리산 야생 찔레꽃 추출물"(랜딩 제품 카드 기준).
 * 전성분표는 아직 없어서 비워 둔다. 채우면 루틴의 같은 성분에 "앰플에 있어요" 표시가 자동으로 붙는다.
 * 효능·효과(여드름 개선 등)는 쓰지 않는다. 쓰는 순서와 안내만 한다.
 */
import type { Diagnosis } from "./diagnosis.ts";

export const AMPOULE = {
  name: "지리산 찔레장벽 맑은모공 앰플",
  volume: "50ml",
  /** 확인된 핵심 성분 */
  keyIngredients: ["지리산 찔레꽃 추출물"],
  /** 전성분표 확정 후 채움(예: ["판테놀", ...]). 비어 있으면 성분 매칭은 핵심 성분만 쓴다. */
  fullIngredients: [] as string[],
  reserveUrl: "https://www.soopsai.com",
} as const;

export interface AmpouleFit {
  label: string;
  action: string;
  ingredients: string[];
  note: string;
}

/** 이 진단에 앰플 단계를 보여 줄지. 피부과가 먼저인 경우엔 null(제품을 권하지 않는다). */
export function ampouleFit(d: Pick<Diagnosis, "grade" | "pustular" | "referral">): AmpouleFit | null {
  if (d.referral !== "홈케어로 지켜봐도 됨" || d.pustular || d.grade >= 3) return null;
  return {
    label: "숲사이 앰플",
    action: "세안 직후 물기가 남은 피부에, 보습제 바르기 전에 얇게 펴 바르세요. 사용량은 제품 안내서를 따르세요.",
    ingredients: [...AMPOULE.keyIngredients],
    note: "처음 쓰기 전엔 팔 안쪽에 먼저 발라 반응을 보세요. 앰플은 화장품이고 여드름 치료제가 아니에요.",
  };
}

/** 루틴 성분 이름이 앰플 성분과 겹치는지. 겹치는 이름만 표시한다. */
export function inAmpoule(ingredient: string): boolean {
  const pool = [...AMPOULE.keyIngredients, ...AMPOULE.fullIngredients];
  const norm = (s: string) => s.replace(/\s|\(.*?\)/g, "");
  return pool.some(p => norm(ingredient).includes(norm(p)) || norm(p).includes(norm(ingredient)));
}
