"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import {
  LockSimple, LockSimpleOpen, SealCheck, Scissors,
  ThumbsUp, ThumbsDown, MapPin, CaretLeft, Camera, ChartBar,
  Cat, Dog,
} from "@phosphor-icons/react";
import CatSitting from "@/components/silhouettes/CatSitting";
import CatStanding from "@/components/silhouettes/CatStanding";
import DogSitting from "@/components/silhouettes/DogSitting";
import DogStanding from "@/components/silhouettes/DogStanding";

type Species = "cat" | "dog";
interface Animal { id: string; species: Species; name?: string; neutered?: boolean; earClip?: "left" | "right"; sightings?: number }

const ANIMALS: Animal[] = [
  { id: "0038", species: "dog", sightings: 2 },
  { id: "0039", species: "cat", sightings: 1 },
  { id: "0040", species: "cat", name: "橘柚", neutered: true, earClip: "right", sightings: 14 },
  { id: "0041", species: "dog", sightings: 3 },
  { id: "0042", species: "cat", name: "小花", earClip: "left", sightings: 8 },
  { id: "0043", species: "dog", name: "阿黑", sightings: 6 },
  { id: "0044", species: "cat", sightings: 1 },
  { id: "0045", species: "dog", sightings: 4 },
];

const LEADERS = [
  { rank: 1, name: "阿明", neutered: 12, found: 48, pts: 580 },
  { rank: 2, name: "小玲", neutered: 10, found: 35, pts: 470 },
  { rank: 3, name: "志偉", neutered: 7, found: 28, pts: 320 },
  { rank: 4, name: "美麗", neutered: 5, found: 22, pts: 250 },
  { rank: 5, name: "國豪", neutered: 3, found: 18, pts: 180 },
];

function Silhouette({ species, id, className, style }: { species: Species; id: string; className?: string; style?: CSSProperties }) {
  const v = parseInt(id.slice(-1)) % 2;
  if (species === "cat") return v === 0 ? <CatSitting className={className} style={style} /> : <CatStanding className={className} style={style} />;
  return v === 0 ? <DogSitting className={className} style={style} /> : <DogStanding className={className} style={style} />;
}

function SectionHead({ label }: { label: string }) {
  return (
    <div style={{ margin: "32px 0 20px", padding: "8px 14px", backgroundColor: "var(--moss)", borderRadius: 10, display: "inline-flex", alignItems: "center", gap: 8 }}>
      <ChartBar size={14} color="var(--paper)" />
      <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--paper)", letterSpacing: "0.08em" }}>{label}</span>
    </div>
  );
}

function StatusTag({ label, color }: { label: string; color: string }) {
  return <span style={{ padding: "1px 6px", borderRadius: 999, fontSize: 10, backgroundColor: color, color: "var(--paper)", fontFamily: "var(--font-mono)" }}>{label}</span>;
}

