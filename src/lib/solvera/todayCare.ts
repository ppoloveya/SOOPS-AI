/**
 * 오늘의 날씨(자외선·미세먼지·습도·기온)로 피부 관리 팁을 만든다. 규칙 기반이라 AI 호출이 없다.
 * 날씨 값은 weather.ts(Open-Meteo, 시·도 대표 좌표)에서 온다.
 */
import type { WeatherDay } from "./types.ts";
import type { SkinCondition } from "./diagnosis.ts";

export type Tone = "good" | "warn" | "bad";
export interface Gauge { label: string; value: string; word: string; tone: Tone }
export interface Tip { icon: string; text: string }

/** WHO 자외선 지수 구간. */
export function uvWord(uv: number): { word: string; tone: Tone } {
  return uv < 3 ? { word: "낮음", tone: "good" } : uv < 6 ? { word: "보통", tone: "warn" } : uv < 8 ? { word: "높음", tone: "bad" } : uv < 11 ? { word: "매우 높음", tone: "bad" } : { word: "위험", tone: "bad" };
}

/** 초미세먼지(PM2.5, ㎍/㎥) 한국 기준 구간. */
export function pmWord(pm: number): { word: string; tone: Tone } {
  return pm <= 15 ? { word: "좋음", tone: "good" } : pm <= 35 ? { word: "보통", tone: "warn" } : pm <= 75 ? { word: "나쁨", tone: "bad" } : { word: "매우 나쁨", tone: "bad" };
}

export function humidityWord(h: number): { word: string; tone: Tone } {
  return h < 40 ? { word: "건조", tone: "bad" } : h <= 65 ? { word: "쾌적", tone: "good" } : { word: "습함", tone: "warn" };
}

export function gauges(w: WeatherDay): Gauge[] {
  const out: Gauge[] = [
    { label: "자외선", value: w.uv.toFixed(0), ...uvWord(w.uv) },
    { label: "습도", value: `${Math.round(w.humidity)}%`, ...humidityWord(w.humidity) },
    { label: "기온", value: `${Math.round(w.temp)}°`, word: w.temp >= 28 ? "더움" : w.temp <= 5 ? "추움" : "무난", tone: w.temp >= 28 || w.temp <= 5 ? "warn" : "good" },
  ];
  if (typeof w.pm25 === "number") out.splice(1, 0, { label: "초미세먼지", value: `${Math.round(w.pm25)}`, ...pmWord(w.pm25) });
  return out;
}

/** 날씨와 (있다면) 진단된 피부 컨디션으로 오늘 팁을 최대 4개 고른다. 중요한 것부터. */
export function careTips(w: WeatherDay, skin?: Pick<SkinCondition, "hydration" | "oiliness" | "redness">): Tip[] {
  const tips: Tip[] = [];
  if (w.uv >= 8) tips.push({ icon: "☀️", text: "자외선이 매우 강해요. 선크림을 2시간마다 덧바르고, 낮 외출은 모자나 양산으로 막아 주세요. 자외선은 여드름 자국을 갈색으로 굳혀요." });
  else if (w.uv >= 6) tips.push({ icon: "☀️", text: "자외선이 높아요. 외출 15분 전에 선크림을 바르고 점심 무렵 한 번 덧발라 주세요." });
  else if (w.uv >= 3) tips.push({ icon: "🌤️", text: "아침에 선크림만 꼼꼼히 바르면 충분해요." });

  if (typeof w.pm25 === "number") {
    if (w.pm25 > 75) tips.push({ icon: "😷", text: "미세먼지가 매우 나빠요. 외출을 줄이고, 다녀오면 바로 순한 클렌저로 한 번 씻어 주세요. 박박 문지르지 마세요." });
    else if (w.pm25 > 35) tips.push({ icon: "😷", text: "미세먼지가 나빠요. 귀가 후 순한 클렌저로 한 번 씻고 충분히 헹구세요. 마스크는 자주 갈아 턱 마찰을 줄이세요." });
  }

  if (w.humidity < 40) tips.push({ icon: "💧", text: "공기가 건조해요. 보습을 한 겹 더하고, 세안 직후 3분 안에 수분 크림을 바르세요." });
  else if (w.humidity > 70) tips.push({ icon: "💦", text: "습해서 땀과 유분이 늘어요. 가벼운 젤 타입을 쓰고, 땀은 문지르지 말고 눌러서 닦으세요." });

  if (w.temp >= 28) tips.push({ icon: "🥵", text: "더워서 땀이 많아요. 땀을 흘리면 가능한 빨리 씻고, 마스크나 모자는 자주 갈아 주세요." });
  else if (w.temp <= 5) tips.push({ icon: "🥶", text: "추워서 피부 장벽이 약해져요. 보습 크림을 두껍게 바르기보다 보호막 역할로 한 겹 더하세요." });

  if (skin && skin.redness >= 55 && w.uv >= 3) tips.push({ icon: "🌿", text: "붉은 기가 있는 날 햇빛은 더 자극이 돼요. 진정 성분 위에 무기자차를 바르세요." });
  if (skin && skin.oiliness >= 65 && w.humidity > 65) tips.push({ icon: "🫧", text: "유분이 많은데 습하기까지 해서 모공이 막히기 쉬워요. 오일 프리 제품으로 가볍게 가세요." });

  if (!tips.length) tips.push({ icon: "🌿", text: "오늘은 날씨 부담이 적어요. 평소 루틴을 유지하세요." });
  return tips.slice(0, 4);
}

/** 오늘(서울 날짜) 값을 고른다. 응답에 없으면 가장 최근 날짜 값, 비어 있으면 null. */
export function pickToday(byDate: Record<string, WeatherDay>): WeatherDay | null {
  const keys = Object.keys(byDate).sort();
  return keys.length ? byDate[keys[keys.length - 1]] : null;
}
