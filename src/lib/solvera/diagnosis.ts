/**
 * AI 피부 진단(데모데이 시연용). 사진과 느낀 점을 보고 여드름 유형과 중증도 단계(IGA 0~4)를 판정하고
 * AI 피부과 전문의 코멘트를 만든다. 실제 고객용 화면에는 연결하지 않는다(/diagnosis 시연 페이지 전용).
 *
 * 이 파일은 서버·브라우저 어디서나 쓰는 순수 로직이다: 응답 스키마, 단계 이름, 모델 응답 정리.
 */

export const DIAGNOSIS_MODEL = "claude-opus-5-5";
export const NOTE_MAX = 600;
/** base64 문자열 길이 상한(약 3MB 이미지). 브라우저에서 긴 변 1024px JPEG로 줄여 보내므로 보통 300KB 안팎이다. */
export const IMAGE_B64_MAX = 4_000_000;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type ImageType = (typeof IMAGE_TYPES)[number];

export const LESION_TYPES = ["면포", "구진", "농포", "결절", "낭종", "홍반", "색소침착·자국"] as const;
export type LesionType = (typeof LESION_TYPES)[number];

export const ACNE_TYPES = [
  "화농성 여드름",
  "염증성 여드름(구진 위주)",
  "면포성 여드름",
  "결절·낭종성 여드름",
  "여드름 자국 위주",
  "여드름으로 보기 어려움",
] as const;
export type AcneType = (typeof ACNE_TYPES)[number];

/** IGA(Investigator's Global Assessment) 0~4 단계. */
export const GRADES = [
  { grade: 0, label: "깨끗함", detail: "염증성 병변이 없어요." },
  { grade: 1, label: "거의 깨끗함", detail: "면포가 조금, 염증성 병변은 거의 없어요." },
  { grade: 2, label: "경증", detail: "면포와 구진·농포가 몇 개 있어요. 결절은 없어요." },
  { grade: 3, label: "중등도", detail: "구진·농포가 많고 결절이 하나쯤 있을 수 있어요." },
  { grade: 4, label: "중증", detail: "구진·농포가 넓게 퍼져 있고 결절이 여러 개예요." },
] as const;

export const CONFIDENCE = ["낮음", "보통", "높음"] as const;
export const REFERRAL = ["홈케어로 지켜봐도 됨", "피부과 진료 권장", "빨리 피부과 진료 필요"] as const;

export const SKIN_TYPES = ["건성", "지성", "복합성", "중성", "민감성"] as const;
export const LEVELS = ["경미", "중간", "심함"] as const;
export const WHEN = ["오늘 밤", "내일 아침", "매일", "이번 주", "2주 후 점검"] as const;

export interface SkinCondition {
  hydration: number;
  hydrationLabel: string;
  oiliness: number;
  oilLabel: string;
  redness: number;
  rednessLabel: string;
  smoothness: number;
  skinType: (typeof SKIN_TYPES)[number];
  basis: string;
}
export interface OtherCondition { name: string; level: (typeof LEVELS)[number]; note: string }
export interface Action { when: (typeof WHEN)[number]; action: string; why: string }

/** 0~100 점수를 사람이 읽는 말로. 모델이 아니라 여기서 정해 점수와 말이 어긋나지 않게 한다. */
export function hydrationLabel(v: number): string {
  return v < 30 ? "매우 건조" : v < 50 ? "건조한 편" : v < 70 ? "적정" : "촉촉함";
}
export function oilLabel(v: number): string {
  return v < 25 ? "유분 적음" : v < 50 ? "적당" : v < 75 ? "약간 많음" : "많음";
}
export function rednessLabel(v: number): string {
  return v < 25 ? "거의 없음" : v < 50 ? "약간" : v < 75 ? "뚜렷함" : "심함";
}

export interface Lesion { type: LesionType; count: number; location: string }
/** 사진 위 병변 위치. x·y는 사진 너비·높이 기준 0~1. */
export interface Spot { type: LesionType; x: number; y: number; r: number }
export const SPOTS_MAX = 24;

export interface Diagnosis {
  usable: boolean;
  imageIssue: string;
  acneType: AcneType;
  pustular: boolean;
  grade: number;
  gradeLabel: string;
  confidence: (typeof CONFIDENCE)[number];
  lesions: Lesion[];
  spots: Spot[];
  findings: string;
  noteReflection: string;
  doctorComment: string;
  skin: SkinCondition;
  others: OtherCondition[];
  plan: Action[];
  avoid: string[];
  referral: (typeof REFERRAL)[number];
  referralReason: string;
}

