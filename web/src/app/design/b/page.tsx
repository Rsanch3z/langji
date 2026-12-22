"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import {
  LockSimple, LockSimpleOpen, SealCheck, Scissors, ShieldCheck,
  ThumbsUp, ThumbsDown, MapPin, CaretLeft, Camera, Medal, Trophy,
  Cat, Dog, Clock,
} from "@phosphor-icons/react";
type Species = "cat" | "dog";
interface Animal {
  id: string; species: Species; name?: string; neutered?: boolean; earClip?: "left" | "right";
  photo?: string; // Unsplash URL for unlocked animals (design demo only)
}

// Design demo — real cat/dog photos from Unsplash (CC0-compatible demo use)
const SILHOUETTES: Record<string, string> = {
  "cat-0": "/silhouettes/cat-sit2-opt.svg",
  "cat-1": "/silhouettes/cat-walk-opt.svg",
  "cat-2": "/silhouettes/cat-leap-opt.svg",
  "dog-0": "/silhouettes/dog-stand2-opt.svg",
  "dog-1": "/silhouettes/dog-collar-opt.svg",
};
function silhouetteSrc(species: Species, id: string): string {
  const v = parseInt(id.slice(-1)) % (species === "cat" ? 3 : 2);
  return SILHOUETTES[`${species}-${v}`] ?? SILHOUETTES[`${species}-0`];
}

const ANIMALS: Animal[] = [
  { id: "0038", species: "dog" },
  { id: "0039", species: "cat" },
  { id: "0040", species: "cat", name: "橘柚", neutered: true, earClip: "right",
    photo: "https://images.unsplash.com/photo-1574158622682-e40e69881006?w=240&h=320&fit=crop&auto=format" },
  { id: "0041", species: "dog" },
  { id: "0042", species: "cat", name: "小花", earClip: "left",
    photo: "https://images.unsplash.com/photo-1529778594-77c1e1c8d88e?w=240&h=320&fit=crop&auto=format" },
  { id: "0043", species: "dog", name: "阿黑",
    photo: "https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=240&h=320&fit=crop&auto=format" },
  { id: "0044", species: "cat" },
  { id: "0045", species: "dog" },
  { id: "0046", species: "cat" },
];

const LEADERS = [
  { rank: 1, name: "阿明", neutered: 12, found: 48, pts: 580 },
  { rank: 2, name: "小玲", neutered: 10, found: 35, pts: 470 },
  { rank: 3, name: "志偉", neutered: 7, found: 28, pts: 320 },
  { rank: 4, name: "美麗", neutered: 5, found: 22, pts: 250 },
  { rank: 5, name: "國豪", neutered: 3, found: 18, pts: 180 },
];

function Silhouette({ species, id, className }: { species: Species; id: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={silhouetteSrc(species, id)} alt="" aria-hidden="true" className={className}
      style={{ objectFit: "contain" }} />
  );
}

function SectionHead({ label }: { label: string }) {
  return (
    <div style={{ margin: "32px 0 20px" }}>
      <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", display: "inline-block", paddingBottom: 4, borderBottom: "3px solid var(--persimmon)" }}>{label}</h2>
    </div>
  );
}

function MedalIcon({ rank }: { rank: number }) {
  const color = rank === 1 ? "var(--ochre)" : rank === 2 ? "var(--ink-soft)" : rank === 3 ? "var(--persimmon)" : "var(--line)";
  if (rank <= 3) return <Medal size={18} style={{ color }} weight="fill" />;
  return <span style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink-soft)", width: 18, display: "inline-block", textAlign: "center" as const }}>{rank}</span>;
}

