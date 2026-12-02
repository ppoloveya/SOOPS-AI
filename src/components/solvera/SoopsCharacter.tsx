/**
 * SOOPS-AI 캐릭터. 찔레꽃 얼굴에 잎사귀 손으로 돋보기를 든 피부 박사.
 * mood: idle(가만히 숨쉬기·깜빡임) / think(돋보기를 흔들며 살펴보는 중) / happy(눈웃음).
 */
export type SoopsMood = "idle" | "think" | "happy";

export function SoopsCharacter({ size = 64, mood = "idle", className = "" }: { size?: number; mood?: SoopsMood; className?: string }) {
  const petals = [0, 72, 144, 216, 288];
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={`soops-bob ${className}`} role="img" aria-label="SOOPS-AI 캐릭터">
      <defs>
        <radialGradient id="soops-petal" cx="50%" cy="85%" r="80%">
          <stop offset="0%" stopColor="#FCE3EA" />
          <stop offset="60%" stopColor="#F7B3C4" />
          <stop offset="100%" stopColor="#EE8FA8" />
        </radialGradient>
        <radialGradient id="soops-face" cx="45%" cy="40%" r="65%">
          <stop offset="0%" stopColor="#FFFBF3" />
          <stop offset="100%" stopColor="#FCEBD3" />
        </radialGradient>
      </defs>

      {/* 꽃잎 */}
      <g transform="translate(60 60)">
        {petals.map(a => (
          <path key={a} transform={`rotate(${a}) translate(0 -27)`} d="M0 -24 C 18 -24, 26 -6, 16 8 C 10 16, -10 16, -16 8 C -26 -6, -18 -24, 0 -24 Z"
            fill="url(#soops-petal)" stroke="#E57C99" strokeOpacity=".35" strokeWidth="1" />
        ))}
      </g>

      {/* 수술 왕관 */}
      <g fill="#F2C14E">
        {[-14, -7, 0, 7, 14].map((x, i) => <circle key={x} cx={60 + x} cy={33 - (i === 2 ? 4 : i % 2 ? 2 : 0)} r={2.6} />)}
      </g>

      {/* 얼굴 */}
      <circle cx="60" cy="60" r="25" fill="url(#soops-face)" stroke="#E9B98F" strokeOpacity=".5" />
      <ellipse cx="47" cy="66" rx="5" ry="3" fill="#F6A4B6" opacity=".55" />
      <ellipse cx="73" cy="66" rx="5" ry="3" fill="#F6A4B6" opacity=".55" />
      {mood === "happy" ? (
        <g stroke="#3B2A4A" strokeWidth="2.6" strokeLinecap="round" fill="none">
          <path d="M47 59 q4 -5 8 0" />
          <path d="M65 59 q4 -5 8 0" />
        </g>
      ) : (
        <g className="soops-blink" fill="#3B2A4A">
          <ellipse cx="51" cy="58" rx="3" ry="3.8" />
          <ellipse cx="69" cy="58" rx="3" ry="3.8" />
          <circle cx="52.2" cy="56.6" r="1.1" fill="#fff" />
          <circle cx="70.2" cy="56.6" r="1.1" fill="#fff" />
        </g>
      )}
      <path d={mood === "think" ? "M55 70 q5 1 10 -1" : "M54 68 q6 6 12 0"} stroke="#3B2A4A" strokeWidth="2.4" strokeLinecap="round" fill="none" />

      {/* 잎사귀 손 + 돋보기 */}
      <g className={mood === "think" ? "soops-scan" : ""} style={{ transformOrigin: "84px 86px" }}>
        <path d="M80 82 C 90 74, 100 78, 98 88 C 92 92, 84 90, 80 82 Z" fill="#7DB07A" stroke="#4F8A55" strokeWidth="1" />
        <path d="M82 83 L 96 87" stroke="#4F8A55" strokeWidth="1" />
        <line x1="96" y1="88" x2="104" y2="96" stroke="#8C6A4F" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="94" cy="80" r="9" fill="#DFF5FA" fillOpacity=".75" stroke="#5B6B7A" strokeWidth="2.6" />
        <path d="M89 77 q3 -4 7 -3" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" fill="none" />
      </g>
      {/* 왼쪽 잎사귀 */}
      <path d="M36 84 C 26 78, 18 84, 22 92 C 28 94, 34 90, 36 84 Z" fill="#8FC08A" stroke="#4F8A55" strokeWidth="1" />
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
