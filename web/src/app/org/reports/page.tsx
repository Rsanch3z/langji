"use client";

export const dynamic = "force-dynamic";

import { ChartBar, DownloadSimple, SealCheck, WarningCircle } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

interface ReportData {
  total_animals: number;
  neutered: number;
  neutered_pct: number;
  unknown_count: number;
  monthly: { month: string; trap_count: number; neutered_count: number }[];
}

interface StatsData {
  total: number;
  cats: number;
  dogs: number;
  neutered: number;
  possibly_intact: number;
  unknown: number;
  ear_notch_left: number;
  ear_notch_right: number;
  ear_notch_none: number;
  ear_notch_unclear: number;
  pending_sightings: number;
}

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div
      style={{
        padding: "18px 20px",
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        display: "flex",
        flexDirection: "column",
        gap: 4,
        minWidth: 0,
      }}
    >
      <span
        style={{
          fontFamily: "var(--font-body)",
          fontSize: 12,
          color: "var(--ink-soft)",
          letterSpacing: "0.03em",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: "var(--font-heading)",
          fontSize: 28,
          color: "var(--ink)",
          lineHeight: 1.1,
        }}
      >
        {value}
      </span>
      {sub && (
        <span
          style={{
            fontFamily: "var(--font-body)",
            fontSize: 12,
            color: "var(--moss)",
          }}
        >
          {sub}
        </span>
      )}
    </div>
  );
}

interface BarItem {
  label: string;
  count: number;
  color: string;
}

