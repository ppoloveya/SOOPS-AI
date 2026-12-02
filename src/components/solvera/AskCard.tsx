import { useRef, useState } from "react";
import { answerQuestion, SUGGESTED_QUESTIONS, type Answer } from "@/lib/solvera/ask";
import { trackEvent } from "@/lib/solvera/analytics";
import { todayISO } from "@/lib/solvera/storage";
import type { RecoverySession } from "@/lib/solvera/types";

interface Turn { question: string; answer: Answer }

const MAX_TURNS = 6;

/**
 * 물어보기. 내 기록에 대한 질문에 분석 엔진의 숫자와 근거 날짜로만 답한다(규칙 기반, 언어 모델 없음).
 * 질문과 답은 화면에만 있고 저장하거나 서버로 보내지 않는다. 앱은 "질문을 했다"는 사실만 익명으로 센다.
 */
export function AskCard({ session }: { session: RecoverySession }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const ask = (question: string) => {
    const q = question.trim();
    if (!q) return;
    trackEvent("ask_question");
    const answer = answerQuestion(q, session, todayISO());
    setTurns(prev => [...prev, { question: q, answer }].slice(-MAX_TURNS));
    setText("");
    input.current?.focus();
  };

  return (
    <div className="glass-surface mt-6 rounded-2xl p-4 text-left" aria-label="물어보기">
      <div className="text-[11px] tracking-brand text-muted-foreground uppercase">물어보기 · 내 기록으로만 답해요</div>

      <div className="mt-3 space-y-3" role="log" aria-live="polite" aria-label="대화">
        {turns.length === 0 && (
          <p className="text-[12px] leading-[1.6] text-charcoal/70">내 기록에서 궁금한 걸 물어보세요. 근거가 없으면 "아직 몰라요"라고 말해요.</p>
        )}
        {turns.map((t, i) => (
          <div key={i} className="space-y-1.5">
            <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-plum/10 px-3 py-2 text-[13px] leading-[1.5] text-plum">{t.question}</div>
            <div className={`max-w-[92%] rounded-2xl rounded-bl-sm px-3 py-2 text-[13px] leading-[1.6] ${t.answer.kind === "safety" ? "border border-destructive/40 bg-destructive/10 text-charcoal" : "bg-white/60 text-charcoal/85"}`}>
              {t.answer.text}
              {t.answer.evidence.length > 0 && t.answer.evidence.length <= 8 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {t.answer.evidence.map(d => <span key={d} className="tnum rounded-full border border-border bg-secondary/60 px-2 py-0.5 text-[10px] text-charcoal/70">{d.slice(5)}</span>)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {SUGGESTED_QUESTIONS.map(q => (
          <button key={q} type="button" onClick={() => ask(q)}
            className="rounded-full border border-white/80 bg-white/50 px-3 py-1.5 text-[11.5px] text-plum">{q}</button>
        ))}
      </div>

      <form className="mt-3 flex gap-2" onSubmit={e => { e.preventDefault(); ask(text); }}>
        <label htmlFor="ask-input" className="sr-only">질문</label>
        <input id="ask-input" ref={input} value={text} onChange={e => setText(e.target.value)} maxLength={120} autoComplete="off"
          placeholder="예: 어제 왜 올랐어?"
          className="min-w-0 flex-1 rounded-full border border-white/80 bg-white/50 px-4 py-2.5 text-[13px] text-plum placeholder:text-charcoal/40" />
        <button type="submit" disabled={!text.trim()}
          className="shrink-0 rounded-full border border-white/80 bg-white/50 px-4 py-2.5 text-[13px] font-semibold text-plum disabled:opacity-50">보내기</button>
      </form>

      <p className="mt-2 text-[11px] leading-[1.5] text-muted-foreground">
        사진으로 여드름 유형과 단계를 보고 싶다면 첫 화면의 'AI 피부 진단'을 이용해 보세요. 질문은 저장하거나 서버로 보내지 않고, 숫자는 내 기록에서만 가져와요.
      </p>
    </div>
  );
}
