"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { LockSimple } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type Collection = {
  animal_id: string;
  species: string;
  name: string | null;
  status: string;
  ear_notch: string;
  sex: string;
  coat_color: string;
  photo_url: string | null;
  unlocked_at: string;
};

const SILHOUETTES: Record<string, string[]> = {
  cat: ["/silhouettes/cat-sit2-opt.svg", "/silhouettes/cat-walk-opt.svg", "/silhouettes/cat-leap-opt.svg"],
  dog: ["/silhouettes/dog-stand2-opt.svg", "/silhouettes/dog-collar-opt.svg"],
};

function silhouette(species: string, id: string) {
  const list = SILHOUETTES[species] ?? SILHOUETTES.cat;
  return list[parseInt(id.slice(-2), 16) % list.length];
}

export default function HomePage() {
  const [cols, setCols] = useState<Collection[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/collections")
      .then(r => r.json())
      .then(d => { setCols(d.collections ?? []); setTotal(d.total ?? 0); setLoading(false); });
  }, []);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 12px", flexShrink: 0 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)", marginBottom: 4 }}>圖鑑</h1>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
          已觀察 <span style={{ color: "var(--moss)" }}>{cols.length}</span> / {total}
        </p>
      </div>

      {/* Grid */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 16px 8px" }}>
        {loading ? (
          <p style={{ textAlign: "center", padding: 40, fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</p>
        ) : cols.length === 0 ? (
          <div style={{ textAlign: "center", padding: 48 }}>
            <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7 }}>拍下你看到的浪浪<br />收藏後會出現在這裡</p>
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {cols.map((c, i) => <AnimalCard key={c.animal_id} col={c} index={i} />)}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

function AnimalCard({ col, index }: { col: Collection; index: number }) {
  const unlocked = !!col.photo_url;
  return (
    <div style={{ borderRadius: 14, border: `1px solid ${unlocked ? "var(--moss)" : "var(--line)"}`, backgroundColor: "var(--paper-raised)", overflow: "hidden", cursor: "pointer" }}>
      {/* Photo / Silhouette */}
      <div style={{ aspectRatio: "3/4", position: "relative", backgroundColor: "var(--paper)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {unlocked ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={col.photo_url!} alt={col.name ?? ""} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={silhouette(col.species, col.animal_id)} alt="" aria-hidden style={{ width: "70%", height: "70%", objectFit: "contain", opacity: 0.18 }} />
            <div style={{ position: "absolute", top: 6, right: 6 }}>
              <LockSimple size={12} color="var(--ink-soft)" />
            </div>
          </>
        )}
        {unlocked && (
          <div style={{ position: "absolute", top: 6, right: 6, width: 20, height: 20, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontSize: 9, color: "var(--paper)" }}>{col.species === "cat" ? "🐱" : "🐶"}</span>
          </div>
        )}
      </div>
      {/* Label */}
      <div style={{ padding: "6px 8px 8px" }}>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--ink-soft)", marginBottom: 2 }}>
          No.{String(index + 1).padStart(4, "0")}
        </p>
        <p style={{ fontFamily: "var(--font-heading)", fontSize: 13, color: unlocked ? "var(--ink)" : "var(--ink-soft)" }}>
          {unlocked ? (col.name ?? col.coat_color) : "???"}
        </p>
      </div>
    </div>
  );
}
