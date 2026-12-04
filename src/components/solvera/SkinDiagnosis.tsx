import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { SoopsCharacter, SoopsSays } from "./SoopsCharacter";
import { diagnoseSkin } from "@/lib/solvera/diagnose.functions";
import { DEMO_CASES, type DemoCase } from "@/lib/solvera/demoCases";
import { GRADES, NOTE_MAX, normalizeDiagnosis, type Diagnosis, type LesionType } from "@/lib/solvera/diagnosis";
import { bounds, outlineLesion, outlinePath } from "@/lib/solvera/lesionOutline";
import { fitWithin, PHOTO_QUALITY } from "@/lib/solvera/photos";
import { REGIONS, fetchDailyWeather, isRegionKey, type RegionKey } from "@/lib/solvera/weather";
import { loadSession } from "@/lib/solvera/storage";
import { careTips, gauges, pickToday } from "@/lib/solvera/todayCare";
import type { WeatherDay } from "@/lib/solvera/types";
import { buildRoutine } from "@/lib/solvera/routine";
import { ampouleFit, ampouleLink, inAmpoule, AMPOULE } from "@/lib/solvera/ampoule";
import { appendHistory, clearHistory, compare, daysBetween, loadHistory, toRecord, type DxRecord } from "@/lib/solvera/dxHistory";

const NOTE_CHIPS = ["욱신거리고 아파요", "고름이 보여요", "3일째 안 들어가요", "생리 전이에요", "잠을 못 잤어요", "새 제품을 썼어요", "만지면 열감이 있어요"];
const STEPS = ["사진 밝기와 초점 확인", "피부결·모공 살펴보기", "병변 찾기", "여드름 유형 분류", "IGA 단계 판정", "전문의 코멘트 작성"];
const STEP_MS = 4500;
/** 예시 사진은 미리 분석해 둔 결과를 쓰므로, 분석 과정이 보이도록 이만큼 기다렸다 보여준다. */
const DEMO_STEP_MS = 1500;

const SPOT_COLOR: Record<LesionType, string> = {
  농포: "#F5C542",
  구진: "#FF6B8B",
  결절: "#C2185B",
  낭종: "#8E24AA",
  면포: "#7EE7EE",
  홍반: "#FF8A65",
  "색소침착·자국": "#B08968",
};

/** 사진을 긴 변 1024px JPEG로 다시 그린다. 위치·기기 정보(EXIF)가 빠지고 전송 크기가 작아진다. */
async function toJpegBase64(file: Blob): Promise<{ data: string; url: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const url = canvas.toDataURL("image/jpeg", PHOTO_QUALITY);
  return { data: url.slice(url.indexOf(",") + 1), url };
}

type Phase = "idle" | "loading" | "done";

