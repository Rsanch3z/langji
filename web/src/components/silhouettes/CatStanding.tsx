import type { CSSProperties } from "react";

export default function CatStanding({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 120 90" fill="currentColor" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className={className} style={style}>
      {/* 左耳 */}
      <path d="M 18,22 L 10,5 C 10,5 15,12 24,18 Z" />
      {/* 右耳 */}
      <path d="M 42,22 L 50,5 C 50,5 45,12 36,18 Z" />
      {/* 頭 */}
      <path d="M 14,22 C 8,29 7,40 12,47 C 16,53 24,57 30,57 C 36,57 44,53 48,47 C 53,40 52,29 46,22 C 42,16 36,13 30,13 C 24,13 18,16 14,22 Z" />
      {/* 頸部 */}
      <path d="M 22,56 C 20,60 20,66 24,68 L 36,68 C 40,66 40,60 38,56 Z" />
      {/* 身體 */}
      <path d="M 28,66 C 20,66 60,66 90,64 C 108,62 112,56 112,50 C 112,44 108,38 96,36 C 84,34 68,34 56,36 C 44,38 32,44 28,52 Z" />
      {/* 尾巴 — 高翹向右上方 */}
      <path d="M 108,56 C 116,44 118,32 112,24 C 108,18 102,20 104,28 C 106,36 104,48 96,56 Z" />
      {/* 四隻腳 */}
      <rect x="38" y="66" width="8" height="22" rx="4" />
      <rect x="52" y="66" width="8" height="22" rx="4" />
      <rect x="74" y="64" width="8" height="22" rx="4" />
      <rect x="88" y="64" width="8" height="22" rx="4" />
    </svg>
  );
}
