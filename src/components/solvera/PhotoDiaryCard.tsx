import { useCallback, useEffect, useRef, useState } from "react";
import { trackEvent } from "@/lib/solvera/analytics";
import { clearPhotos, comparePair, deletePhoto, listPhotos, savePhoto, type PhotoRecord } from "@/lib/solvera/photos";
import { todayISO } from "@/lib/solvera/storage";

interface Shown extends PhotoRecord { url: string }

const MAX_THUMBS = 14;

/**
 * 사진 일기. 오늘의 사진을 남기고 시간순으로 비교한다. 사진은 이 기기에만 저장하며 서버로 보내지 않는다.
 * 이 카드는 기록과 비교만 한다. 사진 분석은 /diagnosis(AI 피부 진단)에서 따로 한다.
 */
export function PhotoDiaryCard() {
  const [photos, setPhotos] = useState<Shown[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef<string[]>([]);
  const today = todayISO();

  const reload = useCallback(async () => {
    try {
      const records = await listPhotos();
      urls.current.forEach(u => URL.revokeObjectURL(u));
      const shown = records.map(r => ({ ...r, url: URL.createObjectURL(r.blob) }));
      urls.current = shown.map(s => s.url);
      setPhotos(shown);
    } catch {
      setStatus("이 브라우저에서는 사진을 저장할 수 없어요. 사생활 보호 모드라면 끄고 다시 시도해 주세요.");
    }
  }, []);

  useEffect(() => {
    reload();
    return () => urls.current.forEach(u => URL.revokeObjectURL(u));
  }, [reload]);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setStatus("");
    try {
      await savePhoto(today, file);
      trackEvent("photo_added");
      setSelected(today);
      await reload();
      setStatus("오늘 사진을 이 기기에 저장했어요.");
    } catch {
      setStatus("사진을 저장하지 못했어요. 다른 사진으로 다시 시도해 주세요.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const hasToday = photos.some(p => p.date === today);
  const pair = comparePair(photos);
  const current = photos.find(p => p.date === selected);
  const thumbs = photos.slice(-MAX_THUMBS);

  return (
    <div className="glass-surface mt-6 rounded-2xl p-4 text-left" aria-label="사진 일기">
      <div className="text-[11px] tracking-brand text-muted-foreground uppercase">사진 일기 · 이 기기에만 저장</div>
      <p className="mt-2 text-[12px] leading-[1.6] text-charcoal/75">
        같은 자리, 같은 조명(창가의 자연광), 화장 없이 정면, 팔 길이 거리에서 찍으면 비교하기 쉬워요.
      </p>
      <input ref={input} type="file" accept="image/*" capture="user" className="sr-only" aria-label="피부 사진 선택"
        onChange={e => onPick(e.target.files?.[0])} />
      <button type="button" disabled={busy} onClick={() => input.current?.click()}
        className="mt-3 rounded-full border border-white/80 bg-white/50 px-4 py-2.5 text-[13px] font-semibold text-plum disabled:opacity-50">
        {busy ? "저장 중..." : hasToday ? "오늘 사진 다시 찍기" : "오늘 사진 남기기"}
      </button>
      <p className="mt-2 min-h-[1.2em] text-[11px] leading-[1.5] text-charcoal/70" role="status" aria-live="polite">{status}</p>

      {thumbs.length > 0 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label="사진 목록">
          {thumbs.map(p => (
            <button key={p.date} type="button" onClick={() => setSelected(p.date === selected ? null : p.date)}
              className={`shrink-0 text-center ${p.date === selected ? "opacity-100" : "opacity-80"}`} aria-label={`${p.date.slice(5)} 사진 보기`}>
              <img src={p.url} alt="" className={`h-16 w-12 rounded-lg object-cover ${p.date === selected ? "ring-2 ring-plum" : "border border-border"}`} />
              <span className="tnum mt-1 block text-[10px] text-muted-foreground">{p.date.slice(5)}</span>
            </button>
          ))}
        </div>
      )}

      {current && (
        <div className="mt-3">
          <img src={current.url} alt={`${current.date.slice(5)}에 남긴 사진`} className="max-h-72 w-full rounded-xl object-contain" />
          <button type="button" className="mt-2 text-[12px] text-charcoal/70 underline underline-offset-2"
            onClick={async () => { await deletePhoto(current.date); setSelected(null); await reload(); }}>
            이 사진 삭제
          </button>
        </div>
      )}

      {pair && (
        <div className="mt-3" aria-label="처음과 최근 사진 비교">
          <div className="grid grid-cols-2 gap-2">
            {([["처음", pair.first], ["최근", pair.latest]] as const).map(([label, p]) => (
              <figure key={label} className="text-center">
                <img src={p.url} alt={`${label} 사진`} className="h-40 w-full rounded-xl object-cover" />
                <figcaption className="tnum mt-1 text-[11px] text-muted-foreground">{label} · {p.date.slice(5)}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      )}

      <p className="mt-3 text-[11px] leading-[1.5] text-muted-foreground">
        사진은 서버로 보내지 않고, 저장할 때 사진 속 위치 정보는 지워져요. 사진으로 여드름 유형과 단계를 보고 싶다면 첫 화면의 'AI 피부 진단'을 이용해 보세요.
      </p>
      {photos.length > 0 && (
        <button type="button" className="mt-2 text-[11px] text-charcoal/60 underline underline-offset-2"
          onClick={async () => { if (confirm("이 기기에 저장된 사진을 모두 삭제할까요?")) { await clearPhotos(); setSelected(null); await reload(); } }}>
          사진 모두 삭제
        </button>
      )}
    </div>
  );
}