export default function DesignC() {
  const [tab, setTab] = useState<"neutered" | "found">("neutered");

  return (
    <div style={{ backgroundColor: "var(--paper)", minHeight: "100vh" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>

        {/* Direction header */}
        <div style={{ paddingTop: 24, paddingBottom: 8 }}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--persimmon)", letterSpacing: "0.12em" }}>DIRECTION C</p>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 28, color: "var(--ink)", lineHeight: 1.2, margin: "4px 0" }}>資料監測站</h1>
          <p style={{ fontSize: 12, color: "var(--ink-soft)" }}>水平列表 · 等寬字主導 · 苔綠表頭</p>
        </div>

        {/* 1. 圖鑑 — horizontal list */}
        <section>
          <SectionHead label="圖鑑" />
          {/* Table header */}
          <div style={{ display: "flex", alignItems: "center", padding: "6px 12px", backgroundColor: "var(--paper-raised)", borderRadius: "10px 10px 0 0", border: "1px solid var(--line)" }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", width: 40 }}>編號</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", flex: 1 }}>個體</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", width: 50, textAlign: "right" as const }}>目擊</span>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", width: 50, textAlign: "right" as const }}>狀態</span>
          </div>
          {ANIMALS.map((a, i) => (
            <button key={a.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", backgroundColor: i % 2 === 0 ? "var(--paper)" : "var(--paper-raised)", borderLeft: "1px solid var(--line)", borderRight: "1px solid var(--line)", borderBottom: i === ANIMALS.length - 1 ? "1px solid var(--line)" : "none", width: "100%", cursor: "pointer", textAlign: "left" as const, borderRadius: i === ANIMALS.length - 1 ? "0 0 10px 10px" : "0" }} aria-label={`No.${a.id}${a.name ? ` ${a.name}` : " 未解鎖"}`}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", width: 36, flexShrink: 0 }}>{a.id}</span>
              <Silhouette species={a.species} id={a.id} className="w-7 h-7 shrink-0" style={{ color: a.name ? "var(--moss)" : "var(--silhouette)" }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontFamily: a.name ? "var(--font-body)" : "var(--font-mono)", fontSize: 13, color: a.name ? "var(--ink)" : "var(--ink-soft)" }}>{a.name ?? "???"}</p>
              </div>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink)", width: 46, textAlign: "right" as const }}>{a.sightings}</span>
              <div style={{ width: 46, display: "flex", justifyContent: "flex-end", gap: 2 }}>
                {a.name ? (
                  a.neutered
                    ? <StatusTag label="絕育" color="var(--moss)" />
                    : <StatusTag label="已知" color="var(--ochre)" />
                ) : (
                  <LockSimple size={12} style={{ color: "var(--ink-soft)" }} />
                )}
              </div>
            </button>
          ))}
        </section>

        {/* 2. 解鎖前後 */}
        <section>
          <SectionHead label="解鎖前後" />
          <div style={{ display: "flex", flexDirection: "column" as const, gap: 1 }}>
            {[
              { state: "未收藏", border: "var(--line)", bg: "var(--paper)", icon: <LockSimple size={12} style={{ color: "var(--ink-soft)" }} />, name: null as string | null, detail: "尚未目擊足夠次數" },
              { state: "剛解鎖", border: "var(--moss)", bg: "var(--paper-raised)", icon: <LockSimpleOpen size={12} style={{ color: "var(--moss)" }} />, name: null as string | null, detail: "剛解鎖，名字待命名" },
              { state: "已命名", border: "var(--moss)", bg: "var(--paper-raised)", icon: <SealCheck size={12} weight="fill" style={{ color: "var(--moss)" }} />, name: "橘柚", detail: "已絕育 · 2026.10.03 首次目擊" },
            ].map((s, i) => (
              <div key={s.state} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", backgroundColor: s.bg, border: `1px solid ${s.border}`, borderRadius: i === 0 ? "10px 10px 0 0" : i === 2 ? "0 0 10px 10px" : 0, borderTop: i > 0 ? "none" : undefined }}>
                <div style={{ width: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <CatSitting className="w-7 h-7" style={{ color: s.name ? "var(--moss)" : "var(--silhouette)" }} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)" }}>0040</span>
                    <span style={{ fontFamily: "var(--font-body)", fontSize: 13, color: s.name ? "var(--ink)" : "var(--ink-soft)" }}>{s.name ?? "???"}</span>
                    {s.icon}
                  </div>
                  <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginTop: 2 }}>{s.detail}</p>
                </div>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: s.border === "var(--line)" ? "var(--ink-soft)" : "var(--moss)", backgroundColor: s.border === "var(--line)" ? "var(--paper-raised)" : "transparent", padding: "2px 6px", borderRadius: 999, border: `1px solid ${s.border}` }}>{s.state}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 3. 比對頁 */}
        <section>
          <SectionHead label="比對頁" />
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 12 }}>
            <button style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }} aria-label="返回">
              <CaretLeft size={18} style={{ color: "var(--ink)" }} />
            </button>
            <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--ink)" }}>比對結果 · 3 筆候選</span>
          </div>
          <div style={{ borderRadius: 10, border: "1px solid var(--line)", height: 72, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--paper-raised)", marginBottom: 10 }}>
            <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>INPUT / 你的照片</span>
          </div>
          {/* Table-style candidates */}
          <div style={{ borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden" }}>
            <div style={{ display: "flex", padding: "6px 14px", backgroundColor: "var(--moss)" }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", width: 36 }}>ID</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", flex: 1 }}>個體</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", width: 50 }}>相似度</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", width: 44, textAlign: "right" as const }}>操作</span>
            </div>
            {[
              { id: "0040", name: "橘柚", species: "cat" as Species, bars: 3, label: "高" },
              { id: "0044", name: null, species: "cat" as Species, bars: 2, label: "中" },
              { id: "0051", name: null, species: "cat" as Species, bars: 1, label: "低" },
            ].map((c, i) => {
              const barColor = c.bars === 3 ? "var(--moss)" : c.bars === 2 ? "var(--ochre)" : "var(--ink-soft)";
              return (
                <div key={c.id} style={{ display: "flex", alignItems: "center", padding: "10px 14px", backgroundColor: i % 2 === 0 ? "var(--paper)" : "var(--paper-raised)", borderTop: i > 0 ? "1px solid var(--line)" : "none" }}>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", width: 36 }}>{c.id}</span>
                  <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 6 }}>
                    <Silhouette species={c.species} id={c.id} className="w-6 h-6" style={{ color: c.name ? "var(--moss)" : "var(--silhouette)" }} />
                    <span style={{ fontFamily: c.name ? "var(--font-body)" : "var(--font-mono)", fontSize: 13, color: c.name ? "var(--ink)" : "var(--ink-soft)" }}>{c.name ?? "???"}</span>
                  </div>
                  <div style={{ width: 50, display: "flex", alignItems: "center", gap: 4 }}>
                    <div style={{ display: "flex", gap: 2, alignItems: "flex-end" }}>
                      {[1, 2, 3].map(j => (
                        <div key={j} style={{ width: 4, borderRadius: 1, height: 6 + j * 3, backgroundColor: j <= c.bars ? barColor : "var(--line)" }} />
                      ))}
                    </div>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: barColor }}>{c.label}</span>
                  </div>
                  <button style={{ minWidth: 44, minHeight: 36, borderRadius: 8, backgroundColor: "var(--moss)", color: "var(--paper)", border: "none", cursor: "pointer", fontSize: 11, fontFamily: "var(--font-mono)" }} aria-label={`選擇 No.${c.id}`}>
                    選擇
                  </button>
                </div>
              );
            })}
          </div>
          <button style={{ width: "100%", marginTop: 10, padding: "11px 0", borderRadius: 10, border: "1px solid var(--line)", color: "var(--ink-soft)", backgroundColor: "transparent", fontSize: 12, fontFamily: "var(--font-mono)", cursor: "pointer" }}>
            都不是 → 新個體登錄
          </button>
        </section>

        {/* 4. 個體頁 */}
        <section>
          <SectionHead label="個體頁" />
          <div style={{ borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden" }}>
            {/* Moss header */}
            <div style={{ padding: "12px 16px", backgroundColor: "var(--moss)", display: "flex", alignItems: "center", gap: 14 }}>
              <CatSitting className="w-14 h-14 shrink-0" style={{ color: "var(--paper)" }} />
              <div>
                <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "rgba(255,255,255,0.7)" }}>ID: 0040 · species: cat</p>
                <p style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--paper)", lineHeight: 1.2 }}>橘柚</p>
                <div style={{ display: "flex", gap: 4, marginTop: 4, flexWrap: "wrap" as const }}>
                  <StatusTag label="neutered" color="rgba(255,255,255,0.25)" />
                  <StatusTag label="ear:right" color="rgba(255,255,255,0.25)" />
                  <StatusTag label="protected" color="rgba(255,255,255,0.25)" />
                </div>
              </div>
            </div>
            {/* Data rows */}
            {[
              ["first_seen", "2026-10-03"],
              ["sightings", "14"],
              ["territory", "東興路一帶"],
              ["last_seen", "2026-12-21"],
            ].map(([k, v], i) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "9px 16px", backgroundColor: i % 2 === 0 ? "var(--paper)" : "var(--paper-raised)", borderTop: "1px solid var(--line)" }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>{k}</span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink)" }}>{v}</span>
              </div>
            ))}
            <div style={{ padding: "10px 16px", borderTop: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", display: "flex", alignItems: "center", gap: 8 }}>
              <MapPin size={12} style={{ color: "var(--ink-soft)", flexShrink: 0 }} />
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", flex: 1 }}>25.0329°N, 121.5654°E</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", padding: "2px 6px", border: "1px solid var(--line)", borderRadius: 999 }}>模糊位置</span>
            </div>
          </div>
        </section>

        {/* 5. 排行榜 */}
        <section>
          <SectionHead label="排行榜" />
          <div style={{ display: "flex", gap: 1, marginBottom: 16, borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden" }}>
            {(["neutered", "found"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} style={{ flex: 1, padding: "9px 0", fontSize: 12, fontFamily: "var(--font-mono)", cursor: "pointer", backgroundColor: tab === t ? "var(--moss)" : "var(--paper-raised)", color: tab === t ? "var(--paper)" : "var(--ink-soft)", border: "none", borderRight: t === "neutered" ? "1px solid var(--line)" : "none" }}>
                {t === "neutered" ? "絕育榜" : "發現榜"}
              </button>
            ))}
          </div>
          <div style={{ borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden" }}>
            <div style={{ display: "flex", padding: "6px 14px", backgroundColor: "var(--moss)" }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", width: 24 }}>#</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", flex: 1 }}>使用者</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", width: 60, textAlign: "right" as const }}>{tab === "neutered" ? "絕育隻數" : "發現次數"}</span>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--paper)", width: 50, textAlign: "right" as const }}>積分</span>
            </div>
            {LEADERS.map((l, i) => (
              <div key={l.rank} style={{ display: "flex", alignItems: "center", padding: "9px 14px", backgroundColor: i % 2 === 0 ? "var(--paper)" : "var(--paper-raised)", borderTop: i > 0 ? "1px solid var(--line)" : "none" }}>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: l.rank <= 3 ? "var(--persimmon)" : "var(--ink-soft)", width: 24 }}>{l.rank}</span>
                <div style={{ flex: 1 }}>
                  <span style={{ fontSize: 13, color: "var(--ink)" }}>{l.name}</span>
                </div>
                <div style={{ width: 60, textAlign: "right" as const }}>
                  {/* Mini bar */}
                  <div style={{ height: 4, borderRadius: 2, backgroundColor: "var(--line)", overflow: "hidden", marginBottom: 2 }}>
                    <div style={{ height: "100%", width: `${((tab === "neutered" ? l.neutered : l.found) / 12) * 100}%`, backgroundColor: "var(--moss)", borderRadius: 2 }} />
                  </div>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink)" }}>{tab === "neutered" ? l.neutered : l.found}</span>
                </div>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: l.rank === 1 ? "var(--ochre)" : "var(--ink-soft)", width: 50, textAlign: "right" as const }}>{l.pts}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom nav mock */}
        <div style={{ marginTop: 40, padding: "10px 8px 14px", borderTop: "2px solid var(--moss)", display: "flex", justifyContent: "space-around", alignItems: "flex-end" }}>
          {["地圖", "圖鑑"].map(label => (
            <button key={label} style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer" }} aria-label={label}>
              <MapPin size={22} color={label === "圖鑑" ? "var(--moss)" : "var(--ink-soft)"} />
              <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: label === "圖鑑" ? "var(--moss)" : "var(--ink-soft)" }}>{label}</span>
            </button>
          ))}
          <div style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", marginTop: -16 }}>
            <button style={{ width: 52, height: 52, borderRadius: 999, backgroundColor: "var(--persimmon)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }} aria-label="拍下來">
              <Camera size={24} color="var(--paper)" weight="bold" />
            </button>
            <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--persimmon)", marginTop: 3 }}>拍照</span>
          </div>
          {["行動", "我的"].map(label => (
            <button key={label} style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer" }} aria-label={label}>
              <Dog size={22} color="var(--ink-soft)" />
              <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>{label}</span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