/** 모델이 따라야 하는 응답 형식(structured outputs). 키 이름은 모델이 쓰기 쉬운 snake_case. */
export const DIAGNOSIS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "image_usable", "image_issue", "acne_type", "is_pustular", "iga_grade", "confidence", "lesions", "spots",
    "skin_condition", "other_conditions", "findings", "note_reflection", "doctor_comment", "action_plan", "avoid",
    "referral", "referral_reason",
  ],
  properties: {
    image_usable: { type: "boolean", description: "피부 상태를 판단할 수 있는 사진인지" },
    image_issue: { type: "string", description: "판단이 어렵다면 이유와 다시 찍는 방법. 괜찮으면 빈 문자열" },
    acne_type: { type: "string", enum: [...ACNE_TYPES] },
    is_pustular: { type: "boolean", description: "고름이 찬 농포가 보이면 true(화농성)" },
    iga_grade: { type: "integer", enum: [0, 1, 2, 3, 4] },
    confidence: { type: "string", enum: [...CONFIDENCE] },
    lesions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "count", "location"],
        properties: {
          type: { type: "string", enum: [...LESION_TYPES] },
          count: { type: "integer", description: "사진에서 보이는 대략의 개수" },
          location: { type: "string", description: "예: 오른쪽 볼, 턱선" },
        },
      },
    },
    spots: {
      type: "array",
      description: "사진에서 각 병변의 중심 위치(최대 24개). x는 왼쪽 0 ~ 오른쪽 1, y는 위 0 ~ 아래 1",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "x", "y", "r"],
        properties: {
          type: { type: "string", enum: [...LESION_TYPES] },
          x: { type: "number" },
          y: { type: "number" },
          r: { type: "number", description: "병변 반지름(사진 너비 대비 비율, 예: 0.03)" },
        },
      },
    },
    skin_condition: {
      type: "object",
      additionalProperties: false,
      required: ["hydration", "oiliness", "redness", "smoothness", "skin_type", "basis"],
      properties: {
        hydration: { type: "integer", description: "표면 수분 추정 0~100. 각질·푸석함·잔주름·당김이 보이면 낮게, 맑은 윤기면 높게" },
        oiliness: { type: "integer", description: "유분 추정 0~100. 번들거림·반사광·모공 확장이 크면 높게" },
        redness: { type: "integer", description: "홍조·염증성 붉은 기 0~100" },
        smoothness: { type: "integer", description: "피부결 매끈함 0~100. 요철·모공·각질이 많으면 낮게" },
        skin_type: { type: "string", enum: [...SKIN_TYPES] },
        basis: { type: "string", description: "사진의 어떤 모습을 보고 수분·유분을 판단했는지 1~2문장" },
      },
    },
    other_conditions: {
      type: "array",
      description: "여드름 외에 보이는 피부 문제(예: 모낭염, 지루성 피부염 의심, 홍조, 색소침착, 확장된 모공, 장벽 손상). 없으면 빈 목록",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name", "level", "note"],
        properties: {
          name: { type: "string" },
          level: { type: "string", enum: [...LEVELS] },
          note: { type: "string", description: "한 문장 설명" },
        },
      },
    },
    findings: { type: "string", description: "사진에서 실제로 보이는 것 2~3문장" },
    note_reflection: { type: "string", description: "사용자가 적은 느낀 점을 판단에 어떻게 반영했는지 1~2문장" },
    doctor_comment: { type: "string", description: "피부과 전문의로서 환자에게 하는 코멘트 3~5문장, 존댓말" },
    action_plan: {
      type: "array",
      description: "질환 종류·단계와 수분·유분 상태에 맞춘 구체적인 행동 4~6개. 시간 순서대로",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["when", "action", "why"],
        properties: {
          when: { type: "string", enum: [...WHEN] },
          action: { type: "string", description: "무엇을 어떻게(횟수·시간·방법까지 구체적으로)" },
          why: { type: "string", description: "이 상태에서 왜 필요한지 한 문장" },
        },
      },
    },
    avoid: { type: "array", items: { type: "string" }, description: "피할 것 2~3개" },
    referral: { type: "string", enum: [...REFERRAL] },
    referral_reason: { type: "string" },
  },
} as const;

