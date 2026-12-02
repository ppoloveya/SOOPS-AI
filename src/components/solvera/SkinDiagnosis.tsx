import { useEffect, useRef, useState } from "react";
import { diagnoseSkin } from "@/lib/solvera/diagnose.functions";
import { GRADES, NOTE_MAX, type Diagnosis, type LesionType } from "@/lib/solvera/diagnosis";
import { fitWithin, PHOTO_QUALITY } from "@/lib/solvera/photos";

const NOTE_CHIPS = ["욱신거리고 아파요", "고름이 보여요", "3일째 안 들어가요", "생리 전이에요", "잠을 못 잤어요", "새 제품을 썼어요", "만지면 열감이 있어요"];
/** 시연용 예시 사진(팀 사진). 새 사진으로 바꾸려면 같은 이름으로 파일만 교체하면 된다. */
const SAMPLE_PHOTO = "/demo/sample-skin.jpg";
const SAMPLE_NOTE = "오른쪽 볼에 이틀 전부터 올라왔어요. 누르면 살짝 아프고, 생리 전이에요.";
const STEPS = ["사진 밝기와 초점 확인", "피부결·모공 살펴보기", "병변 찾기", "여드름 유형 분류", "IGA 단계 판정", "전문의 코멘트 작성"];
const STEP_MS = 4500;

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
  const input = useRef<HTMLInputElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("code");
    if (c) setCode(c);
  }, []);

  useEffect(() => {
    if (phase !== "loading") return;
    setStep(0);
    const t = setInterval(() => setStep(s => Math.min(STEPS.length - 1, s + 1)), STEP_MS);
    return () => clearInterval(t);
  }, [phase]);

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
    if (file) await applyPhoto(file);
    if (input.current) input.current.value = "";
  };

  const loadSample = async () => {
    try {
      const res = await fetch(SAMPLE_PHOTO);
      if (!res.ok) throw new Error();
      await applyPhoto(await res.blob());
      setNote(n => n || SAMPLE_NOTE);
    } catch {
      setError("예시 사진을 불러오지 못했어요.");
    }
  };

  const addChip = (chip: string) => setNote(n => (n.includes(chip) ? n : (n ? `${n.trim()} ${chip}.` : `${chip}.`)).slice(0, NOTE_MAX));

  const submit = async () => {
    if (!photo || !consent) return;
    setPhase("loading");
    setError("");
    setResult(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    try {
      const res = await diagnoseSkin({ data: { image: photo.data, mediaType: "image/jpeg", note, consent: true, code: code || undefined } });
      if (res.ok) {
        setResult(res.diagnosis);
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
    setNote("");
    setResult(null);
    setError("");
    setPhase("idle");
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const loading = phase === "loading";

  return (
    <div ref={top} className="min-h-full px-5 pb-12 pt-14 text-left md:pt-16">
      <div className="text-center">
        <div className="mx-auto w-fit border border-white/80 px-4 py-1.5 text-[10px] tracking-brand text-charcoal/70 uppercase">AI Skin Clinic</div>
        <h1 className="mt-4 text-[24px] font-semibold leading-[1.35] text-ink">AI 피부과 전문의가<br />사진을 봐드려요</h1>
        <p className="mt-2 text-[12px] leading-[1.6] text-charcoal/70">사진과 지금 느끼는 점을 알려주시면<br />여드름 유형과 단계를 판단하고 코멘트를 드려요.</p>
      </div>

      {loading && photo ? (
        <ScanningView url={photo.url} step={step} />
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
                <button type="button" onClick={() => input.current?.click()}
                  className="mt-3 flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed border-plum/30 bg-white/40 text-plum">
                  <span className="text-[28px] leading-none">＋</span>
                  <span className="mt-2 text-[13px] font-semibold">사진 찍기 · 앨범에서 고르기</span>
                </button>
                <button type="button" onClick={loadSample} className="mt-2 w-full rounded-full border border-white/80 bg-white/40 py-2.5 text-[12px] font-semibold text-plum">
                  예시 사진으로 해보기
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

          <label className="mt-4 flex items-start gap-2.5 px-1 text-[12px] leading-[1.5] text-charcoal/80">
            <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--plum)]" />
            <span>사진과 느낀 점을 AI 분석을 위해 전송하는 데 동의해요. 분석에만 쓰고 저장하지 않아요.</span>
          </label>

          {needCode && (
            <input value={code} onChange={e => setCode(e.target.value)} placeholder="시연 코드" aria-label="시연 코드"
              className="mt-3 w-full rounded-full border border-white/80 bg-white/50 px-4 py-2.5 text-[13px]" />
          )}

          <button type="button" onClick={submit} disabled={!photo || !consent}
            className="glass-lucky mt-4 min-h-[52px] w-full rounded-full px-5 text-[13px] font-bold tracking-[0.08em] transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40">
            AI 진단 받기
          </button>
        </>
      )}

      {error && <p className="mt-3 rounded-xl bg-rose/15 px-3 py-2 text-[12px] leading-[1.5] text-plum-deep" role="alert">{error}</p>}

      {result && photo && (
        <div ref={resultRef} className="scroll-mt-4">
          <DiagnosisReport d={result} photoUrl={photo.url} />
          <button type="button" onClick={reset}
            className="glass-lucky mt-6 min-h-[52px] w-full rounded-full px-5 text-[13px] font-bold tracking-[0.08em] active:scale-[0.98]">
            다른 사진으로 다시 진단하기
          </button>
        </div>
      )}

      <p className="mt-8 text-center text-[10px] leading-[1.5] text-muted-foreground">SOOPSAI AI Skin Clinic · 데모데이 시연 · 사진은 저장하지 않아요</p>
    </div>
  );
}

function ScanningView({ url, step }: { url: string; step: number }) {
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
      <p className="mt-2 text-center text-[11px] text-charcoal/60">AI 피부과 전문의가 사진을 보고 있어요 · 보통 20~40초</p>
    </section>
  );
}

