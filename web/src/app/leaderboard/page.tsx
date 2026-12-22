"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { Medal, Trophy } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type Board = { nickname: string; count?: number; points?: number }[];
type Tab = "found" | "points";

export default function LeaderboardPage() {
  const [tab, setTab] = useState<Tab>("found");
  const [found, setFound] = useState<Board>([]);
  const [points, setPoints] = useState<Board>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/leaderboard")
      .then(r => r.json())
      .then(d => {
        setFound(d.found ?? []);
        setPoints(d.points ?? []);
        setLoading(false);
      });
  }, []);

  const board = tab === "found" ? found : points;

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 12px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <Trophy size={22} color="var(--ochre)" weight="fill" />
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)" }}>排行榜</h1>
        </div>
        {/* Tab switcher */}
        <div style={{ display: "flex", gap: 8 }}>
          {([["found", "發現榜"], ["points", "點數榜"]] as [Tab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              style={{ flex: 1, padding: "10px 0", borderRadius: 10, fontSize: 14, fontFamily: "var(--font-heading)", cursor: "pointer", backgroundColor: tab === t ? "var(--moss)" : "var(--paper-raised)", color: tab === t ? "var(--paper)" : "var(--ink-soft)", border: tab === t ? "none" : "1px solid var(--line)" }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 16px 8px" }}>
        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 40 }}>
            <span style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</span>
          </div>
        ) : board.length === 0 ? (
          <div style={{ textAlign: "center", padding: 48 }}>
            <p style={{ fontSize: 14, color: "var(--ink-soft)" }}>還沒有紀錄</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 6 }}>拍下浪浪開始累積吧！</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {board.map((row, i) => {
              const rank = i + 1;
              const avatarBg = rank === 1 ? "var(--ochre)" : rank === 2 ? "var(--ink-soft)" : rank === 3 ? "var(--persimmon)" : "var(--line)";
              const scoreColor = rank === 1 ? "var(--ochre)" : "var(--ink)";
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
                  <MedalIcon rank={rank} />
                  <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: avatarBg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                    <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--paper)" }}>{row.nickname[0]}</span>
                  </div>
                  <span style={{ flex: 1, fontSize: 15, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>{row.nickname}</span>
                  <div style={{ textAlign: "right" }}>
                    <p style={{ fontFamily: "var(--font-mono)", fontSize: 18, color: scoreColor, lineHeight: 1 }}>
                      {tab === "found" ? row.count : row.points}
                    </p>
                    <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", marginTop: 2 }}>
                      {tab === "found" ? "次目擊" : "點"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

function MedalIcon({ rank }: { rank: number }) {
  const color = rank === 1 ? "var(--ochre)" : rank === 2 ? "#9CA3AF" : rank === 3 ? "var(--persimmon)" : "var(--line)";
  if (rank <= 3) return <Medal size={18} color={color} weight="fill" />;
  return <span style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink-soft)", width: 18, display: "inline-block", textAlign: "center" }}>{rank}</span>;
}