export function SkinDiagnosis() {
  const [photo, setPhoto] = useState<{ data: string; url: string } | null>(null);
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [step, setStep] = useState(0);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Diagnosis | null>(null);
  const [demo, setDemo] = useState<DemoCase | null>(null);
  const [history, setHistory] = useState<DxRecord[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setHistory(loadHistory()); }, []);

  const remember = (d: Diagnosis, isDemo: boolean) => { if (d.usable) setHistory(appendHistory(toRecord(d, isDemo))); };

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c) setCode(c);
  }, []);

  useEffect(() => {
    if (phase !== "loading") return;
    setStep(0);
    const t = setInterval(() => setStep(s => Math.min(STEPS.length - 1, s + 1)), demo ? DEMO_STEP_MS : STEP_MS);
    return () => clearInterval(t);
  }, [phase, demo]);

  useEffect(() => {
    if (phase === "done") resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [phase]);

  const applyPhoto = async (file: Blob) => {
    setError("");
    try {
      setPhoto(await toJpegBase64(file));
      setResult(null);
      setPhase("idle");
    } catch {
      setError("사진을 열지 못했어요. 다른 사진으로 시도해 주세요.");
    }
  };

  const onPick = async (file: File | undefined) => {
    if (file) { setDemo(null); await applyPhoto(file); }
    if (input.current) input.current.value = "";
  };

  const loadSample = async (c: DemoCase) => {
    try {
      const res = await fetch(c.photo);
      if (!res.ok) throw new Error();
      await applyPhoto(await res.blob());
      setDemo(c);
      setNote(c.note);
    } catch {
      setError("예시 사진을 불러오지 못했어요.");
    }
  };

  const addChip = (chip: string) => setNote(n => (n.includes(chip) ? n : (n ? `${n.trim()} ${chip}.` : `${chip}.`)).slice(0, NOTE_MAX));

  const submit = async () => {
    if (!photo || (!consent && !demo)) return;
    setPhase("loading");
    setError("");
    setResult(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    if (demo) {
      await new Promise(r => setTimeout(r, DEMO_STEP_MS * STEPS.length + 600));
      const d = normalizeDiagnosis(demo.raw);
      setResult(d);
      remember(d, true);
      setPhase("done");
      return;
    }
    try {
      const res = await diagnoseSkin({ data: { image: photo.data, mediaType: "image/jpeg", note, consent: true, code: code || undefined } });
      if (res.ok) {
        setResult(res.diagnosis);
        remember(res.diagnosis, false);
        setPhase("done");
      } else {
        setError(res.error);
        if (res.error.includes("시연 코드")) setNeedCode(true);
        setPhase("idle");
      }
    } catch {
      setError("서버에 연결하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.");
      setPhase("idle");
    }
  };

  const reset = () => {
    setPhoto(null);
    setDemo(null);
    setNote("");
    setResult(null);
    setError("");
    setPhase("idle");
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const loading = phase === "loading";

  return (
    <div ref={top} className="min-h-full px-5 pb-12 pt-14 text-left md:pt-16">
      <Link to="/" className="mb-4 inline-block text-[12px] text-charcoal/65 underline-offset-2 hover:underline">← SOOPSAI 처음으로</Link>
      <div className="text-center">
        <div className="mx-auto w-fit border border-white/80 px-4 py-1.5 text-[10px] tracking-brand text-charcoal/70 uppercase">SOOPS-AI · 피부비서</div>
        <h1 className="mt-4 text-[24px] font-semibold leading-[1.35] text-ink">AI 피부 진단</h1>
        <ClinicalBadges />
      </div>
      {!result && !loading && (
        <SoopsSays className="mt-4">사진이랑 지금 느끼는 점을 알려주세요. 여드름 유형과 단계, 수분·유분까지 보고 오늘 할 일을 알려드릴게요.</SoopsSays>
      )}

      {loading && photo ? (
        <ScanningView url={photo.url} step={step} fast={!!demo} />
      ) : result ? null : (
        <>
          <section className="glass-surface mt-6 rounded-2xl p-4" aria-label="사진">
            <div className="text-[11px] tracking-brand text-muted-foreground uppercase">1 · 피부 사진</div>
            <input ref={input} type="file" accept="image/*" capture="user" className="sr-only" aria-label="피부 사진 선택"
              onChange={e => onPick(e.target.files?.[0])} />
            {photo ? (
              <div className="mt-3">
                <img src={photo.url} alt="분석할 피부 사진" className="max-h-72 w-full rounded-xl object-contain" />
                <button type="button" onClick={() => input.current?.click()} className="mt-2 text-[12px] text-charcoal/70 underline underline-offset-2">다른 사진으로 바꾸기</button>
              </div>
            ) : (
              <>
                <div className="mt-3 text-[13px] font-semibold text-ink">예시 사진으로 먼저 체험해 보세요</div>
                <p className="mt-0.5 text-[11px] text-charcoal/65">하나를 누르면 바로 분석 과정을 보여드려요.</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {DEMO_CASES.map(c => (
                    <button key={c.id} type="button" onClick={() => loadSample(c)} className="overflow-hidden rounded-xl border-2 border-plum/30 bg-white/50 text-left shadow-[0_10px_24px_-16px_rgba(44,26,83,0.5)] active:scale-[0.98]">
                      <img src={c.photo} alt="" className="h-28 w-full object-cover" />
                      <span className="block px-2.5 py-2 text-[12px] font-semibold text-plum">{c.title} <span aria-hidden>→</span></span>
                    </button>
                  ))}
                </div>
                <div className="mt-4 text-[11px] text-charcoal/65">내 사진으로 해보고 싶다면</div>
                <button type="button" onClick={() => input.current?.click()}
                  className="mt-1.5 flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-plum/30 bg-white/30 text-[12px] font-semibold text-plum/80">
                  <span className="text-[18px] leading-none">＋</span>사진 찍기 · 앨범에서 고르기
                </button>
              </>
            )}
            <p className="mt-2 text-[11px] leading-[1.5] text-charcoal/65">고민 부위가 화면 가운데 오도록, 밝은 자연광에서 화장 없이 찍어주세요.</p>
          </section>

          <section className="glass-surface mt-4 rounded-2xl p-4" aria-label="느낀 점">
            <label htmlFor="note" className="text-[11px] tracking-brand text-muted-foreground uppercase">2 · 지금 느끼는 점</label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {NOTE_CHIPS.map(c => (
                <button key={c} type="button" onClick={() => addChip(c)}
                  className={`rounded-full border px-3 py-1.5 text-[12px] ${note.includes(c) ? "border-plum/50 bg-plum/10 text-plum" : "border-white/80 bg-white/40 text-charcoal/80"}`}>{c}</button>
              ))}
            </div>
            <textarea id="note" value={note} onChange={e => setNote(e.target.value.slice(0, NOTE_MAX))} rows={3}
              placeholder="예: 오른쪽 볼에 3일 전부터 올라왔고, 누르면 아파요."
              className="mt-3 w-full resize-none rounded-xl border border-white/80 bg-white/50 p-3 text-[13px] leading-[1.5] text-ink placeholder:text-charcoal/40 focus:outline-none focus:ring-2 focus:ring-plum/30" />
            <div className="tnum text-right text-[10px] text-muted-foreground">{note.length}/{NOTE_MAX}</div>
          </section>

          {demo ? (
            <p className="mt-4 rounded-xl bg-white/45 px-3 py-2.5 text-[12px] leading-[1.5] text-charcoal/80">예시 사진은 서버로 보내지 않고 이 기기에서 바로 분석 과정을 보여드려요.</p>
          ) : (
            <label className="mt-4 flex items-start gap-2.5 px-1 text-[12px] leading-[1.5] text-charcoal/80">
              <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--plum)]" />
              <span>사진과 느낀 점을 AI 분석을 위해 전송하는 데 동의해요. 분석에만 쓰고 저장하지 않아요.</span>
            </label>
          )}

          {needCode && (
            <input value={code} onChange={e => setCode(e.target.value)} placeholder="시연 코드" aria-label="시연 코드"
              className="mt-3 w-full rounded-full border border-white/80 bg-white/50 px-4 py-2.5 text-[13px]" />
          )}

          <button type="button" onClick={submit} disabled={!photo || (!consent && !demo)}
            className="glass-lucky mt-4 min-h-[52px] w-full rounded-full px-5 text-[13px] font-bold tracking-[0.08em] transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40">
            AI 진단 받기
          </button>
        </>
      )}

      {error && <p className="mt-3 rounded-xl bg-rose/15 px-3 py-2 text-[12px] leading-[1.5] text-plum-deep" role="alert">{error}</p>}

      {result && photo && (
        <div ref={resultRef} className="scroll-mt-4">
          <DiagnosisReport d={result} photoUrl={photo.url} />
          <TrendCard history={history} onClear={() => { clearHistory(); setHistory([]); }} />
          <ShareButton d={result} />
          <button type="button" onClick={reset}
            className="glass-lucky mt-6 min-h-[52px] w-full rounded-full px-5 text-[13px] font-bold tracking-[0.08em] active:scale-[0.98]">
            다른 사진으로 다시 진단하기
          </button>
          <a href="/?record=1"
            className="mt-3 flex min-h-[48px] w-full items-center justify-center rounded-full border border-white/80 bg-white/40 px-5 text-[13px] font-semibold text-plum active:scale-[0.98]">
            7일 동안 변화 기록하기
          </a>
        </div>
      )}

      <p className="mt-8 text-center text-[10px] leading-[1.5] text-muted-foreground">SOOPS-AI 피부비서 · 사진은 저장하지 않아요</p>
    </div>
  );
}

