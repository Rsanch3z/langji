"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { Medal, Trophy } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type Board = { nickname: string; count?: number; isMe?: boolean }[];
type Tab = "found" | "neuter";
type Period = "all" | "month";

interface MeRow { nickname: string; count: number; isMe: boolean }

export default function LeaderboardPage() {
  const [tab, setTab] = useState<Tab>("found");
  const [period, setPeriod] = useState<Period>("all");
  const [found, setFound] = useState<Board>([]);
  const [neuter, setNeuter] = useState<Board>([]);
  const [me, setMe] = useState<{ found: MeRow | null; neuter: MeRow | null }>({ found: null, neuter: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const r = await fetch(`/api/leaderboard?period=${period}`);
      const d = await r.json();
      if (cancelled) return;
      setFound(d.found ?? []);
      setNeuter(d.neuter ?? []);
      setMe(d.me ?? { found: null, neuter: null });
      setLoading(false);
    }
    load();
    return () => { cancelled = true; };
  }, [period]);

  const board = tab === "found" ? found : neuter;
  const meRow = tab === "found" ? me.found : me.neuter;
  const meInTop = meRow && board.some(r => r.isMe);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 12px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <Trophy size={22} color="var(--ochre)" weight="fill" />
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", flex: 1 }}>排行榜</h1>
          {/* 本月 / 全部 切換 */}
          <div style={{ display: "flex", borderRadius: 8, border: "1px solid var(--line)", overflow: "hidden" }}>
            {([["all", "全部"], ["month", "本月"]] as [Period, string][]).map(([p, label]) => (
              <button key={p} onClick={() => setPeriod(p)}
                style={{ padding: "6px 12px", fontSize: 12, fontFamily: "var(--font-mono)", cursor: "pointer", backgroundColor: period === p ? "var(--ochre)" : "transparent", color: period === p ? "var(--paper)" : "var(--ink-soft)", border: "none" }}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {/* 發現榜 / 絕育榜 Tab */}
        <div style={{ display: "flex", gap: 8 }}>
          {([["found", "發現榜"], ["neuter", "絕育榜"]] as [Tab, string][]).map(([t, label]) => (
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
            <span style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</span>
          </div>
        ) : board.length === 0 ? (
          <div style={{ textAlign: "center", padding: 48 }}>
            <p style={{ fontSize: 14, color: "var(--ink-soft)" }}>還沒有紀錄</p>
            <p style={{ fontSize: 12, color: "var(--ink-soft)", marginTop: 8 }}>拍下浪浪開始累積吧！</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {board.map((row, i) => {
              const rank = i + 1;
              return <BoardRow key={i} row={row} rank={rank} tab={tab} isMe={!!row.isMe} />;
            })}

            {/* 自己的排名（若不在前 20） */}
            {meRow && !meInTop && (
              <>
                <div style={{ textAlign: "center", padding: "4px 0", fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>⋯</div>
                <BoardRow
                  row={meRow}
                  rank={-1}
                  tab={tab}
                  isMe
                />
              </>
            )}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

function BoardRow({ row, rank, tab, isMe }: { row: { nickname: string; count?: number }; rank: number; tab: Tab; isMe: boolean }) {
  const avatarBg = rank === 1 ? "var(--ochre)" : rank === 2 ? "var(--ink-soft)" : rank === 3 ? "var(--persimmon)" : isMe ? "var(--moss)" : "var(--line)";
  const scoreColor = rank === 1 ? "var(--ochre)" : isMe ? "var(--moss)" : "var(--ink)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, border: `1px solid ${isMe ? "var(--moss)" : "var(--line)"}`, backgroundColor: isMe ? "var(--moss-tint)" : "var(--paper-raised)" }}>
      <MedalIcon rank={rank} />
      <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: avatarBg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--paper)" }}>{row.nickname[0]}</span>
      </div>
      <span style={{ flex: 1, fontSize: 16, fontFamily: "var(--font-heading)", color: isMe ? "var(--moss)" : "var(--ink)" }}>
        {row.nickname}{isMe ? " (我)" : ""}
      </span>
      <div style={{ textAlign: "right" }}>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 20, color: scoreColor, lineHeight: 1 }}>
          {row.count ?? 0}
        </p>
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", marginTop: 2 }}>
          {tab === "found" ? "次發現" : "次絕育"}
        </p>
      </div>
    </div>
  );
}

function MedalIcon({ rank }: { rank: number }) {
  if (rank === -1) return <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--moss)", width: 18, display: "inline-block", textAlign: "center" }}>你</span>;
  const color = rank === 1 ? "var(--ochre)" : rank === 2 ? "var(--ink-soft)" : rank === 3 ? "var(--persimmon)" : "var(--line)";
  if (rank <= 3) return <Medal size={18} color={color} weight="fill" />;
  return <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", width: 18, display: "inline-block", textAlign: "center" }}>{rank}</span>;
}
