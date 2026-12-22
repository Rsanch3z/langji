"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { Trophy } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type BoardRow = { nickname: string; count: number; isMe: boolean };
type Tab = "found" | "neuter";
type Period = "month" | "all";

export default function ActionPage() {
  const [tab, setTab] = useState<Tab>("found");
  const [period, setPeriod] = useState<Period>("all");
  const [found, setFound] = useState<BoardRow[]>([]);
  const [neuter, setNeuter] = useState<BoardRow[]>([]);
  const [me, setMe] = useState<{ found: BoardRow | null; neuter: BoardRow | null }>({ found: null, neuter: null });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/leaderboard?period=${period}`)
      .then(r => r.json())
      .then(d => {
        setFound(d.found ?? []);
        setNeuter(d.neuter ?? []);
        setMe(d.me ?? { found: null, neuter: null });
        setLoading(false);
      });
  }, [period]);

  const board = tab === "found" ? found : neuter;
  const meRow = tab === "found" ? me.found : me.neuter;
  const unit = tab === "found" ? "隻" : "隻";
  const emptyMsg = tab === "found" ? "還沒有動物被確認為 active" : "還沒有已驗證的絕育紀錄";

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 0", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <Trophy size={22} color="var(--ochre)" weight="fill" />
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)" }}>排行榜</h1>
        </div>

        {/* 榜切換 */}
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          {([["found", "發現榜"], ["neuter", "絕育榜"]] as [Tab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setTab(t)}
              style={{ flex: 1, padding: "10px 0", borderRadius: 10, fontSize: 14, fontFamily: "var(--font-heading)", cursor: "pointer", backgroundColor: tab === t ? "var(--moss)" : "var(--paper-raised)", color: tab === t ? "var(--paper)" : "var(--ink-soft)", border: tab === t ? "none" : "1px solid var(--line)" }}>
              {label}
            </button>
          ))}
        </div>

        {/* 本月 / 全部 */}
        <div style={{ display: "flex", gap: 6, marginBottom: 16 }}>
          {([["month", "本月"], ["all", "全部"]] as [Period, string][]).map(([p, label]) => (
            <button key={p} onClick={() => setPeriod(p)}
              style={{ padding: "5px 14px", borderRadius: 999, fontSize: 12, fontFamily: "var(--font-mono)", cursor: "pointer", backgroundColor: period === p ? "var(--ochre)" : "var(--paper-raised)", color: period === p ? "var(--paper)" : "var(--ink-soft)", border: period === p ? "none" : "1px solid var(--line)" }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 榜單 */}
      <div style={{ flex: 1, overflowY: "auto", padding: "0 16px" }}>
        {loading ? (
          <p style={{ textAlign: "center", padding: 40, fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</p>
        ) : board.length === 0 ? (
          <div style={{ textAlign: "center", padding: 48 }}>
            <p style={{ fontSize: 14, color: "var(--ink-soft)" }}>{emptyMsg}</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingBottom: 8 }}>
            {board.map((row, i) => (
              <RankRow key={i} rank={i + 1} row={row} unit={unit} isMe={row.isMe} />
            ))}
          </div>
        )}
      </div>

      {/* 自己固定在底部（若不在前 20） */}
      {meRow && !board.slice(0, 20).some(r => r.isMe) && (
        <div style={{ padding: "8px 16px 4px", borderTop: "1px solid var(--line)", flexShrink: 0 }}>
          <RankRow rank={"—"} row={meRow} unit={unit} isMe />
        </div>
      )}

      <BottomNav />
    </div>
  );
}

function RankRow({ rank, row, unit, isMe }: { rank: number | "—"; row: BoardRow; unit: string; isMe: boolean }) {
  const isTop3 = typeof rank === "number" && rank <= 3;
  const stampColor = rank === 1 ? "var(--persimmon)" : rank === 2 ? "var(--moss)" : rank === 3 ? "var(--ochre)" : "var(--line)";

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", borderRadius: 14, border: `1px solid ${isMe ? "var(--moss)" : "var(--line)"}`, backgroundColor: isMe ? "rgba(47,93,80,0.06)" : "var(--paper-raised)" }}>
      {/* 名次印章 */}
      {isTop3 ? (
        <div style={{ width: 28, height: 28, borderRadius: 999, backgroundColor: stampColor, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <span style={{ fontFamily: "var(--font-heading)", fontSize: 13, color: "var(--paper)" }}>{rank}</span>
        </div>
      ) : (
        <span style={{ width: 28, textAlign: "center", fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink-soft)", flexShrink: 0 }}>{rank}</span>
      )}

      {/* 頭像 */}
      <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: isTop3 ? stampColor : "var(--line)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, opacity: isTop3 ? 0.15 : 1 }}>
        <span style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: isTop3 ? stampColor : "var(--ink-soft)", opacity: isTop3 ? undefined : 1 }}>
          {row.nickname[0]}
        </span>
      </div>

      <span style={{ flex: 1, fontSize: 15, fontFamily: "var(--font-heading)", color: "var(--ink)" }}>
        {row.nickname}{isMe ? " 　（你）" : ""}
      </span>

      <div style={{ textAlign: "right" }}>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 20, color: isTop3 ? stampColor : "var(--ink)", lineHeight: 1 }}>{row.count}</span>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginLeft: 2 }}>{unit}</span>
      </div>
    </div>
  );
}