function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${values.length === 1 ? 50 : (i / (values.length - 1)) * 100},${28 - ((v - min) / span) * 24}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" className="h-8 w-full" aria-hidden preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** 직전 진단과 비교한 변화. 결과 수치만 이 기기에 저장하고 사진은 저장하지 않는다. */
function TrendCard({ history, onClear }: { history: DxRecord[]; onClear: () => void }) {
  if (history.length === 0) return null;
  if (history.length === 1) {
    return (
      <section className="dx-rise glass-surface mt-6 rounded-2xl p-4" aria-label="변화 추적">
        <div className="text-[11px] tracking-brand text-muted-foreground uppercase">변화 추적</div>
        <p className="mt-2 text-[13px] leading-[1.6] text-ink">첫 기록이 저장됐어요. 같은 자리를 다시 진단하면 병변 수와 피부 컨디션이 어떻게 달라졌는지 비교해 드려요.</p>
        <p className="mt-1.5 text-[11px] text-charcoal/60">결과 수치만 이 기기에 저장하고, 사진은 저장하지 않아요.</p>
      </section>
    );
  }
  const cur = history[history.length - 1], prev = history[history.length - 2], first = history[0];
  const changes = compare(prev, cur);
  const days = daysBetween(first.at, cur.at);
  const tone = (b: boolean | null) => (b === null ? "text-charcoal/60" : b ? "text-forest" : "text-plum-deep");
  return (
    <section className="dx-rise glass-surface mt-6 rounded-2xl p-4" aria-label="변화 추적">
      <div className="flex items-center justify-between">
        <div className="text-[11px] tracking-brand text-muted-foreground uppercase">변화 추적 · 기록 {history.length}회{days > 0 ? ` · ${days}일` : ""}</div>
        {(prev.demo || cur.demo) && <span className="rounded-full bg-white/60 px-2 py-0.5 text-[10px] text-charcoal/65">예시 포함</span>}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {changes.map(c => (
          <div key={c.key}>
            <div className="flex items-baseline justify-between text-[12px]">
              <span className="font-semibold text-ink">{c.label}</span>
              <span className={`tnum text-[12px] font-semibold ${tone(c.better)}`}>
                {c.from} → {c.to}{c.delta !== 0 && <> {c.delta < 0 ? "▼" : "▲"}</>}
              </span>
            </div>
            <Spark values={history.map(h => h[c.key])} color="var(--plum)" />
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-[1.5] text-charcoal/60">직전 진단과 비교한 값이에요. 결과 수치만 이 기기에 저장하고 사진은 저장하지 않아요.</p>
      <button type="button" onClick={onClear} className="mt-1 text-[11px] text-charcoal/55 underline underline-offset-2">기록 지우기</button>
    </section>
  );
}

const REGION_KEY = "soopsai.dx.region";
const GAUGE_TONE = { good: "bg-moss/20 text-forest", warn: "bg-lilac/30 text-plum", bad: "bg-rose/30 text-plum-deep" } as const;

/** 지역을 고르면 오늘의 자외선·미세먼지·습도·기온으로 관리 팁을 보여준다. 정확한 위치는 쓰지 않고 시·도 대표 좌표만 날씨 서비스에 보낸다. */
function TodayCareCard({ skin, className = "" }: { skin?: Diagnosis["skin"]; className?: string }) {
  const [region, setRegion] = useState<RegionKey>("seoul");
  const [state, setState] = useState<{ status: "loading" } | { status: "error" } | { status: "ok"; w: WeatherDay }>({ status: "loading" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem(REGION_KEY); } catch { /* 무시 */ }
    const fromSession = loadSession()?.region;
    const pick = isRegionKey(saved) ? saved : isRegionKey(fromSession) ? fromSession : null;
    if (pick) setRegion(pick);
  }, []);

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    fetchDailyWeather(region, 0).then(by => {
      if (!alive) return;
      const w = pickToday(by);
      setState(w ? { status: "ok", w } : { status: "error" });
    });
    return () => { alive = false; };
  }, [region, tick]);

  const choose = (v: string) => {
    if (!isRegionKey(v)) return;
    setRegion(v);
    try { localStorage.setItem(REGION_KEY, v); } catch { /* 무시 */ }
  };

  return (
    <section className={`dx-rise glass-surface rounded-2xl p-4 ${className}`} aria-label="오늘의 날씨 관리">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] tracking-brand text-muted-foreground uppercase">오늘의 날씨 관리</div>
        <select value={region} onChange={e => choose(e.target.value)} aria-label="지역 선택"
          className="rounded-full border border-white/80 bg-white/60 px-3 py-1 text-[12px] font-semibold text-plum">
          {(Object.keys(REGIONS) as RegionKey[]).map(k => <option key={k} value={k}>{REGIONS[k].label}</option>)}
        </select>
      </div>
      {state.status === "loading" && <p className="mt-3 text-[12px] text-charcoal/65" role="status">오늘 날씨를 불러오는 중이에요…</p>}
      {state.status === "error" && (
        <p className="mt-3 text-[12px] text-charcoal/75" role="alert">날씨를 불러오지 못했어요. <button type="button" onClick={() => setTick(t => t + 1)} className="underline underline-offset-2">다시 시도</button></p>
      )}
      {state.status === "ok" && (
        <>
          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {gauges(state.w).map(g => (
              <div key={g.label} className={`rounded-xl px-1 py-2 text-center ${GAUGE_TONE[g.tone]}`}>
                <div className="text-[10px] opacity-80">{g.label}</div>
                <div className="tnum text-[17px] font-semibold leading-tight">{g.value}</div>
                <div className="text-[10.5px] font-semibold">{g.word}</div>
              </div>
            ))}
          </div>
          <ul className="mt-3 space-y-2">
            {careTips(state.w, skin).map(t => (
              <li key={t.text} className="flex gap-2 text-[12.5px] leading-[1.55] text-ink"><span aria-hidden>{t.icon}</span><span>{t.text}</span></li>
            ))}
          </ul>
          <p className="mt-2 text-[10.5px] text-charcoal/55">{REGIONS[region].label} 기준 · 날씨 정보 Open-Meteo · 위치는 시·도 단위만 사용해요</p>
        </>
      )}
    </section>
  );
}

