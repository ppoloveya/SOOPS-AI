import { useId } from "react";

/**
 * SOOPS-AI 캐릭터(미니멀). 매끈한 나무 머리에 점 눈과 미소, 깔끔한 흰 가운과 청진기, 주머니에 작은 잎.
 * 뒤로 지리산처럼 완만한 능선 하나가 깔린 원형 배지.
 * mood: idle(깜빡임) / think(눈을 옆으로 굴리며 점 세 개가 깜빡임) / happy(눈웃음).
 */
export type SoopsMood = "idle" | "think" | "happy";

export function SoopsCharacter({ size = 64, mood = "idle", className = "" }: { size?: number; mood?: SoopsMood; className?: string }) {
  // 한 화면에 여러 개가 있어도 클립 id가 겹치지 않게 한다(서버·브라우저에서 같은 값).
  const id = `soops${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const ink = "#1F2B22";
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={`soops-bob ${className}`} role="img" aria-label="SOOPS-AI 캐릭터">
      <defs>
        <clipPath id={`${id}-clip`}><circle cx="60" cy="60" r="58" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="120" height="120" fill="#EEF5F0" />
        <path d="M0 96 Q28 84 52 91 Q78 80 120 94 V120 H0 Z" fill="#D7E8DD" />

        {/* 가운 */}
        <path d="M36 122 L40 82 Q60 72 80 82 L84 122 Z" fill="#FFFFFF" stroke="#CBD5DC" strokeWidth="1.2" strokeLinejoin="round" />
        <path d="M53 77 L60 94 L67 77 Q60 74 53 77 Z" fill="#8A6A50" />
        <path d="M53 77 L60 94 L51 88 Z M67 77 L60 94 L69 88 Z" fill="#F4F7F9" stroke="#CBD5DC" strokeWidth="1" strokeLinejoin="round" />
        {/* 청진기 */}
        <path d="M52 80 Q47 96 56 102" stroke="#4A5866" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <circle cx="57" cy="104" r="3.4" fill="#A9B4BF" stroke="#4A5866" strokeWidth="1.4" />
        {/* 주머니 + 잎 */}
        <rect x="67" y="98" width="10" height="8" rx="1.5" fill="none" stroke="#CBD5DC" strokeWidth="1.2" />
        <path d="M70 102 q2.5 -3.5 5 0 q-2.5 3.5 -5 0" fill="#6FAE7A" />

        {/* 나무 머리 */}
        <circle cx="60" cy="44" r="25" fill="#6FAE7A" />
        <path d="M45 34 Q52 26 62 25" stroke="#9FD0A2" strokeWidth="2.6" strokeLinecap="round" fill="none" />

        {/* 얼굴 */}
        {mood === "happy" ? (
          <g stroke={ink} strokeWidth="2.6" strokeLinecap="round" fill="none">
            <path d="M50 47 q3 -4 6 0" />
            <path d="M64 47 q3 -4 6 0" />
          </g>
        ) : mood === "think" ? (
          <g fill={ink}>
            <circle cx="55" cy="45" r="3" />
            <circle cx="69" cy="45" r="3" />
          </g>
        ) : (
          <g className="soops-blink" fill={ink}>
            <circle cx="53" cy="46" r="3" />
            <circle cx="67" cy="46" r="3" />
          </g>
        )}
        <path d={mood === "think" ? "M57 55 h7" : "M55 54 Q60 58.5 65 54"} stroke={ink} strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </g>
      {mood === "think" && (
        <g fill="#6FAE7A">
          <circle className="soops-dot" cx="92" cy="22" r="3.2" />
          <circle className="soops-dot" cx="101" cy="16" r="3.2" style={{ animationDelay: ".2s" }} />
          <circle className="soops-dot" cx="110" cy="10" r="3.2" style={{ animationDelay: ".4s" }} />
        </g>
      )}
    </svg>
  );
}

/** 캐릭터 + 말풍선. 챗봇처럼 한 줄씩 말한다. */
export function SoopsSays({ children, mood = "idle", size = 56, className = "" }: { children: React.ReactNode; mood?: SoopsMood; size?: number; className?: string }) {
  return (
    <div className={`flex items-end gap-2 text-left ${className}`}>
      <SoopsCharacter size={size} mood={mood} className="shrink-0" />
      <div className="soops-bubble relative mb-2 rounded-2xl rounded-bl-sm bg-white/75 px-3.5 py-2.5 text-[13px] leading-[1.55] text-ink shadow-[0_10px_30px_-18px_rgba(44,26,83,0.5)]">
        <div className="mb-0.5 text-[10px] font-bold tracking-[0.1em] text-plum">SOOPS-AI</div>
        {children}
      </div>
    </div>
  );
}
