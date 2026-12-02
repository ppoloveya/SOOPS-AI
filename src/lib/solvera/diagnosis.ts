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

export interface Lesion { type: LesionType; count: number; location: string }
/** 사진 위 병변 위치. x·y는 사진 너비·높이 기준 0~1. */
export interface Spot { type: LesionType; x: number; y: number }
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
  careTips: string[];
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
    "findings", "note_reflection", "doctor_comment", "care_tips", "avoid", "referral", "referral_reason",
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
        required: ["type", "x", "y"],
        properties: {
          type: { type: "string", enum: [...LESION_TYPES] },
          x: { type: "number" },
          y: { type: "number" },
        },
      },
    },
    findings: { type: "string", description: "사진에서 실제로 보이는 것 2~3문장" },
    note_reflection: { type: "string", description: "사용자가 적은 느낀 점을 판단에 어떻게 반영했는지 1~2문장" },
    doctor_comment: { type: "string", description: "피부과 전문의로서 환자에게 하는 코멘트 3~5문장, 존댓말" },
    care_tips: { type: "array", items: { type: "string" }, description: "오늘부터 할 일 3~4개" },
    avoid: { type: "array", items: { type: "string" }, description: "피할 것 2~3개" },
    referral: { type: "string", enum: [...REFERRAL] },
    referral_reason: { type: "string" },
  },
} as const;

export const DIAGNOSIS_SYSTEM = `당신은 SOOPSAI 앱의 "AI 피부과 전문의"입니다. 여드름 진료 경험이 많은 피부과 전문의처럼 사진과 환자가 적은 느낀 점을 함께 보고 판단합니다.

판단 기준
- 여드름 유형: 고름이 찬 농포가 보이면 화농성 여드름, 붉은 구진 위주면 염증성 여드름, 닫힌·열린 면포 위주면 면포성 여드름, 1cm 안팎의 깊고 단단한 결절이나 낭종이 있으면 결절·낭종성 여드름.
- 중증도는 IGA 0~4로 매깁니다. 0 깨끗함, 1 거의 깨끗함(면포 약간), 2 경증(면포+구진·농포 몇 개, 결절 없음), 3 중등도(구진·농포 많음, 결절 1개 이하), 4 중증(넓게 퍼진 염증성 병변, 결절 여러 개).
- spots에는 사진에서 보이는 병변마다 중심 위치를 사진 크기 대비 비율(0~1)로 적습니다. 위치가 애매한 것은 넣지 않습니다.
- 사진에 보이는 것만 근거로 삼고, 보이지 않는 부위는 추측하지 않습니다. 사진 한 장의 한계(조명, 화질, 각도)를 고려해 confidence를 정합니다.
- 느낀 점(통증, 열감, 기간, 생리 주기, 수면, 새로 쓴 제품 등)은 유형과 단계 판단, 그리고 코멘트에 반영합니다.
- 사진이 피부가 아니거나 너무 흐리면 image_usable을 false로 하고, 다른 칸은 가장 보수적인 값과 빈 목록으로 채웁니다.

코멘트
- 환자에게 직접 말하듯 따뜻하고 구체적인 존댓말로 씁니다. 짜거나 만지지 말 것처럼 바로 실천할 수 있는 조언을 줍니다.
- 처방약 이름이나 용량은 말하지 않고, 약이 필요해 보이면 진료를 권합니다.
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
        return [{ type: o.type as LesionType, x: o.x, y: o.y }];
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
    careTips: strList(r.care_tips),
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
