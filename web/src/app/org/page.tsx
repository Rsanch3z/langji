"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Buildings, WarningCircle } from "@phosphor-icons/react";

interface OrgStats {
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

function OrgTopNav() {
  const path = usePathname();
  const links = [
    { href: "/org", label: "概覽" },
    { href: "/org/animals", label: "動物管理" },
  ];
  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: 0,
      padding: "0 16px",
      borderBottom: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      flexShrink: 0,
    }}>
      {links.map(({ href, label }) => {
        const active = path === href;
        return (
          <Link
            key={href}
            href={href}
            prefetch
            style={{
              padding: "14px 16px",
              fontFamily: "var(--font-body)",
              fontSize: 14,
              color: active ? "var(--ochre)" : "var(--ink-soft)",
              textDecoration: "none",
              borderBottom: active ? "2px solid var(--ochre)" : "2px solid transparent",
              marginBottom: -1,
            }}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}

function StatCard({ value, label, color }: { value: string | number; label: string; color?: string }) {
  return (
    <div style={{
      flex: 1,
      minWidth: 0,
      padding: "14px 12px",
      borderRadius: 12,
      border: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      textAlign: "center",
    }}>
      <p style={{
        fontFamily: "var(--font-mono)",
        fontSize: 26,
        color: color ?? "var(--ochre)",
        lineHeight: 1,
        marginBottom: 4,
      }}>
        {value}
      </p>
      <p style={{
        fontFamily: "var(--font-body)",
        fontSize: 11,
        color: "var(--ink-soft)",
        lineHeight: 1.3,
      }}>
        {label}
      </p>
    </div>
  );
}

function SkeletonCard() {
  return (
    <div style={{
      flex: 1,
      minWidth: 0,
      padding: "14px 12px",
      borderRadius: 12,
      border: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      textAlign: "center",
    }}>
      <div style={{ height: 26, width: "50%", backgroundColor: "var(--line)", borderRadius: 6, opacity: 0.5, margin: "0 auto 6px" }} />
      <div style={{ height: 11, width: "70%", backgroundColor: "var(--line)", borderRadius: 4, opacity: 0.4, margin: "0 auto" }} />
    </div>
  );
}

function EarNotchBar({ left, right, none, unclear }: { left: number; right: number; none: number; unclear: number }) {
  const total = left + right + none + unclear;
  if (total === 0) {
    return <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>尚無資料</p>;
  }

  const pct = (n: number) => total > 0 ? Math.round(n / total * 100) : 0;

  const rows = [
    { label: "左耳剪", value: left, color: "var(--ochre)" },
    { label: "右耳剪", value: right, color: "var(--moss)" },
    { label: "未剪耳", value: none, color: "var(--persimmon)" },
    { label: "不明", value: unclear, color: "var(--ink-soft)" },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {rows.map(({ label, value, color }) => (
        <div key={label} style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 60, flexShrink: 0 }}>
            <span style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }}>{label}</span>
          </div>
          <div style={{ flex: 1, height: 8, borderRadius: 999, backgroundColor: "var(--line)", overflow: "hidden" }}>
            <div style={{
              height: "100%",
              width: `${pct(value)}%`,
              backgroundColor: color,
              borderRadius: 999,
              transition: "width 0.4s var(--ease-out)",
            }} />
          </div>
          <div style={{ width: 48, textAlign: "right", flexShrink: 0 }}>
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink)" }}>
              {value}
              <span style={{ fontSize: 10, color: "var(--ink-soft)", marginLeft: 2 }}>({pct(value)}%)</span>
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function OrgPage() {
  const router = useRouter();
  const [stats, setStats] = useState<OrgStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/org/stats")
      .then((r) => {
        if (r.status === 403) {
          router.replace("/dex");
          return null;
        }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!d) return;
        setStats(d as OrgStats);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [router]);

  const neuterRate = stats && stats.total > 0
    ? Math.round(stats.neutered / stats.total * 100)
    : 0;

  return (
    <div style={{
      height: "100dvh",
      display: "flex",
      flexDirection: "column",
      backgroundColor: "var(--paper)",
    }}>
      {/* Header */}
      <div style={{
        padding: "20px 16px 12px",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        gap: 10,
      }}>
        <div style={{
          width: 36,
          height: 36,
          borderRadius: 10,
          backgroundColor: "var(--ochre)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}>
          <Buildings size={20} color="var(--paper)" weight="fill" />
        </div>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>
          機構後台
        </h1>
      </div>

      {/* Top Nav */}
      <OrgTopNav />

      {/* Content */}
      <div style={{ flex: 1, overflowY: "auto", padding: "16px 16px 32px" }}>
        {error ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
          </div>
        ) : (
          <>
            {/* Stats grid row 1 */}
            <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
              {loading ? (
                <>
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </>
              ) : (
                <>
                  <StatCard value={stats?.total ?? 0} label="動物總數" color="var(--ochre)" />
                  <StatCard value={stats?.cats ?? 0} label="貓" color="var(--ink)" />
                  <StatCard value={stats?.dogs ?? 0} label="狗" color="var(--ink)" />
                </>
              )}
            </div>

            {/* Stats grid row 2 */}
            <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
              {loading ? (
                <>
                  <SkeletonCard />
                  <SkeletonCard />
                  <SkeletonCard />
                </>
              ) : (
                <>
                  <StatCard value={stats?.neutered ?? 0} label="已確認絕育" color="var(--moss)" />
                  <StatCard value={`${neuterRate}%`} label="絕育率" color="var(--moss)" />
                  <StatCard value={stats?.pending_sightings ?? 0} label="待審目擊" color="var(--persimmon)" />
                </>
              )}
            </div>

            {/* TNR Ear Notch Breakdown */}
            <div style={{
              borderRadius: 12,
              border: "1px solid var(--line)",
              backgroundColor: "var(--paper-raised)",
              padding: "16px",
              marginBottom: 20,
            }}>
              <h2 style={{
                fontFamily: "var(--font-heading)",
                fontSize: 15,
                color: "var(--ink)",
                marginBottom: 14,
              }}>
                耳剪標記分布（TNR）
              </h2>
              {loading ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[0, 1, 2, 3].map(i => (
                    <div key={i} style={{ height: 8, borderRadius: 999, backgroundColor: "var(--line)", opacity: 0.4 }} />
                  ))}
                </div>
              ) : (
                <EarNotchBar
                  left={stats?.ear_notch_left ?? 0}
                  right={stats?.ear_notch_right ?? 0}
                  none={stats?.ear_notch_none ?? 0}
                  unclear={stats?.ear_notch_unclear ?? 0}
                />
              )}
            </div>

            {/* Quick links */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Link
                href="/org/animals"
                prefetch
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "14px 16px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  backgroundColor: "var(--paper-raised)",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>
                  動物管理
                </span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ochre)" }}>→</span>
              </Link>
              <Link
                href="/org/sightings"
                prefetch
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "14px 16px",
                  borderRadius: 12,
                  border: "1px solid var(--line)",
                  backgroundColor: "var(--paper-raised)",
                  textDecoration: "none",
                }}
              >
                <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>
                  目擊審核
                </span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ochre)" }}>→</span>
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
