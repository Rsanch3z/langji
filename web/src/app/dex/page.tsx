"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  LockSimple,
  Cat,
  Dog,
  PawPrint,
  WarningCircle,
} from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";
import { cachedFetch } from "@/lib/page-cache";

type DexItem = {
  animal_id: string;
  species: "cat" | "dog";
  collected: boolean;
  name?: string | null;
  coat_color?: string;
  photo_url?: string | null;
  ear_notch?: string;
  sex?: string;
  unlocked_at?: string;
};

type Filter = "all" | "cat" | "dog";

const SILHOUETTES: Record<string, string[]> = {
  cat: ["/silhouettes/cat-sit2-opt.svg", "/silhouettes/cat-walk-opt.svg", "/silhouettes/cat-leap-opt.svg"],
  dog: ["/silhouettes/dog-stand2-opt.svg", "/silhouettes/dog-collar-opt.svg"],
};

function silhouette(species: string, id: string) {
  const list = SILHOUETTES[species] ?? SILHOUETTES.cat;
  return list[parseInt(id.slice(-2), 16) % list.length];
}

// 骨架卡片
function SkeletonCard() {
  return (
    <div style={{
      borderRadius: 14,
      border: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      overflow: "hidden",
      boxShadow: "var(--shadow-sm)",
    }}>
      <div style={{
        aspectRatio: "3/4",
        backgroundColor: "var(--line)",
        opacity: 0.5,
      }} />
      <div style={{ padding: "6px 8px 8px", display: "flex", flexDirection: "column", gap: 4 }}>
        <div style={{ height: 10, width: "50%", backgroundColor: "var(--line)", borderRadius: 4, opacity: 0.5 }} />
        <div style={{ height: 13, width: "80%", backgroundColor: "var(--line)", borderRadius: 4, opacity: 0.5 }} />
      </div>
    </div>
  );
}

