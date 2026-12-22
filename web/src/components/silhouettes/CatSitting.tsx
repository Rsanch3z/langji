import type { CSSProperties } from "react";

export default function CatSitting({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 80 100" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className} style={style}>
      {/* 左耳 */}
      <path d="M 22,26 L 13,6 C 13,6 18,14 28,21 Z" />
      {/* 右耳 */}
      <path d="M 58,26 L 67,6 C 67,6 62,14 52,21 Z" />
      {/* 頭部 — 圓而略寬的臉，下巴略方 */}
      <path d="M 18,26 C 10,33 9,46 14,55 C 18,62 28,66 40,66 C 52,66 62,62 66,55 C 71,46 70,33 62,26 C 56,19 48,15 40,15 C 32,15 24,19 18,26 Z" />
      {/* 身體 — 坐姿圓桶型 */}
      <path d="M 12,67 C 5,74 4,88 8,97 C 12,103 24,106 40,106 C 56,106 68,103 72,97 C 76,88 75,74 68,67 C 62,62 52,60 40,60 C 28,60 18,62 12,67 Z" />
      {/* 尾巴 — 沿右側往上捲 */}
      <path d="M 68,88 C 78,78 82,62 74,50 C 70,44 64,46 66,53 C 70,60 68,74 60,82 Z" />
      {/* 左前爪 */}
      <path d="M 22,101 C 18,101 15,103 15,107 C 15,110 18,112 22,112 C 26,112 29,110 29,107 C 29,103 26,101 22,101 Z" />
      {/* 右前爪 */}
      <path d="M 52,101 C 48,101 45,103 45,107 C 45,110 48,112 52,112 C 56,112 59,110 59,107 C 59,103 56,101 52,101 Z" />
    </svg>
  );
}
