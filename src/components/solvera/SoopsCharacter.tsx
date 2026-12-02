import { useId } from "react";

/**
 * SOOPS-AI 캐릭터. 하얀 의사 가운에 청진기를 건 나무 박사. 뒤로는 지리산처럼 완만한 능선이 겹겹이 이어지고 운해가 깔린다.
 * 찔레꽃 머리핀으로 브랜드를 표시하고, 잎사귀 손에 돋보기를 든다.
 * mood: idle(숨쉬기·깜빡임) / think(돋보기를 흔들며 살펴보는 중) / happy(눈웃음).
 */
export type SoopsMood = "idle" | "think" | "happy";

export function SoopsCharacter({ size = 64, mood = "idle", className = "" }: { size?: number; mood?: SoopsMood; className?: string }) {
  // 한 화면에 여러 개가 있어도 그라데이션·클립 id가 겹치지 않게 한다(서버·브라우저에서 같은 값).
  const id = `soops${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={`soops-bob ${className}`} role="img" aria-label="SOOPS-AI 캐릭터">
      <defs>
        <clipPath id={`${id}-clip`}><circle cx="60" cy="60" r="58" /></clipPath>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#F1F6F2" />
          <stop offset="100%" stopColor="#DCEBE4" />
        </linearGradient>
        <radialGradient id={`${id}-leaf`} cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#8CC488" />
          <stop offset="100%" stopColor="#4C8C59" />
        </radialGradient>
      </defs>

      {/* 지리산 능선 배지 */}
      <g clipPath={`url(#${id}-clip)`}>
        <rect width="120" height="120" fill={`url(#${id}-sky)`} />
        <path d="M0 70 Q14 58 26 63 Q38 52 50 58 Q62 46 74 55 Q86 49 98 56 Q110 52 120 58 V120 H0 Z" fill="#BFD6D0" />
        <ellipse cx="60" cy="70" rx="70" ry="5" fill="#fff" opacity=".7" />
        <path d="M0 82 Q18 70 34 77 Q50 67 66 75 Q84 66 100 74 Q112 70 120 74 V120 H0 Z" fill="#94BBA9" />
        <ellipse cx="40" cy="84" rx="50" ry="4" fill="#fff" opacity=".55" />
        <path d="M0 96 Q24 86 48 93 Q72 84 96 92 Q110 88 120 91 V120 H0 Z" fill="#6E9E86" />
      </g>
      <circle cx="60" cy="60" r="58" fill="none" stroke="#9DBFB0" strokeOpacity=".6" strokeWidth="1.5" />

      {/* 가운 몸통 */}
      <path d="M38 118 L42 76 Q60 66 78 76 L82 118 Z" fill="#FFFFFF" stroke="#C6D2DA" strokeWidth="1.2" strokeLinejoin="round" />
      {/* 나무 줄기(가운 안쪽) */}
      <path d="M52 73 L60 92 L68 73 Q60 70 52 73 Z" fill="#8C6A4F" />
      {/* 옷깃 */}
      <path d="M52 73 L60 92 L50 84 Z M68 73 L60 92 L70 84 Z" fill="#F3F6F8" stroke="#C6D2DA" strokeWidth="1" strokeLinejoin="round" />
      {/* 단추·주머니·펜 */}
      <circle cx="60" cy="99" r="1.4" fill="#C6D2DA" />
      <circle cx="60" cy="107" r="1.4" fill="#C6D2DA" />
      <rect x="66" y="96" width="10" height="8" rx="1.5" fill="none" stroke="#C6D2DA" strokeWidth="1" />
      <line x1="69" y1="92" x2="69" y2="99" stroke="#5A7BB5" strokeWidth="1.8" strokeLinecap="round" />
      {/* 청진기 */}
      <path d="M51 76 Q46 92 54 98" stroke="#5C6B78" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M69 76 Q66 90 58 96" stroke="#5C6B78" strokeWidth="2" fill="none" strokeLinecap="round" />
      <circle cx="55" cy="100" r="3.4" fill="#AEB8C2" stroke="#5C6B78" strokeWidth="1.4" />

      {/* 왼쪽 소매 + 잎 손 */}
      <path d="M43 80 Q34 86 30 96 L37 99 Q40 91 45 88 Z" fill="#FFFFFF" stroke="#C6D2DA" strokeWidth="1" strokeLinejoin="round" />
      <path d="M33 97 C 24 96, 20 104, 26 109 C 32 108, 35 103, 33 97 Z" fill="#7DB07A" stroke="#4F8A55" strokeWidth="1" />

      {/* 나뭇잎 머리 */}
      <g fill={`url(#${id}-leaf)`}>
        <circle cx="44" cy="46" r="14" />
        <circle cx="76" cy="46" r="14" />
        <circle cx="51" cy="29" r="13" />
        <circle cx="69" cy="29" r="13" />
        <circle cx="60" cy="44" r="21" />
      </g>
      <path d="M42 36 q4 -3 8 -1 M66 24 q4 -2 7 1 M74 40 q4 -1 6 2" stroke="#B6DDB0" strokeWidth="1.6" strokeLinecap="round" fill="none" opacity=".8" />

      {/* 찔레꽃 머리핀 */}
      <g transform="translate(77 27)">
        {[0, 72, 144, 216, 288].map(a => (
          <ellipse key={a} transform={`rotate(${a}) translate(0 -3.4)`} rx="2.8" ry="3.4" fill="#F5A9BC" />
        ))}
        <circle r="2" fill="#F2C14E" />
      </g>

      {/* 얼굴 */}
      <ellipse cx="47" cy="53" rx="4.5" ry="2.6" fill="#F6A4B6" opacity=".7" />
      <ellipse cx="73" cy="53" rx="4.5" ry="2.6" fill="#F6A4B6" opacity=".7" />
      {mood === "happy" ? (
        <g stroke="#23331F" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M49 47 q4 -5 8 0" />
          <path d="M63 47 q4 -5 8 0" />
        </g>
      ) : (
        <g className="soops-blink" fill="#23331F">
          <ellipse cx="53" cy="46" rx="2.9" ry="3.6" />
          <ellipse cx="67" cy="46" rx="2.9" ry="3.6" />
          <circle cx="54.1" cy="44.7" r="1" fill="#fff" />
          <circle cx="68.1" cy="44.7" r="1" fill="#fff" />
        </g>
      )}
      <path d={mood === "think" ? "M56 56 q4 1 8 -1" : "M55 54 q5 5 10 0"} stroke="#23331F" strokeWidth="2.3" strokeLinecap="round" fill="none" />

      {/* 오른쪽 소매 + 잎 손 + 돋보기 */}
      <path d="M77 80 Q86 84 90 92 L84 96 Q81 90 75 88 Z" fill="#FFFFFF" stroke="#C6D2DA" strokeWidth="1" strokeLinejoin="round" />
      <g className={mood === "think" ? "soops-scan" : ""} style={{ transformOrigin: "88px 94px" }}>
        <path d="M84 92 C 90 86, 99 89, 97 97 C 92 100, 86 98, 84 92 Z" fill="#7DB07A" stroke="#4F8A55" strokeWidth="1" />
        <line x1="96" y1="86" x2="103" y2="94" stroke="#8C6A4F" strokeWidth="3" strokeLinecap="round" />
        <circle cx="93" cy="81" r="7.5" fill="#E6F6FA" fillOpacity=".85" stroke="#5B6B7A" strokeWidth="2.3" />
        <path d="M89 79 q2 -3 6 -3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" fill="none" />
      </g>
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
