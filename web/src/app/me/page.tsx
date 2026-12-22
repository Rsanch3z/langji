"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { UserCircle, Medal } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

interface Profile {
  nickname: string;
  role: string;
  show_on_leaderboard: boolean;
}

interface Stats {
  collections_count: number;
  points_total: number;
  found_count: number;
  neuter_count: number;
}

interface PendingSighting {
  sighting_id: string;
  species: string;
  taken_at: string;
  status: string;
  photo_url: string | null;
}

interface MeData {
  profile: Profile;
  stats: Stats;
  badges: string[];
  pending_sightings: PendingSighting[];
}

const ALL_BADGES: { key: string; label: string }[] = [
  { key: "first_find", label: "首次發現" },
  { key: "find_10", label: "發現 10 隻" },
  { key: "first_neuter", label: "首次絕育" },
  { key: "neuter_5", label: "絕育 5 隻" },
  { key: "neuter_tracker", label: "絕育後追蹤者" },
];

const STATUS_LABEL: Record<string, string> = {
  draft: "草稿",
  pending: "審核中",
};
const STATUS_COLOR: Record<string, string> = {
  draft: "var(--ink-soft)",
  pending: "var(--ochre)",
};

function SkeletonRow({ width }: { width: string }) {
  return (
    <div style={{ height: 14, width, backgroundColor: "var(--line)", borderRadius: 6, opacity: 0.5 }} />
  );
}

