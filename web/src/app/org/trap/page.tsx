"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WarningCircle, Package, SealCheck } from "@phosphor-icons/react";

interface TrapTask {
  task_id: string;
  animal_id: string | null;
  animal_name: string | null;
  trapper_nickname: string | null;
  status: string;
  verification: string;
  vet_outcome: string | null;
  set_at: string | null;
  last_check_at: string | null;
  is_overdue: boolean;
}

const STATUS_LABEL: Record<string, string> = {
  planned: "規劃中",
  set: "籠已設置",
  trapped: "已誘捕",
  at_vet: "送醫中",
  neutered: "已絕育",
  already_neutered: "原已絕育",
  chip_found: "有晶片",
  vet_declined: "不宜手術",
  released: "已放回",
  cancelled: "已取消",
};

const STATUS_COLOR: Record<string, string> = {
  planned: "var(--ink-soft)",
  set: "var(--ochre)",
  trapped: "var(--moss)",
  at_vet: "var(--persimmon)",
  neutered: "var(--moss)",
  already_neutered: "var(--moss)",
  chip_found: "var(--ochre)",
  vet_declined: "var(--persimmon)",
  released: "var(--ink-soft)",
};

// U5: 使用設計 token 的 tint 變數，避免 var() + hex 拼接
const STATUS_BG: Record<string, string> = {
  set: "var(--ochre-tint)",
  trapped: "var(--moss-tint)",
  at_vet: "var(--persimmon-tint)",
  neutered: "var(--moss-tint)",
  already_neutered: "var(--moss-tint)",
  chip_found: "var(--ochre-tint)",
  vet_declined: "var(--persimmon-tint)",
};

function StatusBadge({ status }: { status: string }) {
  const color = STATUS_COLOR[status] ?? "var(--ink-soft)";
  const bg = STATUS_BG[status] ?? "var(--paper-raised)";
  return (
    <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 12, fontFamily: "var(--font-mono)", backgroundColor: bg, color, border: `1px solid ${color}` }}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function StatBox({ value, label, color }: { value: number; label: string; color?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0, padding: "14px 12px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
      <p style={{ fontFamily: "var(--font-mono)", fontSize: 24, color: color ?? "var(--ochre)", lineHeight: 1, marginBottom: 4 }}>{value}</p>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.3 }}>{label}</p>
    </div>
  );
}

function formatTime(ts: string | null): string {
  if (!ts) return "—";
  return new Date(ts).toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export default function OrgTrapPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<TrapTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState<string | null>(null);

  const loadTasks = () => {
    fetch("/api/org/trap-tasks")
      .then(r => {
        if (r.status === 403) { router.replace("/dex"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(d => { if (d) setTasks((d as { tasks: TrapTask[] }).tasks ?? []); setLoading(false); })
      .catch((e: Error) => { setError(e.message); setLoading(false); });
  };

  useEffect(loadTasks, [router]);

  const handleVerify = async (taskId: string, action: "verify" | "reject") => {
    setVerifying(taskId);
    await fetch("/api/org/trap-tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task_id: taskId, action }),
    });
    setVerifying(null);
    loadTasks();
  };

  const inProgress = tasks.filter(t => ["planned", "set", "trapped", "at_vet"].includes(t.status)).length;
  const pendingVerify = tasks.filter(t => t.verification === "pending" && t.vet_outcome).length;
  const overdue = tasks.filter(t => t.is_overdue).length;

  const activeTasks = tasks.filter(t => !["released", "cancelled"].includes(t.status) || t.verification === "pending");

  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 900 }}>
      <div style={{ marginBottom: 24, display: "flex", alignItems: "center", gap: 10 }}>
        <Package size={22} color="var(--ochre)" weight="fill" />
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>誘捕任務</h1>
      </div>

      {error ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
          <WarningCircle size={40} color="var(--persimmon)" weight="regular" />
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
        </div>
      ) : loading ? (
        <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
          {[0, 1, 2].map(i => <div key={i} style={{ flex: 1, padding: "14px 12px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", height: 72, opacity: 0.5 }} />)}
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 10, marginBottom: 24 }}>
            <StatBox value={inProgress} label="進行中" color="var(--ochre)" />
            <StatBox value={pendingVerify} label="待驗證" color="var(--moss)" />
            <StatBox value={overdue} label="逾期看守" color="var(--persimmon)" />
          </div>

          {activeTasks.length === 0 ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "48px 0", textAlign: "center" }}>
              <Package size={40} color="var(--ink-soft)" weight="regular" />
              <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>目前沒有進行中的誘捕任務</p>
            </div>
          ) : (
            <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 110px 130px 1fr", padding: "10px 16px", borderBottom: "1px solid var(--line)", backgroundColor: "var(--paper)" }}>
                {["動物", "誘捕員", "狀態", "最後看守", "操作"].map(h => (
                  <span key={h} style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>{h}</span>
                ))}
              </div>

              {activeTasks.map(task => (
                <div key={task.task_id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 110px 130px 1fr", padding: "12px 16px", borderBottom: "1px solid var(--line)", alignItems: "center" }}>
                  <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>
                    {task.animal_name ?? "未命名"}
                    {task.is_overdue && <WarningCircle size={20} color="var(--ochre)" weight="fill" style={{ marginLeft: 4 }} />}
                  </span>
                  <span style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }}>{task.trapper_nickname ?? "—"}</span>
                  <StatusBadge status={task.status} />
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>{formatTime(task.last_check_at)}</span>
                  <div style={{ display: "flex", gap: 6 }}>
                    {task.verification === "pending" && task.vet_outcome && (
                      <>
                        <button
                          disabled={verifying === task.task_id}
                          onClick={() => handleVerify(task.task_id, "verify")}
                          style={{ display: "flex", alignItems: "center", gap: 4, padding: "4px 10px", borderRadius: 8, border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontSize: 12, fontFamily: "var(--font-heading)", cursor: "pointer", opacity: verifying === task.task_id ? 0.5 : 1 }}>
                          <SealCheck size={20} weight="fill" /> 驗證
                        </button>
                        <button
                          disabled={verifying === task.task_id}
                          onClick={() => handleVerify(task.task_id, "reject")}
                          style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid var(--persimmon)", backgroundColor: "transparent", color: "var(--persimmon)", fontSize: 12, fontFamily: "var(--font-heading)", cursor: "pointer", opacity: verifying === task.task_id ? 0.5 : 1 }}>
                          拒絕
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
