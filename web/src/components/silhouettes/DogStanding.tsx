import type { CSSProperties } from "react";

export default function DogStanding({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 140 90" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className} style={style}>
      {/* 左垂耳 */}
      <path d="M 12,16 C 4,22 2,38 6,50 C 8,56 16,57 20,50 C 18,40 18,24 22,16 Z" />
      {/* 右垂耳 */}
      <path d="M 48,16 C 56,22 58,38 54,50 C 52,56 44,57 40,50 C 42,40 42,24 38,16 Z" />
      {/* 頭 */}
      <path d="M 14,16 C 8,24 6,38 10,47 C 14,54 24,58 30,58 C 36,58 46,54 50,47 C 54,38 52,24 46,16 C 42,10 36,7 30,7 C 24,7 18,10 14,16 Z" />
      {/* 吻部 */}
      <path d="M 20,46 C 18,51 20,60 30,62 C 40,60 42,51 40,46 Z" />
      {/* 頸部 */}
      <path d="M 22,56 C 20,62 22,68 28,70 L 36,70 C 42,68 44,62 42,56 Z" />
      {/* 身體 — 肌肉感較強的體型 */}
      <path d="M 32,68 C 24,68 70,68 100,66 C 120,64 130,56 128,48 C 126,40 118,34 104,32 C 88,30 70,30 54,33 C 40,36 32,46 32,58 Z" />
      {/* 尾巴 — 高翹向後 */}
      <path d="M 124,56 C 132,46 136,34 128,24 C 124,18 118,20 120,28 C 122,36 120,46 112,56 Z" />
      {/* 四隻腳 */}
      <rect x="40" y="68" width="10" height="20" rx="5" />
      <rect x="56" y="68" width="10" height="20" rx="5" />
      <rect x="84" y="66" width="10" height="20" rx="5" />
      <rect x="100" y="66" width="10" height="20" rx="5" />
    </svg>
  );
}
