"use client";

import { useState } from "react";
import { ThumbsUp, ThumbsDown } from "@phosphor-icons/react";

export interface VoteCase {
  case_id: string;
  kind: string;
  animal_id: string;
  animal_species: string;
  animal_name: string | null;
  new_photo_url: string | null;
  reference_photos: string[];
  similarity: number;
  expires_at: string;
  vote_count: number;
}

type VoteState = "idle" | "submitting" | "done";

function simLevel(s: number): "high" | "mid" | "low" {
  if (s >= 0.75) return "high";
  if (s >= 0.5) return "mid";
  return "low";
}
function simLabel(l: "high" | "mid" | "low") {
  return l === "high" ? "很像" : l === "mid" ? "有點像" : "不太像";
}
function simColor(l: "high" | "mid" | "low") {
  return l === "high" ? "var(--moss)" : l === "mid" ? "var(--ochre)" : "var(--ink-soft)";
}

export function VoteCard({ c, onVote }: { c: VoteCase; onVote: (caseId: string, agree: boolean | null) => Promise<void> }) {
  const [state, setState] = useState<VoteState>("idle");
  const level = simLevel(c.similarity);
  const filled = level === "high" ? 3 : level === "mid" ? 2 : 1;
  const color = simColor(level);
  const nameDisplay = c.animal_name ? `${c.animal_name}（${c.animal_species === "cat" ? "貓" : "狗"}）` : (c.animal_species === "cat" ? "貓" : "狗");

  async function handleVote(agree: boolean | null) {
    setState("submitting");
    await onVote(c.case_id, agree);
    setState("done");
  }

  return (
    <div style={{ borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden", boxShadow: "var(--shadow-card)" }}>
      {/* 新照片 */}
      <div style={{ position: "relative", width: "100%", aspectRatio: "4/3", backgroundColor: "var(--line)", overflow: "hidden" }}>
        {c.new_photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.new_photo_url} alt="新目擊照片" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>無照片</span>
          </div>
        )}
        <div style={{ position: "absolute", bottom: 10, left: 10, padding: "4px 10px", backgroundColor: "rgba(31,42,36,0.75)", borderRadius: "var(--radius-tag)" }}>
          <span style={{ fontFamily: "var(--font-heading)", fontSize: 13, color: "var(--paper)" }}>{nameDisplay}</span>
        </div>
      </div>

      <div style={{ padding: "12px 14px 14px" }}>
        {/* Detach banner */}
        {c.kind === "detach" && (
          <div style={{ marginBottom: 10, padding: "6px 10px", backgroundColor: "rgba(207,74,43,0.08)", borderRadius: 8, border: "1px solid rgba(207,74,43,0.2)" }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--persimmon)" }}>有人回報這張照片可能放錯</span>
          </div>
        )}
        {/* 相似度（confirm_match only）*/}
        {c.kind !== "detach" && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>AI 相似度</span>
            <div style={{ display: "flex", gap: 3 }}>
              {[1, 2, 3].map(i => (
                <span key={i} style={{ fontFamily: "var(--font-mono)", fontSize: 14, color: i <= filled ? color : "var(--line)", lineHeight: 1 }}>&#9632;</span>
              ))}
            </div>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color }}>{simLabel(level)}</span>
          </div>
        )}

        {/* 參考照片 */}
        {c.reference_photos.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginBottom: 6 }}>已確認照片（最近 {c.reference_photos.length} 張）</p>
            <div style={{ display: "flex", gap: 6 }}>
              {c.reference_photos.map((url, i) => (
                <div key={i} style={{ flex: 1, aspectRatio: "1", borderRadius: 8, overflow: "hidden", backgroundColor: "var(--line)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={`參考照片 ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </div>
              ))}
              {Array.from({ length: 3 - c.reference_photos.length }).map((_, i) => (
                <div key={`e${i}`} style={{ flex: 1, aspectRatio: "1", borderRadius: 8, backgroundColor: "var(--line)", opacity: 0.3 }} />
              ))}
            </div>
          </div>
        )}

        <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginBottom: 10 }}>已有 {c.vote_count} 票</p>

        {state === "done" ? (
          <div style={{ padding: "12px 0", textAlign: "center", borderRadius: "var(--radius-btn)", border: "1px solid var(--line)", backgroundColor: "var(--paper)" }}>
            <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink-soft)" }}>已投票</span>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => handleVote(true)} disabled={state === "submitting"}
                style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "12px 0", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: c.kind === "detach" ? "var(--persimmon)" : "var(--moss)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: state === "submitting" ? "not-allowed" : "pointer", minHeight: 44, opacity: state === "submitting" ? 0.6 : 1 }}>
                <ThumbsUp size={16} weight="bold" />{c.kind === "detach" ? "照片放錯" : "是同一隻"}
              </button>
              <button onClick={() => handleVote(false)} disabled={state === "submitting"}
                style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "12px 0", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: c.kind === "detach" ? "var(--moss)" : "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: state === "submitting" ? "not-allowed" : "pointer", minHeight: 44, opacity: state === "submitting" ? 0.6 : 1 }}>
                <ThumbsDown size={16} weight="bold" />{c.kind === "detach" ? "照片正確" : "不是"}
              </button>
            </div>
            <button onClick={() => handleVote(null)} disabled={state === "submitting"}
              style={{ width: "100%", padding: "10px 0", borderRadius: "var(--radius-btn)", border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 13, cursor: state === "submitting" ? "not-allowed" : "pointer", minHeight: 44, opacity: state === "submitting" ? 0.6 : 1 }}>
              看不出來
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