function whenIcon(w: string) {
  if (/아침|기상/.test(w)) return "🌅";
  if (/낮|점심|외출/.test(w)) return "☀️";
  if (/저녁|밤|취침|자기/.test(w)) return "🌙";
  if (/점검|확인|기록/.test(w)) return "📷";
  if (/매일|계속|꾸준/.test(w)) return "🔁";
  if (/주|일|이후|뒤/.test(w)) return "📅";
  return "⏱️";
}

const STEP_ICON: Record<string, string> = { 세안: "🫧", "숲사이 앰플": "🌸", 진정: "🌿", 보습: "💧", "자외선 차단": "☀️", "농포 부위": "🩹" };

function RoutineCard({ d }: { d: Diagnosis }) {
  const base = buildRoutine(d);
  const amp = ampouleFit(d);
  // 앰플 단계는 세안 바로 뒤(보습 전)에 끼운다
  const r = amp ? { ...base, steps: [base.steps[0], amp, ...base.steps.slice(1)] } : base;
  const [open, setOpen] = useState(amp ? 1 : 0);
  const cur = r.steps[Math.min(open, r.steps.length - 1)];
  const isAmp = cur.label === "숲사이 앰플";
  return (
    <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".45s" }} aria-label="오늘의 아침 루틴">
      <div className="text-[11px] tracking-brand text-muted-foreground uppercase">오늘의 아침 루틴</div>
      <div className="mt-1 text-[15px] font-semibold text-ink">{r.headline}</div>
      <div className="-mx-1 mt-2 flex items-start gap-1 overflow-x-auto px-1 pb-1 pt-2" role="tablist" aria-label="루틴 단계">
        {r.steps.map((st, i) => {
          const on = i === open, brand = st.label === "숲사이 앰플";
          return (
            <div key={st.label} className="flex shrink-0 items-start gap-1">
              {i > 0 && <span className="mt-4 text-[11px] text-charcoal/30" aria-hidden>›</span>}
              <button type="button" role="tab" aria-selected={on} onClick={() => setOpen(i)} className="flex w-[58px] flex-col items-center gap-1 text-center">
                <span className={`flex h-11 w-11 items-center justify-center rounded-full text-[20px] transition ${brand ? "bg-plum text-white" : "bg-white/70"} ${on ? "ring-2 ring-plum ring-offset-2 ring-offset-transparent" : ""}`}>{STEP_ICON[st.label] ?? "•"}</span>
                <span className={`text-[10.5px] leading-[1.25] ${on ? "font-semibold text-ink" : "text-charcoal/65"}`}>{st.label}</span>
              </button>
            </div>
          );
        })}
      </div>
      <div className={`mt-2 rounded-xl p-3 text-[12.5px] leading-[1.55] ${isAmp ? "bg-plum/10" : "bg-white/55"}`} role="tabpanel">
        <div className="text-ink">{cur.action}</div>
        <span className="mt-1.5 flex flex-wrap gap-1">{cur.ingredients.map(g => <span key={g} className="rounded-full bg-white/80 px-2 py-0.5 text-[10.5px] text-plum">{g}{!isAmp && inAmpoule(g) ? " · 앰플에 있어요" : ""}</span>)}</span>
        {isAmp && amp && <span className="mt-1.5 block text-[10.5px] leading-[1.45] text-charcoal/60">{AMPOULE.name} ({AMPOULE.volume}) · {amp.note}</span>}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-semibold text-forest">좋아요</span>{r.use.map(u => <span key={u} className="rounded-full bg-forest/10 px-2 py-0.5 text-forest">{u}</span>)}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-semibold text-plum-deep">피해요</span>{r.avoid.map(u => <span key={u} className="rounded-full bg-plum-deep/10 px-2 py-0.5 text-plum-deep">{u}</span>)}
      </div>
      <details className="mt-3 text-[12px] leading-[1.55] text-ink"><summary className="cursor-pointer text-charcoal/70">오늘의 메이크업 보기</summary><p className="mt-1">{r.makeup}</p></details>
      <p className="mt-2 text-[10.5px] leading-[1.5] text-charcoal/55">{amp ? "숲사이 앰플 단계 외에는 일반적인 성분과 사용 원칙이에요. " : "제품이 아니라 일반적인 성분과 사용 원칙이에요. "}처방약은 피부과에서 받으세요.</p>
    </section>
  );
}

function AmpouleCard({ d }: { d: Diagnosis }) {
  const a = ampouleLink(d);
  const use = a.mode === "use";
  return (
    <section className={`dx-rise rounded-2xl p-4 ${use ? "bg-plum text-white" : "glass-surface"}`} style={{ animationDelay: ".47s" }} aria-label="내 결과와 숲사이 앰플">
      <div className="flex items-center gap-3">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[24px] ${use ? "bg-white/15" : "bg-plum/10"}`} aria-hidden>🌸</span>
        <div className="min-w-0">
          <div className={`text-[10.5px] tracking-brand uppercase ${use ? "text-white/70" : "text-muted-foreground"}`}>내 결과 × 숲사이 앰플</div>
          <div className="text-[15px] font-semibold leading-[1.35]">{a.headline}</div>
        </div>
      </div>
      <p className={`mt-3 text-[12.5px] leading-[1.6] ${use ? "text-white/90" : "text-charcoal/75"}`}>{a.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-2.5 py-1 text-[10.5px] ${use ? "bg-white/15" : "bg-plum/10 text-plum"}`}>{AMPOULE.name} · {AMPOULE.volume}</span>
        <span className={`rounded-full px-2.5 py-1 text-[10.5px] ${use ? "bg-white/15" : "bg-plum/10 text-plum"}`}>{AMPOULE.keyIngredients[0]}</span>
      </div>
      <a href={AMPOULE.reserveUrl} target="_blank" rel="noreferrer" className={`mt-3 flex min-h-[46px] w-full items-center justify-center rounded-full px-5 text-[13px] font-bold ${use ? "bg-white text-plum" : "bg-plum text-white"}`}>{a.cta} →</a>
      <p className={`mt-2 text-[10.5px] leading-[1.5] ${use ? "text-white/60" : "text-charcoal/55"}`}>앰플은 화장품이고 여드름 치료제가 아니에요.</p>
    </section>
  );
}

