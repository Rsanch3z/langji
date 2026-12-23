"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { UsersThree } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";
import { VoteCard, type VoteCase } from "@/components/VoteCard";
import { cachedFetch, invalidateCache } from "@/lib/page-cache";

function SkeletonCard() {
  return (
    <div style={{ borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
      <div style={{ height: 200, backgroundColor: "var(--line)", opacity: 0.5 }} />
      <div style={{ padding: 14 }}>
        <div style={{ height: 14, width: "60%", backgroundColor: "var(--line)", borderRadius: 6, marginBottom: 10, opacity: 0.5 }} />
        <div style={{ display: "flex", gap: 6, marginBottom: 14 }}>
          {[0, 1, 2].map(i => <div key={i} style={{ flex: 1, aspectRatio: "1", backgroundColor: "var(--line)", borderRadius: 8, opacity: 0.4 }} />)}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1, height: 44, backgroundColor: "var(--line)", borderRadius: "var(--radius-btn)", opacity: 0.4 }} />
          <div style={{ flex: 1, height: 44, backgroundColor: "var(--line)", borderRadius: "var(--radius-btn)", opacity: 0.4 }} />
        </div>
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
