"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import {
  LockSimple, LockSimpleOpen, SealCheck, Scissors,
  ThumbsUp, MapPin, CaretLeft, Cat, Dog, BookOpenText,
} from "@phosphor-icons/react";
import CatSitting from "@/components/silhouettes/CatSitting";
import CatStanding from "@/components/silhouettes/CatStanding";
import DogSitting from "@/components/silhouettes/DogSitting";
import DogStanding from "@/components/silhouettes/DogStanding";

type Species = "cat" | "dog";
interface Animal { id: string; species: Species; name?: string; neutered?: boolean; earClip?: "left" | "right" }

const ANIMALS: Animal[] = [
  { id: "0038", species: "dog" },
  { id: "0039", species: "cat" },
  { id: "0040", species: "cat", name: "橘柚", neutered: true, earClip: "right" },
  { id: "0041", species: "dog" },
  { id: "0042", species: "cat", name: "小花", earClip: "left" },
  { id: "0043", species: "dog", name: "阿黑" },
  { id: "0044", species: "cat" },
  { id: "0045", species: "dog" },
  { id: "0046", species: "cat" },
];

const LEADERS = [
  { rank: 1, name: "阿明", neutered: 12, found: 48 },
  { rank: 2, name: "小玲", neutered: 10, found: 35 },
  { rank: 3, name: "志偉", neutered: 7, found: 28 },
  { rank: 4, name: "美麗", neutered: 5, found: 22 },
  { rank: 5, name: "國豪", neutered: 3, found: 18 },
];

function Silhouette({ species, id, className, style }: { species: Species; id: string; className?: string; style?: CSSProperties }) {
  const v = parseInt(id.slice(-1)) % 2;
  if (species === "cat") return v === 0 ? <CatSitting className={className} style={style} /> : <CatStanding className={className} style={style} />;
  return v === 0 ? <DogSitting className={className} style={style} /> : <DogStanding className={className} style={style} />;
}

function Divider({ label }: { label: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "32px 0 20px" }}>
      <div style={{ flex: 1, height: 1, backgroundColor: "var(--line)" }} />
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", letterSpacing: "0.1em", textTransform: "uppercase" as const }}>{label}</span>
      <div style={{ flex: 1, height: 1, backgroundColor: "var(--line)" }} />
    </div>
  );
}

function SimilarityBars({ bars }: { bars: 1 | 2 | 3 }) {
  const color = bars === 3 ? "var(--moss)" : bars === 2 ? "var(--ochre)" : "var(--ink-soft)";
  return (
    <div style={{ display: "flex", gap: 3, alignItems: "flex-end" }}>
      {([1, 2, 3] as const).map(i => (
        <div key={i} style={{ width: 5, borderRadius: 2, height: 8 + i * 4, backgroundColor: i <= bars ? color : "var(--line)" }} />
      ))}
    </div>
  );
}

