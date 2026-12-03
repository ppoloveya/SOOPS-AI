/**
 * 오늘의 아침 루틴. 진단 결과(피부 컨디션·단계·화농 여부)로 규칙에 따라 만든다.
 * 서버·AI 호출이 없고, 제품이 아니라 일반적인 성분·사용 원칙만 안내한다.
 */
import type { Diagnosis } from "./diagnosis.ts";

export interface RoutineStep { label: string; action: string; ingredients: string[] }
export interface Routine { steps: RoutineStep[]; use: string[]; avoid: string[]; makeup: string; headline: string }

export function buildRoutine(d: Diagnosis): Routine {
  const { hydration, oiliness, redness } = d.skin;
  const inflamed = d.grade >= 2 || redness >= 50 || d.pustular;
  const dry = hydration < 50, oily = oiliness >= 60;

  const cleanse: RoutineStep = {
    label: "세안",
    action: oily ? "미지근한 물에 약산성 젤 클렌저로 30초, 문지르지 말고 헹구세요." : "아침엔 미지근한 물로 헹구거나 순한 클렌저를 짧게 쓰세요.",
    ingredients: oily ? ["약산성 젤 클렌저"] : ["순한 약산성 클렌저"],
  };
  const calm: RoutineStep | null = inflamed
    ? { label: "진정", action: "붉은 부위에 진정 에센스나 크림을 얇게 덧바르세요.", ingredients: ["병풀(시카)", "판테놀", "알로에"] }
    : null;
  const moisture: RoutineStep = {
    label: "보습",
    action: dry ? "세안 후 3분 안에 수분 로션이나 젤을 충분히 바르세요." : oily ? "가벼운 젤 타입을 얇게 바르세요." : "가벼운 로션을 얇게 바르세요.",
    ingredients: dry ? ["세라마이드", "히알루론산", "판테놀"] : oily ? ["나이아신아마이드 2~5%", "히알루론산"] : ["세라마이드", "판테놀"],
  };
  const sun: RoutineStep = {
    label: "자외선 차단",
    action: `SPF 30 이상을 ${oily ? "오일프리·산뜻한 타입으로" : "충분한 양으로"} 바르세요. 자외선은 붉은 자국을 갈색으로 굳혀요.`,
    ingredients: inflamed ? ["무기자차(징크옥사이드·티타늄디옥사이드)"] : ["자외선 차단 성분(무기자차 또는 유기자차)"],
  };
  const patch: RoutineStep | null = d.pustular
    ? { label: "농포 부위", action: "고름이 보이는 병변에만 하이드로콜로이드 패치를 붙이세요. 짜지 마세요.", ingredients: ["하이드로콜로이드 패치"] }
    : null;

  const use = [...new Set([...(dry ? ["세라마이드", "히알루론산"] : []), ...(oily ? ["나이아신아마이드"] : []), ...(inflamed ? ["병풀", "판테놀"] : []), ...(!inflamed && !dry && !oily ? ["판테놀"] : [])])];
  const avoid = [
    ...(inflamed ? ["스크럽·필링 패드", "고농도 AHA·BHA", "레티놀(염증이 가라앉기 전까지)"] : ["스크럽·필링 패드"]),
    ...(dry ? ["알코올 함량이 높은 토너"] : []),
    ...(oily ? ["두꺼운 오일·밤 타입 크림"] : []),
  ];

  const makeup = d.pustular || inflamed
    ? "베이스는 얇게. 병변은 패치로 가린 뒤 컨실러를 톡톡 얹듯이만 쓰고, 두꺼운 파운데이션과 문지르는 메이크업은 피하세요."
    : oily
      ? "번들거리는 T존만 가볍게 파우더로 정리하고, 건조한 곳엔 덧바르지 마세요."
      : dry
        ? "수분 프라이머나 촉촉한 쿠션처럼 광이 도는 베이스가 잘 맞아요."
        : "가벼운 베이스에 자외선 차단제만으로 충분해요.";

  const headline = inflamed ? "오늘은 진정과 보호가 먼저예요" : dry ? "오늘은 수분 채우기가 먼저예요" : oily ? "오늘은 산뜻하게, 번들거림 관리예요" : "지금 루틴을 유지하면 돼요";
  return { steps: [cleanse, ...(calm ? [calm] : []), moisture, sun, ...(patch ? [patch] : [])], use, avoid, makeup, headline };
}