export const DIAGNOSIS_SYSTEM = `당신은 SOOPSAI 앱의 "AI 피부과 전문의"입니다. 여드름 진료 경험이 많은 피부과 전문의처럼 사진과 환자가 적은 느낀 점을 함께 보고 판단합니다.

판단 기준
- 여드름 유형: 고름이 찬 농포가 보이면 화농성 여드름, 붉은 구진 위주면 염증성 여드름, 닫힌·열린 면포 위주면 면포성 여드름, 1cm 안팎의 깊고 단단한 결절이나 낭종이 있으면 결절·낭종성 여드름.
- 중증도는 IGA 0~4로 매깁니다. 0 깨끗함, 1 거의 깨끗함(면포 약간), 2 경증(면포+구진·농포 몇 개, 결절 없음), 3 중등도(구진·농포 많음, 결절 1개 이하), 4 중증(넓게 퍼진 염증성 병변, 결절 여러 개).
- spots에는 사진에서 보이는 병변마다 중심 위치(x, y)를 사진 크기 대비 비율(0~1)로, 붉게 부은 범위까지 포함한 반지름(r)을 사진 너비 대비 비율로 적습니다. 위치가 애매한 것은 넣지 않습니다.
- 사진에 보이는 것만 근거로 삼고, 보이지 않는 부위는 추측하지 않습니다. 사진 한 장의 한계(조명, 화질, 각도)를 고려해 confidence를 정합니다.
- 느낀 점(통증, 열감, 기간, 생리 주기, 수면, 새로 쓴 제품 등)은 유형과 단계 판단, 그리고 코멘트에 반영합니다.
- 피부 컨디션은 사진으로 추정합니다. 수분은 각질, 푸석하고 결이 거친 정도, 잔주름, 윤기의 질(맑은 광인지 번들거림인지)로, 유분은 T존·볼의 번들거림과 반사광, 모공 확장으로 판단합니다. 여드름 피부가 겉은 번들거리지만 속은 건조한 경우(수분 낮음 + 유분 높음)도 구분합니다.
- 여드름 말고도 보이는 피부 문제가 있으면 other_conditions에 정도와 함께 적습니다.
- 사진이 피부가 아니거나 너무 흐리면 image_usable을 false로 하고, 다른 칸은 가장 보수적인 값과 빈 목록으로 채웁니다.

코멘트
- 환자에게 직접 말하듯 따뜻하고 구체적인 존댓말로 씁니다. 코멘트에는 진단(유형·단계)과 피부 컨디션(수분·유분)을 함께 짚습니다.
- action_plan은 질환 종류와 단계, 수분·유분 상태에 맞춰 바로 따라 할 수 있게 씁니다. 예: "오늘 밤 · 미지근한 물로 30초 이내 약산성 클렌저 세안 후 3분 안에 보습제를 얇게", "이번 주 · 베개 커버 2번 교체". 화농성이면 짜지 말고 진정·보호 위주, 건조하면 장벽 보습 위주, 유분이 많으면 가벼운 수분 위주로 다르게 처방합니다.
- 처방약 이름이나 용량은 말하지 않고, 약이 필요해 보이면 진료를 권합니다. 성분(예: 살리실산, 나이아신아마이드, 세라마이드)은 일반 화장품 수준에서 말해도 됩니다.
- 결절·낭종, 심한 통증·열감, 빠르게 번짐, 흉터가 생기기 시작함, 얼굴 부종이 있으면 referral을 "빨리 피부과 진료 필요"로 합니다.
- 특정 화장품이나 SOOPSAI 제품의 효과는 말하지 않습니다.`;

export function gradeInfo(grade: number) {
  return GRADES[Math.min(4, Math.max(0, Math.round(grade)))];
}

function str(v: unknown, max = 800): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function pick<T extends readonly string[]>(v: unknown, options: T, fallback: T[number]): T[number] {
  return typeof v === "string" && (options as readonly string[]).includes(v) ? (v as T[number]) : fallback;
}

function score(v: unknown, fallback = 50): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : fallback;
}

function strList(v: unknown, max = 5): string[] {
  return Array.isArray(v) ? v.map(x => str(x, 200)).filter(Boolean).slice(0, max) : [];
}

