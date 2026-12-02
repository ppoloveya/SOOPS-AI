import { createServerFn } from "@tanstack/react-start";
import {
  DIAGNOSIS_MODEL, DIAGNOSIS_SCHEMA, DIAGNOSIS_SYSTEM, normalizeDiagnosis, userPrompt, validateDiagnoseInput,
  type Diagnosis,
} from "./diagnosis";

export type DiagnoseResult = { ok: true; diagnosis: Diagnosis } | { ok: false; error: string };

/** 화면 점검용 고정 응답(실제 분석 결과 아님). */
const PREVIEW = {
  image_usable: true, image_issue: "", acne_type: "염증성 여드름(구진 위주)", is_pustular: false, iga_grade: 1, confidence: "보통",
  lesions: [{ type: "구진", count: 1, location: "오른쪽 볼 가운데" }, { type: "색소침착·자국", count: 2, location: "볼 위쪽" }],
  spots: [{ type: "구진", x: 0.52, y: 0.43, r: 0.035 }, { type: "색소침착·자국", x: 0.22, y: 0.38, r: 0.02 }, { type: "색소침착·자국", x: 0.66, y: 0.4, r: 0.02 }],
  findings: "[화면 점검용] 볼 가운데 붉은 구진 하나와 옅은 자국 두 곳이 보여요.",
  note_reflection: "[화면 점검용] 생리 전이라는 점을 반영했어요.",
  doctor_comment: "[화면 점검용 문장입니다] 실제 배포에서는 이 자리에 AI 피부과 전문의 코멘트가 들어가요.",
  skin_condition: { hydration: 38, oiliness: 62, redness: 30, smoothness: 55, skin_type: "복합성", basis: "[화면 점검용] 판단 근거 문장" },
  other_conditions: [{ name: "[점검] 확장된 모공", level: "경미", note: "[점검] 설명" }, { name: "[점검] 색소침착", level: "중간", note: "[점검] 설명" }],
  action_plan: [
    { when: "오늘 밤", action: "[점검] 행동 1", why: "[점검] 이유" }, { when: "내일 아침", action: "[점검] 행동 2", why: "[점검] 이유" },
    { when: "매일", action: "[점검] 행동 3", why: "[점검] 이유" }, { when: "이번 주", action: "[점검] 행동 4", why: "[점검] 이유" },
    { when: "2주 후 점검", action: "[점검] 행동 5", why: "[점검] 이유" },
  ],
  avoid: ["[점검] 피할 것 1", "[점검] 피할 것 2"],
  referral: "홈케어로 지켜봐도 됨", referral_reason: "[화면 점검용]",
};

/** 한 서버 인스턴스가 한 시간에 받는 분석 요청 상한. 시연 페이지 주소가 퍼져도 API 비용이 크게 나가지 않게 한다. */
const HOURLY_LIMIT = Number(process.env.DIAGNOSIS_HOURLY_LIMIT ?? 60);
let windowStart = 0;
let used = 0;

function takeSlot(): boolean {
  const now = Date.now();
  if (now - windowStart > 3_600_000) { windowStart = now; used = 0; }
  if (used >= HOURLY_LIMIT) return false;
  used += 1;
  return true;
}

/**
 * 사진 + 느낀 점을 Claude에 보내 여드름 유형·단계와 전문의 코멘트를 받는다.
 * 사진은 이 요청에만 쓰고 저장하지 않는다(서버·DB·로그 어디에도 남기지 않음).
 */
export const diagnoseSkin = createServerFn({ method: "POST" })
  .validator((data: unknown) => data)
  .handler(async ({ data }): Promise<DiagnoseResult> => {
    let input;
    try {
      input = validateDiagnoseInput(data);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "요청이 올바르지 않아요." };
    }

    // 로컬 화면 점검용: 개발 서버에서 DIAGNOSIS_PREVIEW=1 일 때만 고정된 화면 점검 데이터를 돌려준다(배포본에서는 꺼짐).
    if (process.env.NODE_ENV !== "production" && process.env.DIAGNOSIS_PREVIEW === "1") {
      await new Promise(r => setTimeout(r, 9000));
      return { ok: true, diagnosis: normalizeDiagnosis(PREVIEW) };
    }

    const demoCode = process.env.DIAGNOSIS_DEMO_CODE;
    if (demoCode && input.code !== demoCode) return { ok: false, error: "시연 코드가 맞지 않아요." };
    if (!process.env.ANTHROPIC_API_KEY) return { ok: false, error: "AI 분석 키(ANTHROPIC_API_KEY)가 서버에 설정되지 않았어요." };
    if (!takeSlot()) return { ok: false, error: "잠시 요청이 많아요. 조금 뒤에 다시 시도해 주세요." };

    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({ timeout: 120_000, maxRetries: 1 });

    try {
      const response = await client.beta.messages.create({
        model: DIAGNOSIS_MODEL,
        max_tokens: 8000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "high", format: { type: "json_schema", schema: DIAGNOSIS_SCHEMA as unknown as Record<string, unknown> } },
        system: DIAGNOSIS_SYSTEM,
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: input.mediaType, data: input.image } },
            { type: "text", text: userPrompt(input.note) },
          ],
        }],
      });

      if (response.stop_reason === "refusal") return { ok: false, error: "이 사진은 분석할 수 없어요. 피부가 잘 보이는 다른 사진으로 시도해 주세요." };
      if (response.stop_reason === "max_tokens") return { ok: false, error: "분석이 중간에 끊겼어요. 다시 시도해 주세요." };

      const text = response.content.flatMap(b => (b.type === "text" ? [b.text] : [])).join("");
      return { ok: true, diagnosis: normalizeDiagnosis(JSON.parse(text)) };
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: "AI 분석 키가 올바르지 않아요." };
      if (e instanceof Anthropic.RateLimitError) return { ok: false, error: "AI 사용량이 많아요. 잠시 뒤에 다시 시도해 주세요." };
      if (e instanceof Anthropic.APIError) {
        console.error("diagnose: API error", e.status, e.message);
        return { ok: false, error: "AI 분석 중 문제가 생겼어요. 다시 시도해 주세요." };
      }
      if (e instanceof SyntaxError) return { ok: false, error: "AI 응답을 읽지 못했어요. 다시 시도해 주세요." };
      console.error("diagnose: unexpected", e instanceof Error ? e.message : e);
      return { ok: false, error: "분석하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요." };
    }
  });
