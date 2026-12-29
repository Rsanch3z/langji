"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { Medal, Trophy, WarningCircle, HourglassMedium, ArrowCounterClockwise, Star, Seal } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type Board = { nickname: string; count?: number; isMe?: boolean; badges?: string[] }[];
type Tab = "found" | "neuter";
type Period = "all" | "month";
type LoadState = "loading" | "ai_paused" | "error" | "ok";

interface MeRow { nickname: string; count: number; isMe: boolean }

const TW_CITIES = ["台北市","新北市","桃園市","台中市","台南市","高雄市","基隆市","新竹市","新竹縣","苗栗縣","彰化縣","南投縣","雲林縣","嘉義市","嘉義縣","屏東縣","宜蘭縣","花蓮縣","台東縣","澎湖縣","金門縣","連江縣"];

const BADGE_ICON: Record<string, React.ReactNode> = {
  first_found:    <Star size={20} color="var(--ochre)" weight="fill" />,
  found_10:       <Star size={20} color="var(--persimmon)" weight="fill" />,
  first_neutered: <Seal size={20} color="var(--moss)" weight="fill" />,
  neutered_5:     <Seal size={20} color="var(--persimmon)" weight="fill" />,
  released_tracker: <Star size={20} color="var(--ink-soft)" weight="fill" />,
};

export default function LeaderboardPage() {
  const [tab, setTab] = useState<Tab>("found");
  const [period, setPeriod] = useState<Period>("all");
  const [city, setCity] = useState("");
  const [found, setFound] = useState<Board>([]);
  const [neuter, setNeuter] = useState<Board>([]);
  const [me, setMe] = useState<{ found: MeRow | null; neuter: MeRow | null }>({ found: null, neuter: null });
  const [state, setState] = useState<LoadState>("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ period });
    if (city) params.set("city", city);
    fetch(`/api/leaderboard?${params}`)
      .then(r => {
        if (r.status === 503) { if (!cancelled) setState("ai_paused"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(d => {
        if (cancelled || !d) return;
        setFound(d.found ?? []);
        setNeuter(d.neuter ?? []);
        setMe(d.me ?? { found: null, neuter: null });
        setState("ok");
      })
      .catch((e: Error) => { if (!cancelled) { setErrorMsg(e.message); setState("error"); } });
    return () => { cancelled = true; };
  }, [period, city]);

  function load() {
    setState("loading");
    const params = new URLSearchParams({ period });
    if (city) params.set("city", city);
    fetch(`/api/leaderboard?${params}`)
      .then(r => {
        if (r.status === 503) { setState("ai_paused"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(d => {
        if (!d) return;
        setFound(d.found ?? []);
        setNeuter(d.neuter ?? []);
        setMe(d.me ?? { found: null, neuter: null });
        setState("ok");
      })
      .catch((e: Error) => { setErrorMsg(e.message); setState("error"); });
  }

  const board = tab === "found" ? found : neuter;
  const meRow = tab === "found" ? me.found : me.neuter;
  const meInTop = meRow && board.some(r => r.isMe);

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 12px", flexShrink: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Trophy size={22} color="var(--ochre)" weight="fill" />
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", flex: 1 }}>排行榜</h1>
          {/* P6: 縣市篩選 */}
          <select
            value={city}
            onChange={e => setCity(e.target.value)}
            style={{ padding: "6px 8px", fontSize: 12, fontFamily: "var(--font-mono)", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", color: "var(--ink)", cursor: "pointer" }}>
            <option value="">全台</option>
            {TW_CITIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          {/* 本月 / 全部 切換 */}
          <div style={{ display: "flex", borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden" }}>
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
        {/* U3: 骨架 */}
        {state === "loading" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 8 }}>
            {[0, 1, 2, 3].map(i => <div key={i} style={{ height: 64, borderRadius: 14, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: 0.5 }} />)}
          </div>
        )}

        {/* U2: AI 暫停 */}
        {state === "ai_paused" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <HourglassMedium size={40} color="var(--ochre)" weight="regular" />
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>AI 服務暫停中</p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>稍後再試</p>
          </div>
        )}

        {/* U1: 錯誤 */}
        {state === "error" && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <WarningCircle size={40} color="var(--persimmon)" weight="regular" />
            <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>{errorMsg || "發生錯誤"}</p>
            <button onClick={load} style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink)", fontFamily: "var(--font-body)", fontSize: 14, cursor: "pointer" }}>
              <ArrowCounterClockwise size={20} /> 再試一次
            </button>
          </div>
        )}

        {/* 空資料（含大圖示） */}
        {state === "ok" && board.length === 0 && (
          <div style={{ textAlign: "center", padding: 48 }}>
            <Trophy size={40} color="var(--ink-soft)" weight="regular" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginTop: 12 }}>還沒有紀錄</p>
            <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginTop: 8 }}>拍下浪浪開始累積吧！</p>
          </div>
        )}

        {/* 榜單 */}
        {state === "ok" && board.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 8 }}>
            {board.map((row, i) => (
              <BoardRow key={i} row={row} rank={i + 1} tab={tab} isMe={!!row.isMe} />
            ))}

            {meRow && !meInTop && (
              <>
                <div style={{ textAlign: "center", padding: "4px 0", fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>⋯</div>
                <BoardRow row={meRow} rank={-1} tab={tab} isMe />
              </>
            )}
          </div>
        )}
      </div>

      <BottomNav />
    </div>
  );
}

function BoardRow({ row, rank, tab, isMe }: { row: { nickname: string; count?: number; badges?: string[] }; rank: number; tab: Tab; isMe: boolean }) {
  const avatarBg = rank === 1 ? "var(--ochre)" : rank === 2 ? "var(--ink-soft)" : rank === 3 ? "var(--persimmon)" : isMe ? "var(--moss)" : "var(--line)";
  const scoreColor = rank === 1 ? "var(--ochre)" : isMe ? "var(--moss)" : "var(--ink)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 14, border: `1px solid ${isMe ? "var(--moss)" : "var(--line)"}`, backgroundColor: isMe ? "var(--moss-tint)" : "var(--paper-raised)" }}>
      <MedalIcon rank={rank} />
      <div style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: avatarBg, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--paper)" }}>{row.nickname[0]}</span>
      </div>
      <div style={{ flex: 1 }}>
        <span style={{ fontSize: 16, fontFamily: "var(--font-heading)", color: isMe ? "var(--moss)" : "var(--ink)" }}>
          {row.nickname}{isMe ? " (我)" : ""}
        </span>
        {/* P7: 徽章 */}
        {row.badges && row.badges.length > 0 && (
          <div style={{ display: "flex", gap: 4, marginTop: 4 }}>
            {row.badges.map(b => (
              <span key={b} title={b} style={{ display: "flex", alignItems: "center" }}>
                {BADGE_ICON[b] ?? null}
              </span>
            ))}
          </div>
        )}
      </div>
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
  if (rank === -1) return <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--moss)", width: 20, display: "inline-block", textAlign: "center" }}>你</span>;
  const color = rank === 1 ? "var(--ochre)" : rank === 2 ? "var(--ink-soft)" : rank === 3 ? "var(--persimmon)" : "var(--line)";
  if (rank <= 3) return <Medal size={20} color={color} weight="fill" />;
  return <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", width: 20, display: "inline-block", textAlign: "center" }}>{rank}</span>;
}
