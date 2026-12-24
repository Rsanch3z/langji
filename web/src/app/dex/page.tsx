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

export default function DexPage() {
  const router = useRouter();
  const [items, setItems] = useState<DexItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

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
        setItems(d.items ?? []);
        setTotal(d.total ?? 0);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchDex();
  }, [fetchDex]);

  const collected = items.filter((i) => i.collected);
  const filtered = filter === "all" ? items : items.filter((i) => i.species === filter);

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      backgroundColor: "var(--paper)",
    }}>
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