// 觀察卡
function AnimalCard({ item, index, onClick }: { item: DexItem; index: number; onClick: () => void }) {
  const { collected, species, photo_url, name } = item;

  return (
    <div
      onClick={collected ? onClick : undefined}
      style={{
        borderRadius: 14,
        border: `1px solid ${collected ? "var(--moss)" : "var(--line)"}`,
        backgroundColor: "var(--paper-raised)",
        overflow: "hidden",
        cursor: collected ? "pointer" : "default",
        boxShadow: collected ? "var(--shadow-card)" : "var(--shadow-sm)",
        transition: `box-shadow var(--duration-fast) var(--ease-out)`,
      }}
    >
      {/* Photo / Silhouette */}
      <div style={{
        aspectRatio: "3/4",
        position: "relative",
        backgroundColor: "var(--paper)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}>
        {collected && photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo_url}
            alt={name ?? ""}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={silhouette(species, item.animal_id)}
              alt=""
              aria-hidden
              style={{
                width: "70%",
                height: "70%",
                objectFit: "contain",
                opacity: 0.18,
                filter: "url(#silhouette-filter)",
              }}
            />
            {!collected && (
              <div style={{ position: "absolute", top: 6, right: 6 }}>
                <LockSimple size={12} color="var(--ink-soft)" />
              </div>
            )}
          </>
        )}
        {/* 已收藏的物種印章 */}
        {collected && (
          <div style={{
            position: "absolute",
            top: 6,
            right: 6,
            width: 20,
            height: 20,
            borderRadius: 999,
            backgroundColor: "var(--moss)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
            {species === "cat"
              ? <Cat size={12} color="var(--paper)" weight="fill" />
              : <Dog size={12} color="var(--paper)" weight="fill" />
            }
          </div>
        )}
      </div>
      {/* Label */}
      <div style={{ padding: "6px 8px 8px" }}>
        <p style={{
          fontFamily: "var(--font-mono)",
          fontSize: 9,
          color: "var(--ink-soft)",
          marginBottom: 2,
        }}>
          No.{String(index + 1).padStart(4, "0")}
        </p>
        <p style={{
          fontFamily: "var(--font-heading)",
          fontSize: 13,
          color: collected ? "var(--ink)" : "var(--ink-soft)",
        }}>
          {collected ? (name ?? item.coat_color ?? "???") : "？？？"}
        </p>
      </div>
    </div>
  );
}

// ── CardReveal 解鎖動畫（SPEC §16.7）────────────────────────────────────────
// 全像光影 CSS 提取自 simeydotme/pokemon-cards-css（GPL-3.0）
// 動畫序列：剪影 300ms → 照片展開 400ms → 印章落下 250ms，總長 ≤ 1.2s

const REVEAL_CSS = `
/* Phase 1: 卡片從小出現 */
@keyframes card-appear {
  from { transform: scale(0.8); opacity: 0; }
  to   { transform: scale(1);   opacity: 1; }
}
/* Phase 1→2: 剪影淡出 (delay 300ms, duration 200ms) */
@keyframes sil-fadeout {
  0%   { opacity: 1; }
  100% { opacity: 0; }
}
/* Phase 2: 照片從中心展開 (delay 300ms, duration 400ms) */
@keyframes photo-expand {
  0%   { transform: scale(0.55); opacity: 0; }
  60%  { transform: scale(1.04); opacity: 1; }
  100% { transform: scale(1);    opacity: 1; }
}
/* Phase 2 後: 全像光影掃過 (delay 420ms, pokemon-cards-css rare holo) */
@keyframes shimmer-sweep {
  0%   { background-position: 220% 50%; opacity: 0; }
  10%  { opacity: 1; }
  90%  { opacity: 1; }
  100% { background-position: -60% 50%; opacity: 0; }
}
@keyframes glare-pulse {
  0%,10% { opacity: 0; }
  45%    { opacity: 0.5; }
  100%   { opacity: 0; }
}
/* Phase 3: 印章從上方落下（SPEC §16.7：從上方落下帶回彈） */
@keyframes stamp-drop {
  0%   { transform: translateY(-28px) scale(0.75); opacity: 0; }
  55%  { transform: translateY(5px)  scale(1.12); opacity: 1; }
  78%  { transform: translateY(-3px) scale(0.96); }
  100% { transform: translateY(0)    scale(1);    opacity: 1; }
}
/* 資訊文字淡入 */
@keyframes info-in {
  from { transform: translateY(6px); opacity: 0; }
  to   { transform: translateY(0);   opacity: 1; }
}
/* 略過提示 */
@keyframes hint-in {
  0%, 75% { opacity: 0; }
  100%    { opacity: 1; }
}
/* prefers-reduced-motion: 跳過所有動畫 */
@media (prefers-reduced-motion: reduce) {
  .reveal-card, .reveal-sil, .reveal-photo,
  .reveal-shimmer, .reveal-glare, .reveal-stamp,
  .reveal-info, .reveal-hint {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
  }
}
`;

function CardReveal({ item, onDismiss }: { item: DexItem; onDismiss: () => void }) {
  const photoUrl = item.photo_url;
  const species = item.species;
  const name = item.name ?? item.coat_color ?? (species === "cat" ? "貓" : "狗");
  const dateStr = item.unlocked_at
    ? new Date(item.unlocked_at).toLocaleDateString("zh-TW", { year: "numeric", month: "2-digit", day: "2-digit" })
    : null;
  const silSrc = species === "cat" ? "/silhouettes/cat-sit2-opt.svg" : "/silhouettes/dog-stand2-opt.svg";

  useEffect(() => {
    // Haptic: 輕震動（SPEC §16.7）— delayed to match stamp drop at 950ms
    const hap = setTimeout(() => {
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate([12, 40, 20]);
      }
    }, 950);
    // 2.8s 後自動消失（動畫結束後留 1.6s 供閱讀資訊）
    const t = setTimeout(onDismiss, 2800);
    return () => { clearTimeout(hap); clearTimeout(t); };
  }, [onDismiss]);

  return (
    <>
      <style>{REVEAL_CSS}</style>
      <div
        onClick={onDismiss}
        role="dialog"
        aria-label="解鎖動畫"
        style={{
          position: "fixed", inset: 0, zIndex: 200,
          backgroundColor: "rgba(14,20,16,0.9)",
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
          gap: 20,
        }}
      >
        {/* Card wrapper */}
        <div
          className="reveal-card"
          style={{
            position: "relative",
            width: 200, height: 272,
            borderRadius: 14,
            overflow: "hidden",
            boxShadow: `0 0 0 1.5px var(--moss), 0 0 28px color-mix(in srgb, var(--moss) 60%, transparent), 0 20px 48px rgba(0,0,0,0.6)`,
            animation: "card-appear 0.28s cubic-bezier(.22,1,.36,1) forwards",
          }}
        >
          {/* Phase 1: 剪影（300ms 後淡出）*/}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={silSrc}
            alt=""
            aria-hidden
            className="reveal-sil"
            style={{
              position: "absolute", inset: 0,
              width: "100%", height: "100%", objectFit: "contain",
              padding: 24,
              backgroundColor: "var(--paper-raised)",
              filter: "url(#silhouette-filter)",
              opacity: 0.3,
              animation: "sil-fadeout 0.2s ease-in 0.3s both",
              zIndex: 1,
            }}
          />

          {/* Phase 2: 照片從中央展開（delay 300ms，400ms 展開）*/}
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl}
              alt={name}
              className="reveal-photo"
              style={{
                position: "absolute", inset: 0,
                width: "100%", height: "100%", objectFit: "cover",
                animation: "photo-expand 0.4s cubic-bezier(.22,1,.36,1) 0.3s both",
              }}
            />
          ) : (
            <div
              className="reveal-photo"
              style={{
                position: "absolute", inset: 0,
                backgroundColor: "var(--paper-raised)",
                display: "flex", alignItems: "center", justifyContent: "center",
                animation: "photo-expand 0.4s cubic-bezier(.22,1,.36,1) 0.3s both",
              }}
            >
              {species === "cat"
                ? <Cat size={80} color="var(--moss)" weight="duotone" />
                : <Dog size={80} color="var(--moss)" weight="duotone" />}
            </div>
          )}

          {/* 全像光影（pokemon-cards-css rare holo，delay 420ms）*/}
          <div
            className="reveal-shimmer"
            style={{
              position: "absolute", inset: 0,
              backgroundImage:
                "repeating-linear-gradient(110deg," +
                "hsl(2,100%,73%),hsl(53,100%,69%),hsl(93,100%,69%)," +
                "hsl(176,100%,76%),hsl(228,100%,74%),hsl(283,100%,73%)," +
                "hsl(2,100%,73%),hsl(53,100%,69%),hsl(93,100%,69%))",
              backgroundSize: "400% 100%",
              mixBlendMode: "color-dodge",
              filter: "brightness(1.1) contrast(1.1) saturate(1.2)",
              animation: "shimmer-sweep 0.46s ease-in-out 0.42s both",
              pointerEvents: "none",
              zIndex: 2,
            }}
          />
          <div
            className="reveal-glare"
            style={{
              position: "absolute", inset: 0,
              background: "radial-gradient(ellipse at 28% 22%, rgba(255,255,255,0.65) 0%, rgba(255,255,255,0) 60%)",
              mixBlendMode: "overlay",
              animation: "glare-pulse 0.46s ease-out 0.42s both",
              pointerEvents: "none",
              zIndex: 2,
            }}
          />

          {/* Phase 3: 印章從上方落下（delay 700ms，250ms）*/}
          <div
            className="reveal-stamp"
            style={{
              position: "absolute", top: 10, right: 10,
              width: 36, height: 36, borderRadius: 999,
              backgroundColor: "var(--moss)",
              display: "flex", alignItems: "center", justifyContent: "center",
              boxShadow: "0 2px 10px rgba(0,0,0,0.5)",
              animation: "stamp-drop 0.25s cubic-bezier(.22,1,.36,1) 0.7s both",
              zIndex: 3,
            }}
          >
            {species === "cat"
              ? <Cat size={20} color="var(--paper)" weight="fill" />
              : <Dog size={20} color="var(--paper)" weight="fill" />}
          </div>
        </div>

        {/* 名字 + 日期 */}
        <div
          className="reveal-info"
          style={{
            textAlign: "center",
            animation: "info-in 0.3s ease-out 1.0s both",
          }}
        >
          <p style={{
            fontFamily: "var(--font-heading)", fontSize: 20,
            color: "var(--paper)",
          }}>{name}</p>
          {dateStr && (
            <p style={{
              fontFamily: "var(--font-mono)", fontSize: 11,
              color: "rgba(255,255,255,0.5)", marginTop: 4,
            }}>加入圖鑑 {dateStr}</p>
          )}
        </div>

        {/* 略過提示 */}
        <p
          className="reveal-hint"
          style={{
            fontFamily: "var(--font-mono)", fontSize: 11,
            color: "rgba(255,255,255,0.35)",
            animation: "hint-in 2s ease-out forwards",
          }}
        >輕觸略過</p>
      </div>
    </>
  );
}

