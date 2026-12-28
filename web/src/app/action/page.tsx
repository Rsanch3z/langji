"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { WarningCircle, PawPrint, UsersThree } from "@phosphor-icons/react";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import { VoteCard, type VoteCase } from "@/components/VoteCard";
import { cachedFetch, invalidateCache } from "@/lib/page-cache";

type BoardRow = { nickname: string; count: number; isMe: boolean };
type LeaderTab = "found" | "neuter";
type Period = "month" | "all";
type MainTab = "board" | "trap" | "votes";

interface TrapTask {
  id: string;
  animal_id: string | null;
  status: string;
  created_at: string;
}
interface TrapStatus {
  registered: boolean;
  safety_ack_at: string | null;
  active_tasks: TrapTask[];
}

export default function ActionPage() {
  const [mainTab, setMainTab] = useState<MainTab>("board");
  const [leaderTab, setLeaderTab] = useState<LeaderTab>("found");
  const [period, setPeriod] = useState<Period>("all");
  const [found, setFound] = useState<BoardRow[]>([]);
  const [neuter, setNeuter] = useState<BoardRow[]>([]);
  const [me, setMe] = useState<{ found: BoardRow | null; neuter: BoardRow | null }>({ found: null, neuter: null });
  const [loading, setLoading] = useState(true);
  const [trapStatus, setTrapStatus] = useState<TrapStatus | undefined>(undefined);
  const [votes, setVotes] = useState<VoteCase[]>([]);
  const [votesLoading, setVotesLoading] = useState(false);

  // Pre-fetch both leaderboard periods on mount
  useEffect(() => {
    Promise.all([
      cachedFetch<{ found: BoardRow[]; neuter: BoardRow[]; me: { found: BoardRow | null; neuter: BoardRow | null } }>("/api/leaderboard?period=all"),
      cachedFetch<{ found: BoardRow[]; neuter: BoardRow[]; me: { found: BoardRow | null; neuter: BoardRow | null } }>("/api/leaderboard?period=month"),
    ]).then(([allData]) => {
      setFound(allData.found ?? []);
      setNeuter(allData.neuter ?? []);
      setMe(allData.me ?? { found: null, neuter: null });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  // Switch period from cache (already prefetched)
  useEffect(() => {
    if (!loading) {
      cachedFetch<{ found: BoardRow[]; neuter: BoardRow[]; me: { found: BoardRow | null; neuter: BoardRow | null } }>(`/api/leaderboard?period=${period}`)
        .then(d => {
          setFound(d.found ?? []);
          setNeuter(d.neuter ?? []);
          setMe(d.me ?? { found: null, neuter: null });
        });
    }
  }, [period, loading]);

  // Load trap status when user switches to trap tab
  useEffect(() => {
    if (mainTab === "trap" && trapStatus === undefined) {
      cachedFetch<TrapStatus>("/api/trap/status")
        .then(d => setTrapStatus(d))
        .catch(() => setTrapStatus({ registered: false, safety_ack_at: null, active_tasks: [] }));
    }
  }, [mainTab, trapStatus]);

  // Load votes when user switches to votes tab
  useEffect(() => {
    if (mainTab !== "votes") return;
    async function load() {
      setVotesLoading(true);
      try {
        const d = await cachedFetch<{ cases?: VoteCase[] }>("/api/votes");
        setVotes(d.cases ?? []);
      } catch {
        // keep empty
      } finally {
        setVotesLoading(false);
      }
    }
    load();
  }, [mainTab]);

  const board = leaderTab === "found" ? found : neuter;
  const meRow = leaderTab === "found" ? me.found : me.neuter;
  const unit = "隻";
  const emptyMsg = leaderTab === "found" ? "還沒有動物被確認為 active" : "還沒有已驗證的絕育紀錄";

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
      {/* Header */}
      <div style={{ padding: "20px 16px 0", flexShrink: 0 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)", marginBottom: 14 }}>行動</h1>

        {/* 主頁籤：排行榜 | 投票 | 誘捕行動 */}
        <div style={{ display: "flex", borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden", marginBottom: 0 }}>
          {([["board", "排行榜"], ["votes", "投票"], ["trap", "誘捕行動"]] as [MainTab, string][]).map(([t, label]) => (
            <button key={t} onClick={() => setMainTab(t)}
              style={{ flex: 1, padding: "11px 0", fontSize: 13, fontFamily: "var(--font-heading)", border: "none", cursor: "pointer", backgroundColor: mainTab === t ? "var(--persimmon)" : "var(--paper-raised)", color: mainTab === t ? "var(--paper)" : "var(--ink-soft)" }}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── 排行榜 ── */}
      {mainTab === "board" && (
        <>
          <div style={{ padding: "12px 16px 0", flexShrink: 0 }}>
            {/* 榜切換 */}
            <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
              {([["found", "發現榜"], ["neuter", "絕育榜"]] as [LeaderTab, string][]).map(([t, label]) => (
                <button key={t} onClick={() => setLeaderTab(t)}
                  style={{ flex: 1, padding: "9px 0", borderRadius: 10, fontSize: 13, fontFamily: "var(--font-heading)", cursor: "pointer", backgroundColor: leaderTab === t ? "var(--moss)" : "var(--paper-raised)", color: leaderTab === t ? "var(--paper)" : "var(--ink-soft)", border: leaderTab === t ? "none" : "1px solid var(--line)" }}>
                  {label}
                </button>
              ))}
            </div>
            {/* 本月 / 全部 */}
            <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
              {([["month", "本月"], ["all", "全部"]] as [Period, string][]).map(([p, label]) => (
                <button key={p} onClick={() => setPeriod(p)}
                  style={{ padding: "5px 14px", borderRadius: 999, fontSize: 12, fontFamily: "var(--font-mono)", cursor: "pointer", backgroundColor: period === p ? "var(--ochre)" : "var(--paper-raised)", color: period === p ? "var(--paper)" : "var(--ink-soft)", border: period === p ? "none" : "1px solid var(--line)" }}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "0 16px" }}>
            {loading ? (
              <p style={{ textAlign: "center", padding: 40, fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</p>
            ) : board.length === 0 ? (
              <div style={{ textAlign: "center", padding: 48 }}>
                <p style={{ fontSize: 14, color: "var(--ink-soft)" }}>{emptyMsg}</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingBottom: 24 }}>
                {board.map((row, i) => (
                  <RankRow key={i} rank={i + 1} row={row} unit={unit} isMe={row.isMe} />
                ))}
              </div>
            )}
          </div>

          {meRow && !board.slice(0, 20).some(r => r.isMe) && (
            <div style={{ padding: "8px 16px 4px", borderTop: "1px solid var(--line)", flexShrink: 0 }}>
              <RankRow rank={"—"} row={meRow} unit={unit} isMe />
            </div>
          )}
        </>
      )}

      {/* ── 投票 ── */}
      {mainTab === "votes" && (
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 24px" }}>
          {votesLoading ? (
            <p style={{ textAlign: "center", padding: 40, fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</p>
          ) : votes.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", textAlign: "center" }}>
              <UsersThree size={48} color="var(--ink-soft)" weight="duotone" style={{ marginBottom: 20, opacity: 0.5 }} />
              <p style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 8 }}>沒有等待投票的項目</p>
              <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.7 }}>收藏更多動物，就能幫忙審核牠們的新目擊照片</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {votes.map(c => (
                <VoteCard key={c.case_id} c={c} onVote={async (caseId, agree) => {
                  await fetch(`/api/votes/${caseId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agree }) });
                  invalidateCache("/api/votes");
                  setVotes(prev => prev.filter(v => v.case_id !== caseId));
                }} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── 誘捕行動 ── */}
      {mainTab === "trap" && (
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 24px" }}>
          {trapStatus === undefined ? (
            <p style={{ textAlign: "center", padding: 40, fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>載入中…</p>
          ) : (
            <>
              {/* 安全確認狀態 */}
              {!trapStatus?.registered ? (
                <div style={{ padding: "20px 16px", borderRadius: 14, border: "1px solid var(--ochre)", backgroundColor: "rgba(195,152,70,0.07)", marginBottom: 16 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <WarningCircle size={18} color="var(--ochre)" weight="fill" />
                    <span style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>尚未登記為誘捕員</span>
                  </div>
                  <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.6, marginBottom: 14 }}>
                    參與誘捕行動需先完成安全須知確認，確保貓狗與誘捕員雙方的安全。
                  </p>
                  <Link href="/trap/register" style={{ display: "inline-block", padding: "10px 20px", borderRadius: 10, backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 14, fontFamily: "var(--font-heading)", textDecoration: "none" }}>
                    完成安全確認 →
                  </Link>
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px", borderRadius: 10, border: "1px solid var(--moss)", backgroundColor: "rgba(47,93,80,0.06)", marginBottom: 16 }}>
                  <PawPrint size={16} color="var(--moss)" weight="fill" />
                  <span style={{ fontSize: 13, color: "var(--moss)", fontFamily: "var(--font-mono)" }}>已登記為誘捕員</span>
                </div>
              )}

              {/* 我的進行中任務 */}
              <div style={{ marginBottom: 20 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
                  <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>我的誘捕任務</h2>
                  {trapStatus?.registered && (
                    <Link href="/trap/new" style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--persimmon)", fontFamily: "var(--font-heading)", textDecoration: "none" }}>
                      + 新增任務
                    </Link>
                  )}
                </div>
                {(trapStatus?.active_tasks ?? []).length === 0 ? (
                  <div style={{ padding: "24px 0", textAlign: "center" }}>
                    <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>
                      {trapStatus?.registered ? "目前沒有進行中的誘捕任務" : "登記後即可建立任務"}
                    </p>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {(trapStatus?.active_tasks ?? []).map(task => (
                      <Link key={task.id} href={`/trap/tasks/${task.id}`}
                        style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 14px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textDecoration: "none" }}>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 2 }}>
                            {task.animal_id ? "目標動物誘捕" : "無目標誘捕"}
                          </p>
                          <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>
                            {task.status} · {new Date(task.created_at).toLocaleDateString("zh-TW")}
                          </p>
                        </div>
                        ›
                      </Link>
                    ))}
                  </div>
                )}
              </div>

              {/* 說明 */}
              <div style={{ padding: "16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
                <h3 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 8 }}>什麼是誘捕行動？</h3>
                <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.7 }}>
                  誘捕（Trap）是 TNR（Trap-Neuter-Return）流浪動物絕育計畫的第一步。<br />
                  你可以在地圖上標記你發現的流浪貓狗，借用籠具，安排送往合作獸醫院進行絕育，再原地釋放。
                  絕育後動物會被剪耳做記號，之後目擊時就能確認牠已完成 TNR。
                </p>
              </div>
            </>
          )}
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