function summaryText(d: Diagnosis) {
  const total = d.lesions.reduce((n, l) => n + l.count, 0);
  const lines = [
    `SOOPS-AI 피부 진단`,
    `${d.acneType} · IGA ${d.grade}/4 (${d.gradeLabel}) · 병변 약 ${total}개`,
    `수분 ${d.skin.hydration} · 유분 ${d.skin.oiliness} · 홍조 ${d.skin.redness} · ${d.skin.skinType} 피부`,
    `안내: ${d.referral}`,
    ...d.plan.slice(0, 2).map(a => `· ${a.when} — ${a.action}`),
  ];
  return lines.join("\n");
}

function ShareButton({ d }: { d: Diagnosis }) {
  const [done, setDone] = useState(false);
  const share = async () => {
    const text = summaryText(d);
    try {
      if (navigator.share) await navigator.share({ title: "SOOPS-AI 피부 진단", text });
      else { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 2000); }
    } catch { /* 공유 취소 */ }
  };
  return (
    <button type="button" onClick={share}
      className="mt-6 flex min-h-[48px] w-full items-center justify-center rounded-full border border-plum/30 bg-white/50 px-5 text-[13px] font-semibold text-plum active:scale-[0.98]">
      {done ? "복사됐어요 ✓" : "결과 요약 공유하기"}
    </button>
  );
}

const PIPELINE = [
  ["사진 전처리", "이 기기에서 긴 변 1024px로 줄이고 위치·기기 정보(EXIF)를 지운 뒤 보내요."],
  ["Claude 비전 분석", "사진과 느낀 점을 함께 보고 병변 유형·개수·위치, 피부 컨디션을 구조화된 형식으로 답해요."],
  ["IGA 단계 판정", "피부과 임상에서 쓰는 IGA 0~4 기준에 맞춰 중증도를 정하고, 진료가 필요한지 가려요."],
  ["윤곽 따기", "AI가 짚은 위치 주변의 붉은 영역을 사진 픽셀에서 직접 따서 병변 지도를 그려요."],
  ["행동 계획", "오늘 밤부터 2주 후 점검까지 시간대별로 할 일과 피할 일을 만들어요."],
];

function HowItWorks() {
  return (
    <details className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".6s" }}>
      <summary className="cursor-pointer text-[11px] tracking-brand text-muted-foreground uppercase">분석은 이렇게 이뤄져요</summary>
      <ol className="mt-3 space-y-2.5">
        {PIPELINE.map(([t, b], i) => (
          <li key={t} className="flex gap-2.5 text-[12px] leading-[1.5]">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-plum text-[10px] font-bold text-white">{i + 1}</span>
            <span><span className="font-semibold text-ink">{t}</span><span className="text-charcoal/70"> · {b}</span></span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] leading-[1.5] text-charcoal/60">수분·유분·홍조는 사진으로 본 추정치이고 기기로 잰 값이 아니에요.</p>
    </details>
  );
}

function SummaryStrip({ d, total }: { d: Diagnosis; total: number }) {
  const sum = d.lesions.reduce((n, l) => n + l.count, 0) || 1;
  return (
    <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".05s" }} aria-label="한눈에 보기">
      <div className="grid grid-cols-3 divide-x divide-white/70 text-center">
        <div><div className="tnum text-[22px] font-semibold text-plum">{total}</div><div className="text-[10.5px] text-charcoal/65">보이는 병변</div></div>
        <div><div className="tnum text-[22px] font-semibold text-plum">{d.grade}<span className="text-[12px] text-charcoal/50">/4</span></div><div className="text-[10.5px] text-charcoal/65">IGA 단계</div></div>
        <div><div className="text-[13px] font-semibold leading-[1.6] text-plum">{d.referral.replace("로 지켜봐도 됨", " 관리")}</div><div className="text-[10.5px] text-charcoal/65">안내</div></div>
      </div>
      {d.lesions.length > 0 && (
        <>
          <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-white/60" aria-hidden>
            {d.lesions.map((l, i) => <div key={i} style={{ width: `${(l.count / sum) * 100}%`, background: SPOT_COLOR[l.type] }} />)}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-3 text-[10.5px] text-charcoal/70">
            {d.lesions.map((l, i) => <span key={i}>{l.type} {l.count}</span>)}
          </div>
        </>
      )}
    </section>
  );
}

function ScanningView({ url, step, fast }: { url: string; step: number; fast: boolean }) {
  return (
    <section className="mt-6" aria-label="분석 중" role="status" aria-live="polite">
      <div className="relative overflow-hidden rounded-2xl shadow-[0_24px_54px_-32px_rgba(44,26,83,0.6)]">
        <img src={url} alt="분석 중인 사진" className="block max-h-80 w-full object-cover" />
        <div className="dx-grid pointer-events-none absolute inset-0" aria-hidden />
        <div className="dx-scan-line pointer-events-none" aria-hidden />
        <div className="absolute left-3 top-3 rounded-full bg-black/45 px-3 py-1 text-[10px] tracking-brand text-white uppercase backdrop-blur">Analyzing</div>
      </div>
      <ol className="glass-surface mt-4 space-y-2 rounded-2xl p-4">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex items-center gap-2.5 text-[13px] transition-opacity ${i > step ? "opacity-35" : "opacity-100"}`}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${i < step ? "bg-plum text-white" : i === step ? "border-2 border-plum text-plum" : "border border-charcoal/30 text-charcoal/50"}`}>
              {i < step ? "✓" : i + 1}
            </span>
            <span className={i === step ? "font-semibold text-ink" : "text-charcoal/80"}>{s}{i === step && "…"}</span>
          </li>
        ))}
      </ol>
      <SoopsSays mood="think" className="mt-4">사진을 꼼꼼히 들여다보고 있어요{fast ? "…" : ". 보통 20~40초 걸려요."}</SoopsSays>
    </section>
  );
}