export default function DesignA() {
  const [tab, setTab] = useState<"neutered" | "found">("neutered");

  return (
    <div style={{ backgroundColor: "var(--paper)", minHeight: "100vh" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>

        {/* Direction header */}
        <div style={{ paddingTop: 24, paddingBottom: 8 }}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--persimmon)", letterSpacing: "0.12em" }}>DIRECTION A</p>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 28, color: "var(--ink)", lineHeight: 1.2, margin: "4px 0" }}>極簡野地</h1>
          <p style={{ fontSize: 12, color: "var(--ink-soft)" }}>白底紙感 · 等寬數字優先 · 低彩度</p>
        </div>

        {/* 1. 圖鑑 */}
        <section>
          <Divider label="圖鑑" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {ANIMALS.map(a => (
              <button
                key={a.id}
                style={{ borderRadius: 14, border: `1px solid var(--line)`, backgroundColor: "var(--paper)", textAlign: "left", cursor: "pointer" }}
                aria-label={`No.${a.id}${a.name ? ` ${a.name}` : " 未解鎖"}`}
              >
                <div style={{ aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", padding: 8 }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 9, color: "var(--ink-soft)", position: "absolute", top: 5, left: 6 }}>{a.id}</span>
                  <Silhouette species={a.species} id={a.id} className="w-9 h-9" style={{ color: a.name ? "var(--moss)" : "var(--silhouette)" }} />
                  {!a.name && <LockSimple size={10} style={{ position: "absolute", bottom: 4, right: 4, color: "var(--ink-soft)" }} />}
                  {a.name && a.neutered && <SealCheck size={10} weight="fill" style={{ position: "absolute", bottom: 4, right: 4, color: "var(--moss)" }} />}
                </div>
                <div style={{ padding: "0 8px 8px" }}>
                  <p style={{ fontSize: 12, color: a.name ? "var(--ink)" : "var(--ink-soft)", fontFamily: a.name ? "var(--font-body)" : "var(--font-mono)" }}>{a.name ?? "???"}</p>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* 2. 解鎖前後 */}
        <section>
          <Divider label="解鎖前後" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
            {/* Locked */}
            <div style={{ borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper)" }}>
              <div style={{ aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", padding: 8 }}>
                <CatSitting className="w-9 h-9" style={{ color: "var(--silhouette)" }} />
                <LockSimple size={10} style={{ position: "absolute", bottom: 4, right: 4, color: "var(--ink-soft)" }} />
              </div>
              <div style={{ padding: "0 8px 8px" }}>
                <p style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>0040</p>
                <p style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>???</p>
              </div>
            </div>
            {/* Just unlocked */}
            <div style={{ borderRadius: 14, border: "2px solid var(--moss)", backgroundColor: "var(--paper)" }}>
              <div style={{ aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", padding: 8 }}>
                <CatSitting className="w-9 h-9" style={{ color: "var(--moss)" }} />
                <LockSimpleOpen size={10} style={{ position: "absolute", bottom: 4, right: 4, color: "var(--moss)" }} />
              </div>
              <div style={{ padding: "0 8px 8px" }}>
                <p style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>0040</p>
                <p style={{ fontSize: 12, fontFamily: "var(--font-body)", color: "var(--moss)" }}>剛解鎖！</p>
              </div>
            </div>
            {/* Fully unlocked */}
            <div style={{ borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper)" }}>
              <div style={{ aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", padding: 8 }}>
                <CatSitting className="w-9 h-9" style={{ color: "var(--moss)" }} />
                <SealCheck size={10} weight="fill" style={{ position: "absolute", bottom: 4, right: 4, color: "var(--moss)" }} />
              </div>
              <div style={{ padding: "0 8px 8px" }}>
                <p style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>0040</p>
                <p style={{ fontSize: 12, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>橘柚</p>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
            {["未收藏", "剛解鎖", "已收藏"].map(l => (
              <p key={l} style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", flex: 1, textAlign: "center" }}>{l}</p>
            ))}
          </div>
        </section>

        {/* 3. 比對頁 */}
        <section>
          <Divider label="比對頁" />
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 12 }}>
            <button style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }} aria-label="返回">
              <CaretLeft size={18} style={{ color: "var(--ink)" }} />
            </button>
            <span style={{ fontSize: 14, color: "var(--ink)" }}>選擇最像的個體</span>
          </div>
          <div style={{ borderRadius: 14, border: "1px solid var(--line)", height: 72, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--paper-raised)", marginBottom: 12 }}>
            <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>你提交的照片</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {[
              { id: "0040", name: "橘柚", species: "cat" as Species, bars: 3 as const },
              { id: "0044", name: null, species: "cat" as Species, bars: 2 as const },
              { id: "0051", name: null, species: "cat" as Species, bars: 1 as const },
            ].map(c => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
                <Silhouette species={c.species} id={c.id} className="w-8 h-8 shrink-0" style={{ color: "var(--silhouette)" }} />
                <div style={{ flex: 1 }}>
                  <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.{c.id}</p>
                  <p style={{ fontSize: 13, color: c.name ? "var(--ink)" : "var(--ink-soft)", fontFamily: c.name ? "var(--font-heading)" : "var(--font-mono)" }}>{c.name ?? "???"}</p>
                </div>
                <SimilarityBars bars={c.bars} />
                <button style={{ minWidth: 44, minHeight: 44, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--moss)", color: "var(--paper)", border: "none", cursor: "pointer" }} aria-label={`選擇 No.${c.id}`}>
                  <ThumbsUp size={16} />
                </button>
              </div>
            ))}
          </div>
          <button style={{ width: "100%", marginTop: 10, padding: "12px 0", borderRadius: 10, border: "1px solid var(--ink-soft)", color: "var(--ink-soft)", backgroundColor: "transparent", fontSize: 14, cursor: "pointer" }}>
            都不是，這是新的
          </button>
        </section>

        {/* 4. 個體頁 */}
        <section>
          <Divider label="個體頁" />
          <div style={{ borderRadius: 14, border: "1px solid var(--line)", padding: 16, backgroundColor: "var(--paper-raised)" }}>
            <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
              <CatSitting className="w-16 h-16 shrink-0" style={{ color: "var(--moss)" }} />
              <div>
                <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.0040 · 貓</p>
                <p style={{ fontSize: 26, fontFamily: "var(--font-heading)", color: "var(--ink)", lineHeight: 1.2 }}>橘柚</p>
                <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 4, marginTop: 4 }}>
                  {["剪右耳", "已絕育"].map(tag => (
                    <span key={tag} style={{ padding: "2px 8px", borderRadius: 999, fontSize: 11, border: "1px solid var(--moss)", color: "var(--moss)" }}>{tag}</span>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 12, display: "flex", flexDirection: "column" as const, gap: 8 }}>
              {[["首次目擊", "2026.10.03"], ["目擊次數", "14 次"], ["活動範圍", "東興路一帶"]].map(([k, v]) => (
                <div key={k} style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ fontSize: 12, color: "var(--ink-soft)" }}>{k}</span>
                  <span style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink)" }}>{v}</span>
                </div>
              ))}
            </div>
            <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 12 }}>
              <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 6 }}>最近目擊</p>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <MapPin size={12} style={{ color: "var(--ink-soft)", flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: "var(--ink-soft)", flex: 1 }}>東興路 × 復興路口</span>
                <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>2026.12.21</span>
              </div>
            </div>
          </div>
        </section>

        {/* 5. 排行榜 */}
        <section>
          <Divider label="排行榜" />
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            {(["neutered", "found"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} style={{ flex: 1, padding: "8px 0", borderRadius: 10, fontSize: 13, cursor: "pointer", backgroundColor: tab === t ? "var(--moss)" : "transparent", color: tab === t ? "var(--paper)" : "var(--ink-soft)", border: tab === t ? "none" : "1px solid var(--line)" }}>
                {t === "neutered" ? "絕育榜" : "發現榜"}
              </button>
            ))}
          </div>
          <div>
            {LEADERS.map(l => (
              <div key={l.rank} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: l.rank <= 3 ? "var(--persimmon)" : "var(--ink-soft)", width: 18 }}>{l.rank}</span>
                <span style={{ flex: 1, fontSize: 13, color: "var(--ink)" }}>{l.name}</span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 14, color: "var(--ink)" }}>{tab === "neutered" ? l.neutered : l.found}</span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", width: 14 }}>{tab === "neutered" ? "隻" : "次"}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom nav mock */}
        <div style={{ marginTop: 40, padding: "12px 8px 16px", borderTop: "1px solid var(--line)", display: "flex", justifyContent: "space-around", alignItems: "flex-end" }}>
          {[
            { label: "地圖", Icon: MapPin },
            { label: "圖鑑", Icon: null, iconCmp: <BookOpenText size={22} color="var(--moss)" weight="fill" /> },
          ].map(({ label, iconCmp }) => (
            <button key={label} style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer" }} aria-label={label}>
              {iconCmp ?? <MapPin size={22} color="var(--ink-soft)" />}
              <span style={{ fontSize: 11, color: label === "圖鑑" ? "var(--moss)" : "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{label}</span>
            </button>
          ))}
          <div style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", marginTop: -16 }}>
            <button style={{ width: 52, height: 52, borderRadius: 999, backgroundColor: "var(--persimmon)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }} aria-label="拍下來">
              <Cat size={24} color="var(--paper)" weight="bold" />
            </button>
            <span style={{ fontSize: 11, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginTop: 3 }}>拍照</span>
          </div>
          {[{ label: "行動" }, { label: "我的" }].map(({ label }) => (
            <button key={label} style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer" }} aria-label={label}>
              <Dog size={22} color="var(--ink-soft)" />
              <span style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{label}</span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