export default function DesignB() {
  const [tab, setTab] = useState<"neutered" | "found">("neutered");

  return (
    <div style={{ backgroundColor: "var(--paper)", minHeight: "100vh" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>

        {/* Direction header */}
        <div style={{ paddingTop: 24, paddingBottom: 8 }}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--persimmon)", letterSpacing: "0.12em" }}>DIRECTION B</p>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 28, color: "var(--ink)", lineHeight: 1.2, margin: "4px 0" }}>溫暖蒐集冊</h1>
          <p style={{ fontSize: 12, color: "var(--ink-soft)" }}>2欄大圖格 · 命名字體大 · 彩色徽章</p>
        </div>

        {/* 1. 圖鑑 — 2 column portrait */}
        <section>
          <SectionHead label="圖鑑" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
            {ANIMALS.slice(0, 6).map(a => {
              const borderColor = a.name && a.neutered ? "var(--moss)" : "var(--line)";
              return (
                <button key={a.id} style={{ borderRadius: 14, border: `${a.name && a.neutered ? "2px" : "1px"} solid ${borderColor}`, backgroundColor: "var(--paper-raised)", textAlign: "left", cursor: "pointer", overflow: "hidden" }} aria-label={`No.${a.id}${a.name ? ` ${a.name}` : " 未解鎖"}`}>
                  <div style={{ aspectRatio: "3/4", position: "relative", overflow: "hidden", backgroundColor: "var(--paper)" }}>
                    {a.photo ? (
                      /* Unlocked: show real animal photo */
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.photo} alt={a.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    ) : (
                      /* Locked: show silhouette */
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={silhouetteSrc(a.species, a.id)} alt="" aria-hidden="true"
                          style={{ width: "60%", height: "60%", objectFit: "contain", opacity: 0.75, color: "var(--silhouette)" }} />
                      </div>
                    )}
                    {/* Badges overlay */}
                    {a.name && a.neutered && (
                      <div style={{ position: "absolute", top: 8, right: 8, backgroundColor: "var(--moss)", borderRadius: 999, padding: "3px 8px", display: "flex", alignItems: "center", gap: 3 }}>
                        <SealCheck size={9} color="var(--paper)" weight="fill" />
                        <span style={{ fontSize: 9, color: "var(--paper)", fontFamily: "var(--font-mono)" }}>絕育</span>
                      </div>
                    )}
                    {a.name && a.earClip && (
                      <div style={{ position: "absolute", top: a.neutered ? 32 : 8, right: 8, backgroundColor: "rgba(255,255,255,0.85)", borderRadius: 999, padding: "2px 7px", display: "flex", alignItems: "center", gap: 3 }}>
                        <Scissors size={9} color="var(--ink-soft)" />
                        <span style={{ fontSize: 9, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>剪{a.earClip === "left" ? "左" : "右"}耳</span>
                      </div>
                    )}
                    {!a.name && (
                      <LockSimple size={14} style={{ position: "absolute", bottom: 8, right: 8, color: "var(--ink-soft)" }} />
                    )}
                  </div>
                  <div style={{ padding: "6px 12px 12px" }}>
                    <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.{a.id}</p>
                    <p style={{ fontSize: a.name ? 18 : 14, fontFamily: a.name ? "var(--font-heading)" : "var(--font-mono)", color: a.name ? "var(--ink)" : "var(--ink-soft)" }}>{a.name ?? "???"}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. 解鎖前後 */}
        <section>
          <SectionHead label="解鎖前後" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
            {/* Locked */}
            <div style={{ borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
              <div style={{ aspectRatio: "3/4", display: "flex", alignItems: "center", justifyContent: "center", position: "relative", backgroundColor: "var(--paper)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/silhouettes/cat-sit2-opt.svg" alt="" aria-hidden="true" style={{ width: "55%", height: "55%", objectFit: "contain", opacity: 0.75 }} />
                <LockSimple size={12} style={{ position: "absolute", bottom: 8, right: 8, color: "var(--ink-soft)" }} />
              </div>
              <div style={{ padding: "6px 10px 10px" }}>
                <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.0040</p>
                <p style={{ fontSize: 14, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>???</p>
              </div>
            </div>
            {/* Just unlocked */}
            <div style={{ borderRadius: 14, border: "2px solid var(--persimmon)", backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
              <div style={{ aspectRatio: "3/4", position: "relative", overflow: "hidden", backgroundColor: "var(--paper)" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="https://images.unsplash.com/photo-1574158622682-e40e69881006?w=240&h=320&fit=crop&auto=format" alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <div style={{ position: "absolute", top: 6, left: 6, backgroundColor: "var(--persimmon)", borderRadius: 999, padding: "2px 8px" }}>
                  <span style={{ fontSize: 9, color: "var(--paper)", fontFamily: "var(--font-mono)" }}>NEW</span>
                </div>
                <LockSimpleOpen size={12} style={{ position: "absolute", bottom: 8, right: 8, color: "var(--paper)" }} />
              </div>
              <div style={{ padding: "6px 10px 10px" }}>
                <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.0040</p>
                <p style={{ fontSize: 14, fontFamily: "var(--font-heading)", color: "var(--persimmon)" }}>剛解鎖！</p>
              </div>
            </div>
            {/* Named — with real photo */}
            <div style={{ borderRadius: 14, border: "2px solid var(--moss)", backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
              <div style={{ aspectRatio: "3/4", position: "relative", overflow: "hidden" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="https://images.unsplash.com/photo-1574158622682-e40e69881006?w=240&h=320&fit=crop&auto=format" alt="橘柚" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                <div style={{ position: "absolute", top: 6, right: 6, backgroundColor: "var(--moss)", borderRadius: 999, padding: "2px 7px", display: "flex", alignItems: "center", gap: 3 }}>
                  <SealCheck size={9} color="var(--paper)" weight="fill" />
                  <span style={{ fontSize: 9, color: "var(--paper)", fontFamily: "var(--font-mono)" }}>絕育</span>
                </div>
              </div>
              <div style={{ padding: "6px 10px 10px" }}>
                <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.0040</p>
                <p style={{ fontSize: 18, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>橘柚</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. 比對頁 */}
        <section>
          <SectionHead label="比對頁" />
          {/* Two-step flow indicator */}
          <div style={{ display: "flex", alignItems: "stretch", gap: 0, marginBottom: 16, borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden" }}>
            <div style={{ flex: 1, padding: "10px 12px", backgroundColor: "var(--persimmon)", textAlign: "center" as const }}>
              <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--paper)", fontWeight: 700 }}>① 拍攝者選擇</p>
            </div>
            <div style={{ flex: 1, padding: "10px 12px", textAlign: "center" as const, backgroundColor: "var(--paper-raised)" }}>
              <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>② 已收藏者審核</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 12 }}>
            <button style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer", padding: 0 }} aria-label="返回">
              <CaretLeft size={18} style={{ color: "var(--ink)" }} />
            </button>
            <span style={{ fontSize: 15, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>選擇最像的個體</span>
          </div>
          {/* Submitted photo */}
          <div style={{ borderRadius: 14, border: "2px solid var(--ochre)", height: 80, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--paper-raised)", marginBottom: 16 }}>
            <span style={{ fontSize: 11, fontFamily: "var(--font-body)", color: "var(--ochre)" }}>你提交的照片</span>
          </div>
          {/* Candidate list with nearby labels */}
          <div style={{ display: "flex", flexDirection: "column" as const, gap: 10 }}>
            {[
              { id: "0040", name: "橘柚", species: "cat" as Species, bars: 3, label: "很像", nearby: true },
              { id: "0044", name: null, species: "cat" as Species, bars: 2, label: "有點像", nearby: true },
              { id: "0051", name: null, species: "cat" as Species, bars: 1, label: "不太像", nearby: false },
            ].map(c => {
              const barColor = c.bars === 3 ? "var(--moss)" : c.bars === 2 ? "var(--ochre)" : "var(--ink-soft)";
              return (
                <div key={c.id} style={{ borderRadius: 14, border: `1px solid ${c.bars === 3 ? "var(--moss)" : "var(--line)"}`, backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 14px 8px" }}>
                    <Silhouette species={c.species} id={c.id} className="w-10 h-10 shrink-0" />
                    <div style={{ flex: 1 }}>
                      <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.{c.id}</p>
                      <p style={{ fontSize: 16, fontFamily: c.name ? "var(--font-heading)" : "var(--font-mono)", color: c.name ? "var(--ink)" : "var(--ink-soft)" }}>{c.name ?? "???"}</p>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3 }}>
                      <div style={{ display: "flex", gap: 3, alignItems: "flex-end" }}>
                        {[1, 2, 3].map(i => (
                          <div key={i} style={{ width: 6, borderRadius: 2, height: 8 + i * 5, backgroundColor: i <= c.bars ? barColor : "var(--line)" }} />
                        ))}
                      </div>
                      <span style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: barColor }}>{c.label}</span>
                    </div>
                    <button style={{ minWidth: 44, minHeight: 44, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--moss)", color: "var(--paper)", border: "none", cursor: "pointer" }} aria-label={`選擇 No.${c.id}`}>
                      <ThumbsUp size={18} />
                    </button>
                  </div>
                  <div style={{ padding: "0 14px 8px", display: "flex", alignItems: "center", gap: 4 }}>
                    <MapPin size={9} style={{ color: c.nearby ? "var(--moss)" : "var(--ink-soft)" }} />
                    <span style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: c.nearby ? "var(--moss)" : "var(--ink-soft)" }}>
                      {c.nearby ? "附近曾出現" : "不常在這附近出現"}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          <button style={{ width: "100%", marginTop: 12, padding: "13px 0", borderRadius: 10, border: "1px solid var(--line)", color: "var(--ink-soft)", backgroundColor: "var(--paper-raised)", fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)" }}>
            都不是，這是新的
          </button>
          {/* After selection: pending state */}
          <div style={{ marginTop: 16, padding: 14, borderRadius: 14, border: "1px solid var(--ochre)", backgroundColor: "var(--paper-raised)", display: "flex", alignItems: "center", gap: 10 }}>
            <Clock size={18} style={{ color: "var(--ochre)", flexShrink: 0 }} />
            <div>
              <p style={{ fontSize: 13, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>已選擇 No.0040 橘柚 · 審核中</p>
              <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginTop: 2 }}>等待已收藏橘柚的使用者確認，72 小時內</p>
            </div>
          </div>
          {/* Stage 2: Reviewer's view */}
          <div style={{ marginTop: 12, padding: 14, borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
            <p style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--persimmon)", marginBottom: 10, letterSpacing: "0.08em" }}>② 已收藏者審核畫面</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4, marginBottom: 10 }}>
              <div style={{ aspectRatio: "3/4", borderRadius: 8, backgroundColor: "var(--paper-raised)", border: "2px solid var(--ochre)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <span style={{ fontSize: 7, fontFamily: "var(--font-mono)", color: "var(--ochre)", textAlign: "center" as const }}>新照片</span>
              </div>
              {(["11/30", "11/18", "10/03"] as const).map((date) => (
                <div key={date} style={{ aspectRatio: "3/4", borderRadius: 8, backgroundColor: "var(--paper)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <span style={{ fontSize: 7, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", textAlign: "center" as const }}>{date}</span>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 10, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 10, display: "flex", flexWrap: "wrap" as const, gap: "2px 8px" }}>
              <span>距上次目擊 2.1 km</span>
              <span>·</span>
              <span>14 天前</span>
              <span>·</span>
              <span style={{ color: "var(--moss)" }}>AI 認為很像</span>
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button style={{ flex: 2, padding: "11px 6px", borderRadius: 10, fontSize: 12, fontFamily: "var(--font-heading)", backgroundColor: "var(--moss)", color: "var(--paper)", border: "none", cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                <ThumbsUp size={13} /> 是同一隻
              </button>
              <button style={{ flex: 2, padding: "11px 6px", borderRadius: 10, fontSize: 12, fontFamily: "var(--font-heading)", backgroundColor: "var(--paper)", color: "var(--persimmon)", border: "1px solid var(--persimmon)", cursor: "pointer", minHeight: 44, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                <ThumbsDown size={13} /> 不是
              </button>
              <button style={{ flex: 1, padding: "11px 4px", borderRadius: 10, fontSize: 11, fontFamily: "var(--font-body)", backgroundColor: "var(--paper)", color: "var(--ink-soft)", border: "1px solid var(--line)", cursor: "pointer", minHeight: 44, lineHeight: 1.2, textAlign: "center" as const }}>
                看不<br />出來
              </button>
            </div>
          </div>
        </section>

        {/* 4. 個體頁 */}
        <section>
          <SectionHead label="個體頁" />
          {/* Header strip */}
          <div style={{ borderRadius: "14px 14px 0 0", padding: "16px 16px 20px", backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", borderBottom: "none" }}>
            <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://images.unsplash.com/photo-1574158622682-e40e69881006?w=80&h=80&fit=crop&auto=format" alt="橘柚" style={{ width: 80, height: 80, borderRadius: 10, objectFit: "cover", flexShrink: 0 }} />
              <div>
                <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>No.0040</p>
                <p style={{ fontSize: 28, fontFamily: "var(--font-heading)", color: "var(--ink)", lineHeight: 1.1 }}>橘柚</p>
                <p style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 2 }}>橘色虎斑貓 · 母</p>
                <div style={{ display: "flex", flexWrap: "wrap" as const, gap: 5, marginTop: 8 }}>
                  <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 11, backgroundColor: "var(--moss)", color: "var(--paper)", display: "flex", alignItems: "center", gap: 4 }}>
                    <SealCheck size={10} weight="fill" /> 已絕育
                  </span>
                  <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 11, backgroundColor: "var(--paper)", color: "var(--ink-soft)", border: "1px solid var(--line)", display: "flex", alignItems: "center", gap: 4 }}>
                    <Scissors size={10} /> 剪右耳
                  </span>
                  <span style={{ padding: "3px 10px", borderRadius: 999, fontSize: 11, backgroundColor: "var(--paper)", color: "var(--moss)", border: "1px solid var(--moss)", display: "flex", alignItems: "center", gap: 4 }}>
                    <ShieldCheck size={10} /> 受保護
                  </span>
                </div>
              </div>
            </div>
          </div>
          {/* Stats grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", borderRadius: "0 0 14px 14px", border: "1px solid var(--line)", borderTop: "none", overflow: "hidden" }}>
            {[["首次目擊", "10/03"], ["目擊次數", "14"], ["活動範圍", "東興路"]].map(([k, v], i) => (
              <div key={k} style={{ padding: "12px 10px", textAlign: "center" as const, borderRight: i < 2 ? "1px solid var(--line)" : "none", backgroundColor: "var(--paper)" }}>
                <p style={{ fontSize: 20, fontFamily: "var(--font-heading)", color: "var(--ink)", lineHeight: 1 }}>{v}</p>
                <p style={{ fontSize: 10, color: "var(--ink-soft)", marginTop: 3, fontFamily: "var(--font-mono)" }}>{k}</p>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 10, padding: 14, borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", display: "flex", alignItems: "center", gap: 8 }}>
            <MapPin size={14} style={{ color: "var(--persimmon)", flexShrink: 0 }} />
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 13, color: "var(--ink)" }}>東興路 × 復興路口</p>
              <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>2026.12.21 · 最近目擊</p>
            </div>
          </div>
        </section>

        {/* 5. 排行榜 */}
        <section>
          <SectionHead label="排行榜" />
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            {(["neutered", "found"] as const).map(t => (
              <button key={t} onClick={() => setTab(t)} style={{ flex: 1, padding: "10px 0", borderRadius: 10, fontSize: 14, fontFamily: "var(--font-heading)", cursor: "pointer", backgroundColor: tab === t ? "var(--moss)" : "var(--paper-raised)", color: tab === t ? "var(--paper)" : "var(--ink-soft)", border: tab === t ? "none" : "1px solid var(--line)" }}>
                {t === "neutered" ? "絕育榜" : "發現榜"}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column" as const, gap: 8 }}>
            {LEADERS.map(l => (
              <div key={l.rank} style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
                <MedalIcon rank={l.rank} />
                {/* Avatar circle */}
                <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: l.rank === 1 ? "var(--ochre)" : "var(--line)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: l.rank === 1 ? "var(--paper)" : "var(--ink-soft)" }}>{l.name[0]}</span>
                </div>
                <span style={{ flex: 1, fontSize: 15, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>{l.name}</span>
                <div style={{ textAlign: "right" as const }}>
                  <p style={{ fontFamily: "var(--font-mono)", fontSize: 16, color: l.rank === 1 ? "var(--ochre)" : "var(--ink)" }}>{tab === "neutered" ? l.neutered : l.found}</p>
                  <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)" }}>{tab === "neutered" ? "隻" : "次"}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Bottom nav mock */}
        <div style={{ marginTop: 40, padding: "12px 8px 16px", borderTop: "2px solid var(--line)", display: "flex", justifyContent: "space-around", alignItems: "flex-end", backgroundColor: "var(--paper-raised)", borderRadius: "14px 14px 0 0", margin: "40px -16px 0" }}>
          {["地圖", "圖鑑"].map(label => (
            <button key={label} style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer" }} aria-label={label}>
              <MapPin size={22} color={label === "圖鑑" ? "var(--moss)" : "var(--ink-soft)"} weight={label === "圖鑑" ? "fill" : "regular"} />
              <span style={{ fontSize: 11, color: label === "圖鑑" ? "var(--moss)" : "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{label}</span>
            </button>
          ))}
          <div style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", marginTop: -16 }}>
            <button style={{ width: 56, height: 56, borderRadius: 999, backgroundColor: "var(--persimmon)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }} aria-label="拍下來">
              <Camera size={26} color="var(--paper)" weight="bold" />
            </button>
            <span style={{ fontSize: 11, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginTop: 3 }}>拍照</span>
          </div>
          {["行動", "我的"].map(label => (
            <button key={label} style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer" }} aria-label={label}>
              <Cat size={22} color="var(--ink-soft)" />
              <span style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{label}</span>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