/**
 * 전문성 표시. 모두 실제로 이 분석에 쓰는 기준이다.
 * 자문해 주는 피부과 전문의가 생기면 EXPERT_CREDIT에 "○○○ 피부과 전문의 자문"처럼 적으면 배지 맨 앞에 나온다.
 * (실제 협업 없이 "전문의 공동 개발"이라고 쓰면 허위 표시가 된다.)
 */
const EXPERT_CREDIT = "";
const CLINICAL_BASIS = ["피부과 진료 기준 기반", "IGA 임상 중증도 0~4", "병변 7종 분류", "수분·유분·홍조 분석"];

function ClinicalBadges() {
  const items = EXPERT_CREDIT ? [EXPERT_CREDIT, ...CLINICAL_BASIS] : CLINICAL_BASIS;
  return (
    <div className="mt-3 flex flex-wrap justify-center gap-1.5" aria-label="분석 기준">
      {items.map((t, i) => (
        <span key={t} className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold ${i === 0 && EXPERT_CREDIT ? "border-plum bg-plum text-white" : "border-plum/20 bg-white/55 text-plum"}`}>
          {i === 0 ? "✓ " : ""}{t}
        </span>
      ))}
    </div>
  );
}

const REFERRAL_TONE: Record<Diagnosis["referral"], string> = {
  "홈케어로 지켜봐도 됨": "bg-moss/15 text-forest",
  "피부과 진료 권장": "bg-lilac/25 text-plum",
  "빨리 피부과 진료 필요": "bg-rose/25 text-plum-deep",
};

interface Traced { type: LesionType; path: string; box: ReturnType<typeof bounds>; cx: number; cy: number }

/** 사진 픽셀에서 각 병변의 붉은 영역 윤곽을 딴다. */
function useOutlines(url: string, d: Diagnosis) {
  const [state, setState] = useState<{ w: number; h: number; items: Traced[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx || !alive) return;
      ctx.drawImage(img, 0, 0);
      const pixels = ctx.getImageData(0, 0, w, h);
      const items = d.spots.map(s => {
        const o = outlineLesion(pixels, s.x * w, s.y * h, s.r * w);
        return { type: s.type, path: outlinePath(o.points), box: bounds(o.points), cx: o.cx, cy: o.cy };
      });
      setState({ w, h, items });
    };
    img.src = url;
    return () => { alive = false; };
  }, [url, d]);
  return state;
}

function MarkedPhoto({ url, d, legend = true }: { url: string; d: Diagnosis; legend?: boolean }) {
  const types = [...new Set(d.spots.map(s => s.type))];
  const traced = useOutlines(url, d);
  return (
    <section className="dx-rise" aria-label="병변 위치">
      <div className="relative overflow-hidden rounded-2xl bg-black shadow-[0_24px_54px_-32px_rgba(44,26,83,0.6)]">
        <img src={url} alt="병변 윤곽이 표시된 사진" className="block w-full" />
        {traced && <LesionOverlay {...traced} />}
        <div className="absolute left-3 top-3 rounded-full bg-black/50 px-3 py-1 text-[10px] tracking-brand text-white uppercase backdrop-blur">
          Lesion map · {d.spots.length}
        </div>
      </div>
      {legend && types.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-charcoal/75">
          {types.map(t => (
            <span key={t} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: SPOT_COLOR[t] }} />{t}</span>
          ))}
        </div>
      )}
    </section>
  );
}

/** 글자 폭 어림(한글 1em, 숫자·공백·기호 0.6em). */
function textWidth(text: string, fs: number) {
  return [...text].reduce((s, ch) => s + (/[가-힣]/.test(ch) ? 1 : 0.6), 0) * fs;
}

/**
 * 라벨은 사진 양쪽 가장자리에 세로로 줄 세운다. 사진 왼쪽 절반의 병변은 왼쪽 열, 오른쪽 절반은 오른쪽 열.
 * 각 열에서 병변 높이 순으로 놓고 겹치면 아래로 밀며, 넘치면 위로 당긴다.
 */
function layoutLabels(items: Traced[], w: number, h: number, fs: number) {
  const lh = fs * 1.55, gap = fs * 0.4, margin = fs * 0.5, top = fs * 2.4;
  const rows = items.map((it, i) => {
    const pad = Math.max(4, (it.box.maxX - it.box.minX) * 0.25);
    const box = { minX: it.box.minX - pad, maxX: it.box.maxX + pad, minY: it.box.minY - pad, maxY: it.box.maxY + pad };
    const lw = textWidth(`${String(i + 1).padStart(2, "0")} ${it.type}`, fs) + fs * 1.6;
    const right = it.cx >= w / 2;
    return { it, i, box, lw, right, lx: right ? w - margin - lw : margin, ly: 0 };
  });
  for (const side of [false, true]) {
    const col = rows.filter(r => r.right === side).sort((a, b) => a.it.cy - b.it.cy);
    let next = top;
    for (const r of col) {
      // 라벨이 자기 병변을 가리면(병변이 가장자리에 붙은 경우) 병변 위쪽으로 올린다.
      const covers = r.lx < r.box.maxX && r.lx + r.lw > r.box.minX;
      const want = covers ? r.box.minY - lh - gap : r.it.cy - lh / 2;
      r.ly = Math.max(next, want);
      next = r.ly + lh + gap;
    }
    const overflow = next - gap - (h - margin);
    if (overflow > 0) for (const r of col) r.ly = Math.max(top, r.ly - overflow);
  }
  return rows;
}

/** 윤곽선이 하나씩 그려지고, 모서리 괄호와 번호 라벨이 붙는 분석 오버레이. */
function LesionOverlay({ w, h, items }: { w: number; h: number; items: Traced[] }) {
  const fs = w * 0.03;
  const stroke = Math.max(1.5, w * 0.0035);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <filter id="dx-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={stroke * 1.4} result="b" />
          <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>
      {layoutLabels(items, w, h, fs).map(({ it, i, box: { minX, maxX, minY, maxY }, lx, ly, lw, right }) => {
        const c = SPOT_COLOR[it.type];
        const delay = 0.35 + i * 0.28;
        const arm = Math.min(maxX - minX, maxY - minY) * 0.28;
        const ax = right ? maxX : minX;
        const lh = fs * 1.55;
        return (
          <g key={i}>
            <path d={it.path} fill={c} fillOpacity={0.16} stroke={c} strokeWidth={stroke} strokeLinejoin="round" filter="url(#dx-glow)"
              pathLength={1} className="dx-trace" style={{ animationDelay: `${delay}s` }} />
            <path d={`M${minX} ${minY + arm}V${minY}H${minX + arm} M${maxX - arm} ${minY}H${maxX}V${minY + arm} M${maxX} ${maxY - arm}V${maxY}H${maxX - arm} M${minX + arm} ${maxY}H${minX}V${maxY - arm}`}
              fill="none" stroke="white" strokeOpacity={0.85} strokeWidth={stroke * 0.7} className="dx-fade" style={{ animationDelay: `${delay + 0.5}s` }} />
            <g className="dx-fade" style={{ animationDelay: `${delay + 0.7}s` }}>
              <path d={ly + lh <= minY
                  ? `M${(minX + maxX) / 2} ${minY}L${Math.min(lx + lw - fs, Math.max(lx + fs, (minX + maxX) / 2))} ${ly + lh}`
                  : `M${ax} ${(minY + maxY) / 2}L${right ? lx : lx + lw} ${ly + lh / 2}`}
                stroke="white" strokeOpacity={0.8} strokeWidth={stroke * 0.6} />
              <rect x={lx} y={ly} width={lw} height={lh} rx={fs * 0.35} fill="rgba(20,12,40,0.74)" />
              <circle cx={lx + fs * 0.62} cy={ly + lh / 2} r={fs * 0.28} fill={c} />
              <text x={lx + fs * 1.1} y={ly + lh / 2} dominantBaseline="central" fontSize={fs} fill="white" fontWeight={600} fontFamily="Pretendard Variable, sans-serif">
                {`${String(i + 1).padStart(2, "0")} ${it.type}`}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

function Meter({ label, value, word, from, to }: { label: string; value: number; word: string; from: string; to: string }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-[12px]">
        <span className="font-semibold text-ink">{label}</span>
        <span className="text-charcoal/75"><span className="tnum text-[15px] font-semibold text-plum">{value}</span> · {word}</span>
      </div>
      <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-white/60">
        <div className="dx-bar absolute inset-y-0 left-0 rounded-full" style={{ width: `${value}%`, background: `linear-gradient(90deg, ${from}, ${to})` }} />
      </div>
    </div>
  );
}

const LEVEL_TONE: Record<string, string> = { 경미: "bg-moss/20 text-forest", 중간: "bg-lilac/30 text-plum", 심함: "bg-rose/30 text-plum-deep" };

function SkinConditionCard({ d }: { d: Diagnosis }) {
  const s = d.skin;
  return (
    <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".25s" }} aria-label="피부 컨디션">
      <div className="flex items-center justify-between">
        <div className="text-[11px] tracking-brand text-muted-foreground uppercase">피부 컨디션 · 사진 추정</div>
        <span className="rounded-full bg-plum px-2.5 py-0.5 text-[11px] font-semibold text-white">{s.skinType} 피부</span>
      </div>
      <div className="mt-3 space-y-3">
        <Meter label="표면 수분" value={s.hydration} word={s.hydrationLabel} from="#B9E6F2" to="#4FB3D9" />
        <Meter label="유분" value={s.oiliness} word={s.oilLabel} from="#F7E3A1" to="#E2A93B" />
        <Meter label="홍조·붉은 기" value={s.redness} word={s.rednessLabel} from="#FBD3DC" to="#E5577A" />
        <Meter label="피부결" value={s.smoothness} word={s.smoothness >= 70 ? "매끈함" : s.smoothness >= 45 ? "보통" : "거칠어요"} from="#E4DDF5" to="#8B6CC9" />
      </div>
      {s.basis && <p className="mt-3 text-[11px] leading-[1.5] text-charcoal/65">판단 근거 · {s.basis}</p>}
      {d.others.length > 0 && (
        <div className="mt-4">
          <div className="text-[11px] tracking-brand text-muted-foreground uppercase">함께 보이는 피부 문제</div>
          <ul className="mt-2 space-y-2">
            {d.others.map((o, i) => (
              <li key={i} className="flex items-start gap-2 text-[12px] leading-[1.5]">
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${LEVEL_TONE[o.level]}`}>{o.level}</span>
                <span><span className="font-semibold text-ink">{o.name}</span>{o.note && <span className="text-charcoal/70"> · {o.note}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function DiagnosisReport({ d, photoUrl }: { d: Diagnosis; photoUrl: string }) {
  if (!d.usable) {
    return (
      <section className="glass-surface mt-6 rounded-2xl p-4" aria-label="진단 결과">
        <div className="text-[11px] tracking-brand text-muted-foreground uppercase">사진을 다시 찍어주세요</div>
        <p className="mt-2 text-[13px] leading-[1.6] text-ink">{d.imageIssue || "이 사진으로는 피부 상태를 판단하기 어려워요."}</p>
      </section>
    );
  }
  const total = d.lesions.reduce((s, l) => s + l.count, 0);
  return (
    <div className="mt-6 space-y-4" aria-label="진단 결과">
      <MarkedPhoto url={photoUrl} d={d} />
      <SummaryStrip d={d} total={total} />

      <section className="dx-rise rounded-2xl bg-gradient-to-br from-plum-deep to-plum p-5 text-white shadow-[0_24px_54px_-32px_rgba(44,26,83,0.6)]" style={{ animationDelay: ".1s" }}>
        <div className="flex items-center justify-between text-[10px] tracking-brand text-white/60 uppercase">
          <span>Diagnosis</span><span>IGA Clinical Scale</span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <h2 className="text-[22px] font-semibold leading-tight">{d.acneType}</h2>
          {d.pustular && d.acneType !== "화농성 여드름" && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px]">화농 동반</span>}
        </div>
        <div className="mt-4 flex items-end justify-between">
          <div>
            <div className="text-[11px] text-white/60">중증도 (IGA)</div>
            <div className="tnum text-[34px] font-semibold leading-none">{d.grade}<span className="text-[15px] text-white/60"> / 4 단계</span></div>
          </div>
          <div className="text-[17px] font-semibold">{d.gradeLabel}</div>
        </div>
        <div className="mt-3 grid grid-cols-5 gap-1" aria-hidden>
          {GRADES.map(g => <div key={g.grade} className={`h-1.5 rounded-full ${g.grade <= d.grade ? "bg-white" : "bg-white/20"}`} />)}
        </div>
        <div className="mt-1 grid grid-cols-5 text-center text-[9px] text-white/55">
          {GRADES.map(g => <span key={g.grade} className={g.grade === d.grade ? "font-bold text-white" : ""}>{g.label}</span>)}
        </div>
        <p className="mt-3 text-[12px] leading-[1.5] text-white/80">{GRADES[d.grade].detail}</p>
        <p className="mt-3 border-t border-white/15 pt-3 text-[10.5px] leading-[1.5] text-white/60">
          피부과 임상에서 쓰는 IGA(Investigator's Global Assessment) 0~4 중증도 기준으로 판정했어요.
        </p>
      </section>

      {d.lesions.length > 0 && (
        <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".2s" }} aria-label="보이는 병변">
          <div className="text-[11px] tracking-brand text-muted-foreground uppercase">보이는 병변 · 약 {total}개</div>
          <ul className="mt-2 divide-y divide-white/60">
            {d.lesions.map((l, i) => (
              <li key={i} className="flex items-center justify-between gap-2 py-2 text-[13px]">
                <span className="flex items-center gap-2 font-semibold text-ink"><span className="h-2.5 w-2.5 rounded-full" style={{ background: SPOT_COLOR[l.type] }} />{l.type}</span>
                <span className="flex-1 text-right text-charcoal/70">{l.location}</span>
                <span className="tnum w-10 text-right text-plum">{l.count}개</span>
              </li>
            ))}
          </ul>
          {d.findings && <p className="mt-2 text-[12px] leading-[1.6] text-charcoal/80">{d.findings}</p>}
        </section>
      )}

      <SkinConditionCard d={d} />

      <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".3s" }} aria-label="AI 피부과 전문의 코멘트">
        <div className="flex items-center gap-2.5">
          <SoopsCharacter size={48} mood="happy" className="shrink-0" />
          <div>
            <div className="text-[13px] font-semibold text-ink">SOOPS-AI 피부비서</div>
            <div className="text-[10px] text-muted-foreground">피부과 전문의 관점으로 봤어요</div>
          </div>
        </div>
        <p className="mt-3 whitespace-pre-line rounded-2xl rounded-tl-sm bg-white/55 p-3.5 text-[14px] leading-[1.7] text-ink">{d.doctorComment}</p>
        {d.noteReflection && <p className="mt-2 text-[11px] leading-[1.5] text-charcoal/60">느낀 점 반영 · {d.noteReflection}</p>}
      </section>

      {(d.plan.length > 0 || d.avoid.length > 0) && (
        <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".4s" }} aria-label="처방 행동 계획">
          <div className="flex items-center justify-between">
            <div className="text-[11px] tracking-brand text-muted-foreground uppercase">전문의 처방 · 이렇게 하세요</div>
            <span className="rounded-full bg-plum/10 px-2 py-0.5 text-[10px] text-plum">{d.acneType.split("(")[0]} · {d.gradeLabel}</span>
          </div>
          {d.plan.length > 0 && (
            <ul className="mt-3 space-y-2">
              {d.plan.map((a, i) => (
                <li key={i} className="rounded-xl bg-white/55 p-2.5">
                  <div className="flex items-start gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-plum/10 text-[18px]" aria-hidden>{whenIcon(a.when)}</span>
                    <div className="min-w-0">
                      <div className="text-[10px] font-bold tracking-[0.08em] text-plum">{a.when}</div>
                      <div className="text-[13px] font-semibold leading-[1.45] text-ink">{a.action}</div>
                    </div>
                  </div>
                  {a.why && <details className="mt-1 pl-[46px] text-[11px] leading-[1.5] text-charcoal/65"><summary className="cursor-pointer text-plum/80">왜 그런가요?</summary><p className="mt-0.5">{a.why}</p></details>}
                </li>
              ))}
            </ul>
          )}
          {d.avoid.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-plum-deep">✕ 피해주세요</span>
              {d.avoid.map((t, i) => <span key={i} className="rounded-full bg-plum-deep/10 px-2.5 py-1 text-[11.5px] leading-[1.35] text-plum-deep">{t}</span>)}
            </div>
          )}
        </section>
      )}

      <RoutineCard d={d} />
      <AmpouleCard d={d} />
      <TodayCareCard skin={d.skin} />

      <section className={`dx-rise rounded-2xl p-4 ${REFERRAL_TONE[d.referral]}`} style={{ animationDelay: ".5s" }} aria-label="진료 안내">
        <div className="text-[14px] font-semibold">{d.referral}</div>
        {d.referralReason && <p className="mt-1 text-[12px] leading-[1.5] opacity-85">{d.referralReason}</p>}
      </section>

      <HowItWorks />
    </div>
  );
}

