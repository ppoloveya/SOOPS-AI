/**
 * SOOPS-AI 캐릭터. 숲(SOOP) 사이의 둥근 산. 꼭대기엔 안개 모자와 찔레꽃 머리핀, 잎사귀 손엔 돋보기.
 * mood: idle(가만히 숨쉬기·깜빡임) / think(돋보기를 흔들며 살펴보는 중) / happy(눈웃음).
 */
export type SoopsMood = "idle" | "think" | "happy";

export function SoopsCharacter({ size = 64, mood = "idle", className = "" }: { size?: number; mood?: SoopsMood; className?: string }) {
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={`soops-bob ${className}`} role="img" aria-label="SOOPS-AI 캐릭터">
      <defs>
        <linearGradient id="soops-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A9D49A" />
          <stop offset="100%" stopColor="#5E9E6B" />
        </linearGradient>
        <linearGradient id="soops-mtn-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#CFE8C4" />
          <stop offset="100%" stopColor="#9CC99A" />
        </linearGradient>
      </defs>

      {/* 뒤에 있는 작은 산 */}
      <path d="M2 106 L28 62 Q32 55 36 62 L56 106 Z" fill="url(#soops-mtn-back)" />

      {/* 몸: 둥근 산 */}
      <path d="M16 100 Q13 106 21 106 L99 106 Q107 106 104 100 L68 28 Q60 13 52 28 Z"
        fill="url(#soops-mtn)" stroke="#4F8A55" strokeOpacity=".35" strokeWidth="1.2" strokeLinejoin="round" />

      {/* 안개 모자 */}
      <path d="M52 28 Q60 13 68 28 L76 43 Q71 47 66 42 Q60 48 54 42 Q49 47 44 43 Z" fill="#F7F4EA" />

      {/* 찔레꽃 머리핀 */}
      <g transform="translate(70 25)">
        {[0, 72, 144, 216, 288].map(a => (
          <ellipse key={a} transform={`rotate(${a}) translate(0 -3.6)`} rx="3" ry="3.6" fill="#F5A9BC" />
        ))}
        <circle r="2.2" fill="#F2C14E" />
      </g>

      {/* 얼굴 */}
      <ellipse cx="45" cy="79" rx="5" ry="3" fill="#F6A4B6" opacity=".6" />
      <ellipse cx="75" cy="79" rx="5" ry="3" fill="#F6A4B6" opacity=".6" />
      {mood === "happy" ? (
        <g stroke="#2F3B2C" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M47 71 q4 -5 8 0" />
          <path d="M65 71 q4 -5 8 0" />
        </g>
      ) : (
        <g className="soops-blink" fill="#2F3B2C">
          <ellipse cx="51" cy="70" rx="3" ry="3.8" />
          <ellipse cx="69" cy="70" rx="3" ry="3.8" />
          <circle cx="52.2" cy="68.6" r="1.1" fill="#fff" />
          <circle cx="70.2" cy="68.6" r="1.1" fill="#fff" />
        </g>
      )}
      <path d={mood === "think" ? "M55 82 q5 1 10 -1" : "M54 80 q6 6 12 0"} stroke="#2F3B2C" strokeWidth="2.4" strokeLinecap="round" fill="none" />

      {/* 잎사귀 손 + 돋보기 */}
      <g className={mood === "think" ? "soops-scan" : ""} style={{ transformOrigin: "96px 90px" }}>
        <path d="M92 88 C 100 80, 110 84, 108 94 C 102 98, 94 96, 92 88 Z" fill="#7DB07A" stroke="#4F8A55" strokeWidth="1" />
        <path d="M94 89 L 106 93" stroke="#4F8A55" strokeWidth="1" />
        <line x1="104" y1="82" x2="112" y2="90" stroke="#8C6A4F" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="100" cy="76" r="9" fill="#DFF5FA" fillOpacity=".8" stroke="#5B6B7A" strokeWidth="2.6" />
        <path d="M95 73 q3 -4 7 -3" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </g>
      {/* 왼쪽 잎사귀 손 */}
      <path d="M22 90 C 12 84, 4 90, 8 98 C 14 100, 20 96, 22 90 Z" fill="#8FC08A" stroke="#4F8A55" strokeWidth="1" />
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