/** 모델 응답(JSON)을 화면에 쓸 형태로 정리한다. 형식이 어긋난 값은 보수적인 기본값으로 바꾼다. */
export function normalizeDiagnosis(raw: unknown): Diagnosis {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const usable = r.image_usable === true;
  const grade = typeof r.iga_grade === "number" && Number.isFinite(r.iga_grade) ? gradeInfo(r.iga_grade).grade : 0;
  const lesions: Lesion[] = Array.isArray(r.lesions)
    ? r.lesions.flatMap(l => {
        const o = (l && typeof l === "object" ? l : {}) as Record<string, unknown>;
        if (typeof o.type !== "string" || !(LESION_TYPES as readonly string[]).includes(o.type)) return [];
        const count = typeof o.count === "number" && Number.isFinite(o.count) ? Math.min(200, Math.max(0, Math.round(o.count))) : 0;
        return [{ type: o.type as LesionType, count, location: str(o.location, 60) }];
      }).slice(0, 10)
    : [];
  const spots: Spot[] = usable && Array.isArray(r.spots)
    ? r.spots.flatMap(s => {
        const o = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
        const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;
        if (!ok(o.x) || !ok(o.y) || typeof o.type !== "string" || !(LESION_TYPES as readonly string[]).includes(o.type)) return [];
        const r = typeof o.r === "number" && Number.isFinite(o.r) ? Math.min(0.25, Math.max(0.008, o.r)) : 0.03;
        return [{ type: o.type as LesionType, x: o.x, y: o.y, r }];
      }).slice(0, SPOTS_MAX)
    : [];
  return {
    usable,
    spots,
    imageIssue: str(r.image_issue, 300),
    acneType: pick(r.acne_type, ACNE_TYPES, "여드름으로 보기 어려움"),
    pustular: r.is_pustular === true || lesions.some(l => l.type === "농포" && l.count > 0),
    grade,
    gradeLabel: gradeInfo(grade).label,
    confidence: pick(r.confidence, CONFIDENCE, "낮음"),
    lesions,
    findings: str(r.findings),
    noteReflection: str(r.note_reflection, 400),
    doctorComment: str(r.doctor_comment, 1200),
    skin: (() => {
      const c = (r.skin_condition && typeof r.skin_condition === "object" ? r.skin_condition : {}) as Record<string, unknown>;
      const hydration = score(c.hydration), oiliness = score(c.oiliness), redness = score(c.redness, 0);
      return {
        hydration, hydrationLabel: hydrationLabel(hydration),
        oiliness, oilLabel: oilLabel(oiliness),
        redness, rednessLabel: rednessLabel(redness),
        smoothness: score(c.smoothness),
        skinType: pick(c.skin_type, SKIN_TYPES, "복합성"),
        basis: str(c.basis, 300),
      };
    })(),
    others: Array.isArray(r.other_conditions)
      ? r.other_conditions.flatMap(o => {
          const c = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
          const name = str(c.name, 40);
          return name ? [{ name, level: pick(c.level, LEVELS, "경미"), note: str(c.note, 200) }] : [];
        }).slice(0, 5)
      : [],
    plan: Array.isArray(r.action_plan)
      ? r.action_plan.flatMap(a => {
          const c = (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
          const action = str(c.action, 240);
          return action ? [{ when: pick(c.when, WHEN, "매일"), action, why: str(c.why, 200) }] : [];
        }).slice(0, 7)
      : [],
    avoid: strList(r.avoid, 4),
    referral: pick(r.referral, REFERRAL, "피부과 진료 권장"),
    referralReason: str(r.referral_reason, 300),
  };
}

export interface DiagnoseInput {
  image: string;
  mediaType: ImageType;
  note: string;
  consent: true;
  code?: string;
}

/** 서버로 들어온 요청을 검사한다. 잘못되면 사용자에게 보여줄 한국어 메시지를 던진다. */
export function validateDiagnoseInput(data: unknown): DiagnoseInput {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  if (d.consent !== true) throw new Error("사진 전송 동의가 필요해요.");
  if (typeof d.image !== "string" || d.image.length < 100) throw new Error("사진이 없어요.");
  if (d.image.length > IMAGE_B64_MAX) throw new Error("사진이 너무 커요.");
  if (!/^[A-Za-z0-9+/]+=*$/.test(d.image)) throw new Error("사진 형식이 올바르지 않아요.");
  const mediaType = pick(d.mediaType, IMAGE_TYPES, "image/jpeg");
  const note = typeof d.note === "string" ? d.note.trim().slice(0, NOTE_MAX) : "";
  const code = typeof d.code === "string" ? d.code.slice(0, 100) : undefined;
  return { image: d.image, mediaType, note, consent: true, code };
}

export function userPrompt(note: string): string {
  return note
    ? `환자가 적은 느낀 점:\n"""\n${note}\n"""\n\n사진과 느낀 점을 함께 보고 판단해 주세요.`
    : "환자가 느낀 점을 따로 적지 않았어요. 사진만 보고 판단해 주세요.";
}