function BarChart({ items, max }: { items: BarItem[]; max: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {items.map((item) => {
        const pct = max > 0 ? (item.count / max) * 100 : 0;
        return (
          <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span
              style={{
                fontFamily: "var(--font-body)",
                fontSize: 13,
                color: "var(--ink-soft)",
                width: 64,
                flexShrink: 0,
                textAlign: "right",
              }}
            >
              {item.label}
            </span>
            <div
              style={{
                flex: 1,
                height: 18,
                backgroundColor: "var(--paper)",
                borderRadius: 4,
                overflow: "hidden",
                border: "1px solid var(--line)",
              }}
            >
              <div
                style={{
                  width: `${pct}%`,
                  height: "100%",
                  backgroundColor: item.color,
                  borderRadius: 4,
                  transition: "width 0.4s ease",
                }}
              />
            </div>
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 13,
                color: "var(--ink)",
                width: 36,
                flexShrink: 0,
                textAlign: "right",
              }}
            >
              {item.count}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export default function OrgReportsPage() {
  const [stats, setStats] = useState<StatsData | null>(null);
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        const [statsRes, reportRes] = await Promise.all([
          fetch("/api/org/stats"),
          fetch("/api/org/reports"),
        ]);
        if (!statsRes.ok || !reportRes.ok) {
          throw new Error("無法載入報表資料");
        }
        const [statsData, reportData] = await Promise.all([
          statsRes.json() as Promise<StatsData>,
          reportRes.json() as Promise<ReportData>,
        ]);
        setStats(statsData);
        setReport(reportData);
      } catch (e) {
        setError(e instanceof Error ? e.message : "載入失敗");
      } finally {
        setLoading(false);
      }
    }
    void fetchData();
  }, []);

  const earNotchItems: BarItem[] = stats
    ? [
        { label: "左耳", count: stats.ear_notch_left, color: "var(--moss)" },
        { label: "右耳", count: stats.ear_notch_right, color: "var(--ochre)" },
        { label: "無剪耳", count: stats.ear_notch_none, color: "var(--ink-soft)" },
        { label: "不明", count: stats.ear_notch_unclear, color: "var(--persimmon)" },
      ]
    : [];

  const earNotchMax = earNotchItems.reduce((acc, i) => Math.max(acc, i.count), 1);

  return (
    <div style={{ padding: "28px 28px 64px", maxWidth: 760 }}>
      {/* Header */}
      <div
        style={{
          marginBottom: 28,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <ChartBar size={22} color="var(--ochre)" weight="fill" />
          <h1
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: 22,
              color: "var(--ink)",
            }}
          >
            TNR 報表
          </h1>
        </div>
        <button
          onClick={() => window.open("/api/org/export?type=animals")}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            padding: "9px 18px",
            borderRadius: 10,
            border: "1px solid var(--line)",
            backgroundColor: "var(--paper-raised)",
            color: "var(--ink)",
            fontFamily: "var(--font-body)",
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          <DownloadSimple size={15} />
          匯出 CSV
        </button>
      </div>

      {error && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "14px 16px",
            borderRadius: 10,
            border: "1px solid var(--persimmon)",
            backgroundColor: "var(--paper-raised)",
            marginBottom: 20,
          }}
        >
          <WarningCircle size={18} color="var(--persimmon)" weight="fill" />
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontSize: 13,
              color: "var(--persimmon)",
            }}
          >
            {error}
          </span>
        </div>
      )}

      {loading && (
        <p
          style={{
            fontFamily: "var(--font-body)",
            fontSize: 14,
            color: "var(--ink-soft)",
          }}
        >
          載入中…
        </p>
      )}

      {!loading && stats && report && (
        <>
          {/* TNR progress stats */}
          <section style={{ marginBottom: 32 }}>
            <h2
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: 15,
                color: "var(--ink-soft)",
                marginBottom: 14,
                textTransform: "uppercase",
                letterSpacing: "0.07em",
              }}
            >
              絕育進度
            </h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
                gap: 12,
              }}
            >
              <StatCard label="登錄動物總數" value={stats.total} />
              <StatCard label="貓" value={stats.cats} />
              <StatCard label="狗" value={stats.dogs} />
              <StatCard
                label="已確認絕育"
                value={stats.neutered}
                sub={`${report.neutered_pct}% 完成率`}
              />
              <StatCard
                label="狀態未知"
                value={report.unknown_count}
              />
            </div>
            <p
              style={{
                fontFamily: "var(--font-body)",
                fontSize: 12,
                color: "var(--ink-soft)",
                marginTop: 10,
              }}
            >
              完成率以已確認絕育／（已確認絕育＋已確認未絕育）計算，不含狀態未知，只代表有紀錄的動物，非全族群比例。
            </p>
          </section>

          {/* Ear notch distribution chart */}
          <section
            style={{
              marginBottom: 32,
              padding: "20px 20px",
              borderRadius: 12,
              border: "1px solid var(--line)",
              backgroundColor: "var(--paper-raised)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                marginBottom: 16,
              }}
            >
              <SealCheck size={16} color="var(--moss)" weight="fill" />
              <h2
                style={{
                  fontFamily: "var(--font-heading)",
                  fontSize: 15,
                  color: "var(--ink)",
                }}
              >
                剪耳分布
              </h2>
            </div>
            <BarChart items={earNotchItems} max={earNotchMax} />
          </section>

          {/* Monthly neutering table */}
          <section>
            <h2
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: 15,
                color: "var(--ink-soft)",
                marginBottom: 14,
                textTransform: "uppercase",
                letterSpacing: "0.07em",
              }}
            >
              按月絕育統計（近 12 個月）
            </h2>
            <div
              style={{
                borderRadius: 12,
                border: "1px solid var(--line)",
                overflow: "hidden",
              }}
            >
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontFamily: "var(--font-body)",
                  fontSize: 13,
                }}
              >
                <thead>
                  <tr
                    style={{
                      backgroundColor: "var(--paper)",
                      borderBottom: "1px solid var(--line)",
                    }}
                  >
                    <th
                      style={{
                        padding: "10px 16px",
                        textAlign: "left",
                        color: "var(--ink-soft)",
                        fontWeight: 600,
                      }}
                    >
                      月份
                    </th>
                    <th
                      style={{
                        padding: "10px 16px",
                        textAlign: "right",
                        color: "var(--ink-soft)",
                        fontWeight: 600,
                      }}
                    >
                      已驗證誘捕任務
                    </th>
                    <th
                      style={{
                        padding: "10px 16px",
                        textAlign: "right",
                        color: "var(--ink-soft)",
                        fontWeight: 600,
                      }}
                    >
                      完成絕育數
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.monthly.map((row, idx) => (
                    <tr
                      key={row.month}
                      style={{
                        borderBottom:
                          idx < report.monthly.length - 1
                            ? "1px solid var(--line)"
                            : undefined,
                        backgroundColor:
                          idx % 2 === 0 ? "var(--paper-raised)" : "var(--paper)",
                      }}
                    >
                      <td
                        style={{
                          padding: "10px 16px",
                          color: "var(--ink)",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {row.month}
                      </td>
                      <td
                        style={{
                          padding: "10px 16px",
                          textAlign: "right",
                          color: "var(--ink)",
                        }}
                      >
                        {row.trap_count}
                      </td>
                      <td
                        style={{
                          padding: "10px 16px",
                          textAlign: "right",
                          color: row.neutered_count > 0 ? "var(--moss)" : "var(--ink-soft)",
                          fontWeight: row.neutered_count > 0 ? 600 : 400,
                        }}
                      >
                        {row.neutered_count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