function Skeleton() {
  return (
    <div style={{ padding: "24px 16px" }}>
      {/* Avatar */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24 }}>
        <div style={{ width: 72, height: 72, borderRadius: 999, backgroundColor: "var(--line)", opacity: 0.5, marginBottom: 12 }} />
        <SkeletonRow width="120px" />
      </div>
      {/* Stats */}
      <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
        {[0, 1].map(i => (
          <div key={i} style={{ flex: 1, padding: 14, borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
            <div style={{ height: 28, width: "60%", backgroundColor: "var(--line)", borderRadius: 6, opacity: 0.5, marginBottom: 6 }} />
            <div style={{ height: 11, width: "80%", backgroundColor: "var(--line)", borderRadius: 4, opacity: 0.4 }} />
          </div>
        ))}
      </div>
      {/* Badges */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" as const, marginBottom: 24 }}>
        {[0, 1, 2].map(i => (
          <div key={i} style={{ width: 64, height: 64, borderRadius: "var(--radius-card)", backgroundColor: "var(--line)", opacity: 0.4 }} />
        ))}
      </div>
    </div>
  );
}

export default function MePage() {
  const [data, setData] = useState<MeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/me")
      .then(r => r.json())
      .then(d => {
        if (d.error) {
          setError(d.error);
        } else {
          setData(d as MeData);
        }
        setLoading(false);
      })
      .catch(() => {
        setError("載入失敗");
        setLoading(false);
      });
  }, []);

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      backgroundColor: "var(--paper)",
      maxWidth: 390,
      margin: "0 auto",
    }}>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {loading ? (
          <Skeleton />
        ) : error ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", textAlign: "center" }}>
            <p style={{ fontSize: 14, color: "var(--stamp)" }}>{error}</p>
          </div>
        ) : data ? (
          <div style={{ padding: "24px 16px 16px" }}>
            {/* 頭像 + 暱稱 */}
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24 }}>
              <UserCircle size={72} color="var(--ink-soft)" weight="duotone" style={{ marginBottom: 10 }} />
              <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>
                {data.profile.nickname}
              </h1>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginTop: 4 }}>
                {data.profile.role === "admin" ? "管理員" : "玩家"}
              </span>
            </div>

            {/* 統計列 */}
            <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
              <div style={{ flex: 1, padding: "14px 12px", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                <p style={{ fontFamily: "var(--font-mono)", fontSize: 28, color: "var(--moss)", lineHeight: 1, marginBottom: 4 }}>
                  {data.stats.collections_count}
                </p>
                <p style={{ fontFamily: "var(--font-body)", fontSize: 11, color: "var(--ink-soft)" }}>收藏動物</p>
              </div>
              <div style={{ flex: 1, padding: "14px 12px", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                <p style={{ fontFamily: "var(--font-mono)", fontSize: 28, color: "var(--ochre)", lineHeight: 1, marginBottom: 4 }}>
                  {data.stats.points_total}
                </p>
                <p style={{ fontFamily: "var(--font-body)", fontSize: 11, color: "var(--ink-soft)" }}>點數</p>
              </div>
            </div>

            {/* 次要統計 */}
            <div style={{ display: "flex", gap: 12, marginBottom: 28 }}>
              <div style={{ flex: 1, padding: "10px 12px", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                <p style={{ fontFamily: "var(--font-mono)", fontSize: 20, color: "var(--persimmon)", lineHeight: 1, marginBottom: 2 }}>
                  {data.stats.found_count}
                </p>
                <p style={{ fontFamily: "var(--font-body)", fontSize: 10, color: "var(--ink-soft)" }}>發現</p>
              </div>
              <div style={{ flex: 1, padding: "10px 12px", borderRadius: "var(--radius-card)", border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                <p style={{ fontFamily: "var(--font-mono)", fontSize: 20, color: "var(--persimmon)", lineHeight: 1, marginBottom: 2 }}>
                  {data.stats.neuter_count}
                </p>
                <p style={{ fontFamily: "var(--font-body)", fontSize: 10, color: "var(--ink-soft)" }}>絕育</p>
              </div>
            </div>

            {/* 徽章區域 */}
            <div style={{ marginBottom: 28 }}>
              <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)", marginBottom: 12 }}>徽章</h2>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" as const }}>
                {ALL_BADGES.map(badge => {
                  const earned = data.badges.includes(badge.key);
                  return (
                    <div
                      key={badge.key}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: 5,
                        padding: "10px 8px",
                        borderRadius: "var(--radius-card)",
                        border: `1px solid ${earned ? "var(--moss)" : "var(--line)"}`,
                        backgroundColor: earned ? "rgba(47,93,80,0.07)" : "var(--paper-raised)",
                        opacity: earned ? 1 : 0.5,
                        minWidth: 60,
                      }}
                    >
                      <Medal
                        size={22}
                        color={earned ? "var(--moss)" : "var(--line)"}
                        weight={earned ? "fill" : "regular"}
                      />
                      <span style={{
                        fontFamily: "var(--font-body)",
                        fontSize: 10,
                        color: earned ? "var(--ink)" : "var(--ink-soft)",
                        textAlign: "center",
                        lineHeight: 1.3,
                        maxWidth: 56,
                      }}>
                        {badge.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 待確認紀錄 */}
            <div>
              <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)", marginBottom: 12 }}>待確認紀錄</h2>
              {data.pending_sightings.length === 0 ? (
                <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", padding: "16px 0" }}>
                  沒有待確認的目擊紀錄
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {data.pending_sightings.map(s => {
                    const speciesLabel = s.species === "cat" ? "貓" : "狗";
                    const dateStr = new Date(s.taken_at).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" });
                    const statusLabel = STATUS_LABEL[s.status] ?? s.status;
                    const statusColor = STATUS_COLOR[s.status] ?? "var(--ink-soft)";
                    return (
                      <div key={s.sighting_id} style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: 12,
                        borderRadius: "var(--radius-card)",
                        border: "1px solid var(--line)",
                        backgroundColor: "var(--paper-raised)",
                      }}>
                        {/* 縮圖 */}
                        <div style={{ width: 48, height: 48, borderRadius: 8, overflow: "hidden", backgroundColor: "var(--line)", flexShrink: 0 }}>
                          {s.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={s.photo_url} alt="目擊照片" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)" }}>無</span>
                            </div>
                          )}
                        </div>
                        {/* 資訊 */}
                        <div style={{ flex: 1 }}>
                          <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 2 }}>
                            {speciesLabel} · {dateStr}
                          </p>
                          <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: statusColor }}>
                            {statusLabel}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      <BottomNav />
    </div>
  );
}
