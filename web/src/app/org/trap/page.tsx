"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WarningCircle, Scissors } from "@phosphor-icons/react";

interface TrapTask {
  task_id: string;
  animal_id: string | null;
  animal_name: string | null;
  trapper_nickname: string | null;
  status: string;
  set_at: string | null;
  last_check_at: string | null;
  is_overdue: boolean;
}

interface OrgStats {
  pending_sightings: number;
}

const STATUS_LABEL: Record<string, string> = {
  planned: "規劃中",
  set: "籠已設置",
  captured: "已誘捕",
  in_clinic: "送診中",
  post_op: "術後",
};

const STATUS_COLOR: Record<string, string> = {
  planned: "var(--ink-soft)",
  set: "var(--ochre)",
  captured: "var(--moss)",
  in_clinic: "var(--persimmon)",
  post_op: "var(--stamp)",
};

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status] ?? "var(--ink-soft)";
  const label = STATUS_LABEL[status] ?? status;
  return (
    <span style={{
      display: "inline-block",
      padding: "2px 8px",
      borderRadius: 999,
      fontSize: 11,
      fontFamily: "var(--font-mono)",
      backgroundColor: color + "22",
      color,
      border: `1px solid ${color}44`,
    }}>
      {label}
    </span>
  );
}

function StatBox({ value, label, color }: { value: number; label: string; color?: string }) {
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

function formatCheckTime(ts: string | null): string {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function OrgTrapPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<TrapTask[]>([]);
  const [stats, setStats] = useState<OrgStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("/api/org/trap-tasks").then((r) => {
        if (r.status === 403) { router.replace("/dex"); return null; }
        if (!r.ok) throw new Error(`trap-tasks HTTP ${r.status}`);
        return r.json();
      }),
      fetch("/api/org/stats").then((r) => {
        if (!r.ok) return null;
        return r.json();
      }),
    ])
      .then(([tasksData, statsData]) => {
        if (tasksData) setTasks((tasksData as { tasks: TrapTask[] }).tasks ?? []);
        if (statsData) setStats(statsData as OrgStats);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [router]);

  const inProgress = tasks.filter((t) => ["planned", "set"].includes(t.status)).length;
  const pendingVerify = tasks.filter((t) => ["captured", "in_clinic", "post_op"].includes(t.status)).length;
  const overdue = tasks.filter((t) => t.is_overdue).length;

  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 900 }}>
      {/* Header */}
      <div style={{ marginBottom: 24, display: "flex", alignItems: "center", gap: 10 }}>
        <Scissors size={22} color="var(--ochre)" weight="fill" />
        <div>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)" }}>
            誘捕任務
          </h1>
        </div>
      </div>

      {error ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
          <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
        </div>
      ) : loading ? (
        <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{
              flex: 1, padding: "14px 12px", borderRadius: 12,
              border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)",
              height: 72, opacity: 0.5,
            }} />
          ))}
        </div>
      ) : (
        <>
          {/* Stats row */}
          <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
            <StatBox value={inProgress} label="進行中" color="var(--ochre)" />
            <StatBox value={pendingVerify} label="待驗證" color="var(--moss)" />
            <StatBox value={overdue} label="逾期看守" color="var(--persimmon)" />
          </div>

          {/* Tasks table */}
          {tasks.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "48px 0", textAlign: "center" }}>
              <Scissors size={40} color="var(--ink-soft)" weight="duotone" />
              <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>目前沒有進行中的誘捕任務</p>
            </div>
          ) : (
            <div style={{
              borderRadius: 12,
              border: "1px solid var(--line)",
              backgroundColor: "var(--paper-raised)",
              overflow: "hidden",
            }}>
              {/* Table header */}
              <div style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 100px 140px 40px",
                gap: 0,
                padding: "10px 16px",
                borderBottom: "1px solid var(--line)",
                backgroundColor: "var(--paper)",
              }}>
                {["動物", "誘捕員", "狀態", "最後看守", ""].map((h) => (
                  <span key={h} style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>{h}</span>
                ))}
              </div>

              {/* Table rows */}
              {tasks.map((task) => (
                <div
                  key={task.task_id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr 100px 140px 40px",
                    gap: 0,
                    padding: "12px 16px",
                    borderBottom: "1px solid var(--line)",
                    alignItems: "center",
                  }}
                >
                  <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>
                    {task.animal_name ?? "未命名"}
                  </span>
                  <span style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)" }}>
                    {task.trapper_nickname ?? "—"}
                  </span>
                  <StatusBadge status={task.status} />
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>
                    {formatCheckTime(task.last_check_at)}
                  </span>
                  <div style={{ display: "flex", justifyContent: "center" }}>
                    {task.is_overdue && (
                      <WarningCircle size={18} color="var(--ochre)" weight="fill" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {stats && (
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginTop: 16 }}>
              目前待審目擊：{stats.pending_sightings} 筆
            </p>
          )}
        </>
      )}
    </div>
  );
}