export default function DexPage() {
  const router = useRouter();
  const [items, setItems] = useState<DexItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [revealItem, setRevealItem] = useState<DexItem | null>(null);
  // 讀取 ?reveal=1（client only，lazy initializer 避免 SSR 存取 window）
  const [shouldReveal] = useState(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("reveal") === "1"
  );

  const fetchDex = useCallback(() => {
    // Read last known location from localStorage to filter nearby animals
    let url = "/api/dex";
    try {
      const stored = localStorage.getItem("langji_last_lnglat");
      if (stored) {
        const [lng, lat] = JSON.parse(stored);
        if (typeof lat === "number" && typeof lng === "number") {
          url = `/api/dex?lat=${lat}&lng=${lng}`;
        }
      }
    } catch {}
    cachedFetch<{ items: DexItem[]; total: number }>(url)
      .then((d) => {
        const loaded = d.items ?? [];
        setItems(loaded);
        setTotal(d.total ?? 0);
        setLoading(false);

        // Trigger reveal animation: ?reveal=1 (from new-animal creation)
        // OR any item unlocked within the last 2 minutes that hasn't been shown yet
        const collected = loaded.filter(i => i.collected);
        if (collected.length === 0) return;
        const newest = collected[0]; // already sorted by unlocked_at desc
        const revealKey = `langji_revealed_${newest.animal_id}`;
        const twoMinAgo = Date.now() - 2 * 60 * 1000;
        const isRecent = newest.unlocked_at
          ? new Date(newest.unlocked_at).getTime() > twoMinAgo
          : false;
        const alreadyShown = typeof localStorage !== "undefined" && localStorage.getItem(revealKey) === "1";

        if ((shouldReveal || isRecent) && !alreadyShown) {
          setRevealItem(newest);
        }
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [shouldReveal]);

  useEffect(() => {
    fetchDex();
  }, [fetchDex]);

  const collected = items.filter((i) => i.collected);
  const filtered = filter === "all" ? items : items.filter((i) => i.species === filter);

  function handleRevealDismiss() {
    if (revealItem) {
      try { localStorage.setItem(`langji_revealed_${revealItem.animal_id}`, "1"); } catch {}
    }
    setRevealItem(null);
  }

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      backgroundColor: "var(--paper)",
    }}>
      {revealItem && <CardReveal item={revealItem} onDismiss={handleRevealDismiss} />}
      {/* SVG filter for silhouettes — desaturates to grey */}
      <svg style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} aria-hidden>
        <defs>
          <filter id="silhouette-filter">
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
      </svg>
      {/* Header */}
      <div style={{ padding: "20px 16px 12px", flexShrink: 0 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)", marginBottom: 4 }}>
          圖鑑
        </h1>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
          已觀察 <span style={{ color: "var(--moss)" }}>{loading ? "—" : collected.length}</span> / {loading ? "—" : total}
        </p>
      </div>

      {/* 篩選列 */}
      <div style={{
        display: "flex",
        gap: 8,
        padding: "0 16px 12px",
        flexShrink: 0,
      }}>
        {(["all", "cat", "dog"] as Filter[]).map((f) => {
          const labels: Record<Filter, string> = { all: "全部", cat: "貓", dog: "狗" };
          const active = filter === f;
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              style={{
                padding: "6px 16px",
                borderRadius: 10,
                border: `1px solid ${active ? "var(--moss)" : "var(--line)"}`,
                backgroundColor: active ? "var(--moss)" : "transparent",
                color: active ? "var(--paper)" : "var(--ink-soft)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              {labels[f]}
            </button>
          );
        })}
      </div>

      {/* Grid */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 16px 24px" }}>
        {loading ? (
          // 骨架畫面：9 個同形狀淡色卡片
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {Array.from({ length: 9 }).map((_, i) => <SkeletonCard key={i} />)}
          </div>
        ) : error ? (
          // 錯誤狀態
          <div style={{ textAlign: "center", padding: 48, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
            <button
              onClick={fetchDex}
              style={{
                padding: "8px 20px",
                borderRadius: 10,
                border: "1px solid var(--persimmon)",
                backgroundColor: "transparent",
                color: "var(--persimmon)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              再試一次
            </button>
          </div>
        ) : filtered.length === 0 ? (
          // 空白狀態
          <div style={{ textAlign: "center", padding: 48, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <PawPrint size={40} color="var(--ink-soft)" weight="duotone" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7, fontFamily: "var(--font-body)" }}>
              還沒有觀察紀錄，出門拍第一隻吧
            </p>
            <button
              onClick={() => router.push("/capture")}
              style={{
                padding: "8px 20px",
                borderRadius: 10,
                border: "none",
                backgroundColor: "var(--persimmon)",
                color: "var(--paper)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              拍照
            </button>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {filtered.map((item, i) => (
              <AnimalCard
                key={item.animal_id}
                item={item}
                index={i}
                onClick={() => router.push(`/animals/${item.animal_id}`)}
              />
            ))}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
