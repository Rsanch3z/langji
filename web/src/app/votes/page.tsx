"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { ThumbsUp, ThumbsDown, UsersThree } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";
import { cachedFetch, invalidateCache } from "@/lib/page-cache";

interface VoteCase {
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

function simLabel(level: "high" | "mid" | "low"): string {
  if (level === "high") return "很像";
  if (level === "mid") return "有點像";
  return "不太像";
}

function simColor(level: "high" | "mid" | "low"): string {
  if (level === "high") return "var(--moss)";
  if (level === "mid") return "var(--ochre)";
  return "var(--ink-soft)";
}

function simFilledCount(level: "high" | "mid" | "low"): number {
  if (level === "high") return 3;
  if (level === "mid") return 2;
  return 1;
}

function SkeletonCard() {
  return (
    <div style={{
      borderRadius: "var(--radius-card)",
      border: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      overflow: "hidden",
    }}>
      <div style={{ height: 200, backgroundColor: "var(--line)", opacity: 0.5 }} />
      <div style={{ padding: 14 }}>
        <div style={{ height: 14, width: "60%", backgroundColor: "var(--line)", borderRadius: 6, marginBottom: 10, opacity: 0.5 }} />
        <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
          {[0, 1, 2].map(i => (
            <div key={i} style={{ flex: 1, aspectRatio: "1", backgroundColor: "var(--line)", borderRadius: 8, opacity: 0.4 }} />
          ))}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1, height: 44, backgroundColor: "var(--line)", borderRadius: "var(--radius-btn)", opacity: 0.4 }} />
          <div style={{ flex: 1, height: 44, backgroundColor: "var(--line)", borderRadius: "var(--radius-btn)", opacity: 0.4 }} />
        </div>
      </div>
    </div>
  );
}

function VoteCard({
  c,
  onVote,
}: {
  c: VoteCase;
  onVote: (caseId: string, agree: boolean | null) => Promise<void>;
}) {
  const [state, setState] = useState<VoteState>("idle");
  const level = simLevel(c.similarity);
  const filled = simFilledCount(level);
  const color = simColor(level);

  async function handleVote(agree: boolean | null) {
    setState("submitting");
    await onVote(c.case_id, agree);
    setState("done");
  }

  const speciesLabel = c.animal_species === "cat" ? "貓" : "狗";
  const nameDisplay = c.animal_name ? `${c.animal_name}（${speciesLabel}）` : speciesLabel;

  return (
    <div style={{
      borderRadius: "var(--radius-card)",
      border: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      overflow: "hidden",
    }}>
      {/* 新照片（大） */}
      <div style={{ position: "relative", width: "100%", aspectRatio: "4/3", backgroundColor: "var(--line)", overflow: "hidden" }}>
        {c.new_photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={c.new_photo_url}
            alt="新目擊照片"
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>無照片</span>
          </div>
        )}
        {/* 動物名稱標籤 */}
        <div style={{
          position: "absolute",
          bottom: 10,
          left: 10,
          padding: "4px 10px",
          backgroundColor: "rgba(31,42,36,0.75)",
          borderRadius: "var(--radius-tag)",
        }}>
          <span style={{ fontFamily: "var(--font-heading)", fontSize: 13, color: "var(--paper)" }}>{nameDisplay}</span>
        </div>
      </div>

      <div style={{ padding: "12px 14px 14px" }}>
        {/* 相似度 */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>AI 相似度</span>
          <div style={{ display: "flex", gap: 3 }}>
            {[1, 2, 3].map(i => (
              <span
                key={i}
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 14,
                  color: i <= filled ? color : "var(--line)",
                  lineHeight: 1,
                }}
              >
                &#9632;
              </span>
            ))}
          </div>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color }}>{simLabel(level)}</span>
        </div>

        {/* 參考照片（最近 3 張，橫向排列） */}
        {c.reference_photos.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginBottom: 6 }}>
              已確認照片（最近 {c.reference_photos.length} 張）
            </p>
            <div style={{ display: "flex", gap: 6 }}>
              {c.reference_photos.map((url, i) => (
                <div key={i} style={{ flex: 1, aspectRatio: "1", borderRadius: 8, overflow: "hidden", backgroundColor: "var(--line)" }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`參考照片 ${i + 1}`}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </div>
              ))}
              {/* 補空格到 3 格 */}
              {Array.from({ length: 3 - c.reference_photos.length }).map((_, i) => (
                <div key={`empty-${i}`} style={{ flex: 1, aspectRatio: "1", borderRadius: 8, backgroundColor: "var(--line)", opacity: 0.3 }} />
              ))}
            </div>
          </div>
        )}

        {/* 票數 */}
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginBottom: 10 }}>
          已有 {c.vote_count} 票
        </p>

        {/* 按鈕 */}
        {state === "done" ? (
          <div style={{
            padding: "12px 0",
            textAlign: "center",
            borderRadius: "var(--radius-btn)",
            border: "1px solid var(--line)",
            backgroundColor: "var(--paper)",
          }}>
            <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink-soft)" }}>已投票</span>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => handleVote(true)}
                disabled={state === "submitting"}
                style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "12px 0", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: state === "submitting" ? "not-allowed" : "pointer", minHeight: 44, opacity: state === "submitting" ? 0.6 : 1 }}
              >
                <ThumbsUp size={16} weight="bold" />
                是同一隻
              </button>
              <button
                onClick={() => handleVote(false)}
                disabled={state === "submitting"}
                style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "12px 0", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: "var(--stamp)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: state === "submitting" ? "not-allowed" : "pointer", minHeight: 44, opacity: state === "submitting" ? 0.6 : 1 }}
              >
                <ThumbsDown size={16} weight="bold" />
                不是
              </button>
            </div>
            <button
              onClick={() => handleVote(null)}
              disabled={state === "submitting"}
              style={{ width: "100%", padding: "10px 0", borderRadius: "var(--radius-btn)", border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 13, cursor: state === "submitting" ? "not-allowed" : "pointer", minHeight: 44, opacity: state === "submitting" ? 0.6 : 1 }}
            >
              看不出來
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VotesPage() {
  const [cases, setCases] = useState<VoteCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    cachedFetch<{ cases?: VoteCase[]; error?: string }>("/api/votes")
      .then(d => {
        if (d.error) setError(d.error);
        else setCases(d.cases ?? []);
        setLoading(false);
      })
      .catch(() => { setError("載入失敗"); setLoading(false); });
  }, []);

  async function handleVote(caseId: string, agree: boolean | null) {
    await fetch(`/api/votes/${caseId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agree }),
    });
    invalidateCache("/api/votes");
  }

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      backgroundColor: "var(--paper)",
      maxWidth: 390,
      margin: "0 auto",
    }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 12px", flexShrink: 0 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)" }}>等我投票</h1>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginTop: 4 }}>
          已收藏動物的比對審核
        </p>
      </div>

      {/* Content */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 16px 16px" }}>
        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : error ? (
          <div style={{ textAlign: "center", padding: 48 }}>
            <p style={{ fontSize: 14, color: "var(--stamp)" }}>{error}</p>
          </div>
        ) : cases.length === 0 ? (
          <div style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "80px 24px",
            textAlign: "center",
          }}>
            <UsersThree size={48} color="var(--ink-soft)" weight="duotone" style={{ marginBottom: 20, opacity: 0.5 }} />
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 8 }}>
              沒有等待投票的項目
            </p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.7 }}>
              收藏更多動物，就能幫忙審核牠們的新目擊照片
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {cases.map(c => (
              <VoteCard key={c.case_id} c={c} onVote={handleVote} />
            ))}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