const REFERRAL_TONE: Record<Diagnosis["referral"], string> = {
  "홈케어로 지켜봐도 됨": "bg-moss/15 text-forest",
  "피부과 진료 권장": "bg-lilac/25 text-plum",
  "빨리 피부과 진료 필요": "bg-rose/25 text-plum-deep",
};

function MarkedPhoto({ url, d }: { url: string; d: Diagnosis }) {
  const types = [...new Set(d.spots.map(s => s.type))];
  return (
    <section className="dx-rise" aria-label="병변 위치">
      <div className="relative overflow-hidden rounded-2xl shadow-[0_24px_54px_-32px_rgba(44,26,83,0.6)]">
        <img src={url} alt="병변 위치가 표시된 사진" className="block w-full" />
        {d.spots.map((s, i) => (
          <span key={i} className="dx-spot absolute block h-4 w-4 rounded-full border-2"
            style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%`, transform: "translate(-50%,-50%)", color: SPOT_COLOR[s.type], borderColor: SPOT_COLOR[s.type], boxShadow: "0 0 0 1px rgba(0,0,0,.35)", animationDelay: `${0.15 * i}s` }}
            title={s.type} />
        ))}
      </div>
      {types.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-charcoal/75">
          {types.map(t => (
            <span key={t} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: SPOT_COLOR[t] }} />{t}</span>
          ))}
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

      <section className="dx-rise rounded-2xl bg-gradient-to-br from-plum-deep to-plum p-5 text-white shadow-[0_24px_54px_-32px_rgba(44,26,83,0.6)]" style={{ animationDelay: ".1s" }}>
        <div className="flex items-center justify-between text-[10px] tracking-brand text-white/60 uppercase">
          <span>Diagnosis</span><span>신뢰도 {d.confidence}</span>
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

      <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".3s" }} aria-label="AI 피부과 전문의 코멘트">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-plum to-plum-deep text-[12px] font-bold text-white">AI</div>
          <div>
            <div className="text-[13px] font-semibold text-ink">AI 피부과 전문의</div>
            <div className="text-[10px] text-muted-foreground">SOOPSAI Skin Clinic</div>
          </div>
        </div>
        <p className="mt-3 whitespace-pre-line rounded-2xl rounded-tl-sm bg-white/55 p-3.5 text-[14px] leading-[1.7] text-ink">{d.doctorComment}</p>
        {d.noteReflection && <p className="mt-2 text-[11px] leading-[1.5] text-charcoal/60">느낀 점 반영 · {d.noteReflection}</p>}
      </section>

      {(d.careTips.length > 0 || d.avoid.length > 0) && (
        <section className="dx-rise glass-surface rounded-2xl p-4" style={{ animationDelay: ".4s" }} aria-label="관리 방법">
          {d.careTips.length > 0 && <>
            <div className="text-[11px] tracking-brand text-muted-foreground uppercase">오늘부터 이렇게</div>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-[1.5] text-ink">{d.careTips.map((t, i) => <li key={i} className="flex gap-2"><span className="text-forest">✓</span>{t}</li>)}</ul>
          </>}
          {d.avoid.length > 0 && <>
            <div className="mt-4 text-[11px] tracking-brand text-muted-foreground uppercase">피해주세요</div>
            <ul className="mt-2 space-y-1.5 text-[13px] leading-[1.5] text-ink">{d.avoid.map((t, i) => <li key={i} className="flex gap-2"><span className="text-plum-deep">✕</span>{t}</li>)}</ul>
          </>}
        </section>
      )}

      <section className={`dx-rise rounded-2xl p-4 ${REFERRAL_TONE[d.referral]}`} style={{ animationDelay: ".5s" }} aria-label="진료 안내">
        <div className="text-[14px] font-semibold">{d.referral}</div>
        {d.referralReason && <p className="mt-1 text-[12px] leading-[1.5] opacity-85">{d.referralReason}</p>}
      </section>
    </div>
  );
}
