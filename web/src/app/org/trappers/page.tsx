"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { WarningCircle, Warehouse, Check, X } from "@phosphor-icons/react";

interface Trapper {
  user_id: string;
  nickname: string | null;
  task_count: number;
  suspended: boolean;
  suspended_reason: string | null;
  safety_ack_at: string | null;
}

function formatDate(ts: string | null): string {
  if (!ts) return "未完成";
  return new Date(ts).toLocaleDateString("zh-TW");
}

export default function OrgTrappersPage() {
  const router = useRouter();
  const [trappers, setTrappers] = useState<Trapper[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/org/trappers")
      .then((r) => {
        if (r.status === 403) { router.replace("/dex"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!d) return;
        setTrappers((d as { trappers: Trapper[] }).trappers ?? []);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [router]);

  async function handleToggleSuspend(trapper: Trapper) {
    if (!trapper.suspended && !expandedId) {
      // Show reason input first
      setExpandedId(trapper.user_id);
      setReason("");
      return;
    }

    setSaving(trapper.user_id);
    try {
      const res = await fetch(`/api/org/trappers/${trapper.user_id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          suspended: !trapper.suspended,
          reason: !trapper.suspended ? reason : undefined,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setActionError((d as { error?: string }).error ?? "操作失敗");
        setSaving(null);
        return;
      }
      setTrappers((prev) =>
        prev.map((t) =>
          t.user_id === trapper.user_id
            ? { ...t, suspended: !t.suspended, suspended_reason: !t.suspended ? reason : null }
            : t
        )
      );
      setExpandedId(null);
      setReason("");
    } catch {
      setActionError("網路錯誤，請再試一次");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 820 }}>
      {/* Header */}
      <div style={{ marginBottom: 24, display: "flex", alignItems: "center", gap: 10 }}>
        <Warehouse size={22} color="var(--ochre)" weight="fill" />
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>
          誘捕員管理
        </h1>
      </div>

      {actionError && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "10px 14px", borderRadius: 8, backgroundColor: "var(--persimmon-tint)", border: "1px solid var(--persimmon)", marginBottom: 12 }}>
          <span style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--persimmon)" }}>{actionError}</span>
          <button onClick={() => setActionError(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--persimmon)", display: "flex", padding: 2 }}><X size={14} /></button>
        </div>
      )}

      {error ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
          <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
        </div>
      ) : loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{
              height: 60, borderRadius: 12,
              border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: 0.5,
            }} />
          ))}
        </div>
      ) : trappers.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "48px 0", textAlign: "center" }}>
          <Warehouse size={40} color="var(--ink-soft)" weight="duotone" />
          <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>目前沒有誘捕員資料</p>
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
            gridTemplateColumns: "1fr 80px 120px 100px 100px",
            padding: "10px 16px",
            borderBottom: "1px solid var(--line)",
            backgroundColor: "var(--paper)",
          }}>
            {["暱稱", "任務數", "安全須知", "狀態", ""].map((h) => (
              <span key={h} style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>{h}</span>
            ))}
          </div>

          {/* Rows */}
          {trappers.map((trapper) => (
            <div key={trapper.user_id} style={{ borderBottom: "1px solid var(--line)" }}>
              <div style={{
                display: "grid",
                gridTemplateColumns: "1fr 80px 120px 100px 100px",
                padding: "12px 16px",
                alignItems: "center",
              }}>
                <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>
                  {trapper.nickname ?? "—"}
                </span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink)" }}>
                  {trapper.task_count}
                </span>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: trapper.safety_ack_at ? "var(--moss)" : "var(--persimmon)" }}>
                  {formatDate(trapper.safety_ack_at)}
                </span>
                <span style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  color: trapper.suspended ? "var(--persimmon)" : "var(--moss)",
                }}>
                  {trapper.suspended ? "已暫停" : "正常"}
                </span>
                <div>
                  {trapper.suspended ? (
                    <button
                      onClick={() => handleToggleSuspend(trapper)}
                      disabled={saving === trapper.user_id}
                      style={{
                        padding: "5px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--moss)",
                        backgroundColor: "transparent",
                        color: "var(--moss)",
                        fontFamily: "var(--font-body)",
                        fontSize: 12,
                        cursor: saving === trapper.user_id ? "not-allowed" : "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <Check size={12} weight="bold" />
                      恢復
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        if (expandedId === trapper.user_id) {
                          setExpandedId(null);
                        } else {
                          setExpandedId(trapper.user_id);
                          setReason("");
                        }
                      }}
                      disabled={saving === trapper.user_id}
                      style={{
                        padding: "5px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--persimmon)",
                        backgroundColor: "transparent",
                        color: "var(--persimmon)",
                        fontFamily: "var(--font-body)",
                        fontSize: 12,
                        cursor: saving === trapper.user_id ? "not-allowed" : "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <X size={12} weight="bold" />
                      暫停
                    </button>
                  )}
                </div>
              </div>

              {/* Inline reason input */}
              {expandedId === trapper.user_id && !trapper.suspended && (
                <div style={{
                  padding: "0 16px 14px",
                  borderTop: "1px solid var(--line)",
                  paddingTop: 12,
                  display: "flex",
                  gap: 8,
                  alignItems: "center",
                }}>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="暫停原因（必填）"
                    maxLength={200}
                    style={{
                      flex: 1,
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--line)",
                      backgroundColor: "var(--paper)",
                      fontSize: 12,
                      color: "var(--ink)",
                      outline: "none",
                      fontFamily: "var(--font-body)",
                    }}
                  />
                  <button
                    onClick={() => handleToggleSuspend(trapper)}
                    disabled={!reason.trim() || saving === trapper.user_id}
                    style={{
                      padding: "8px 16px",
                      borderRadius: 8,
                      border: "none",
                      backgroundColor: !reason.trim() || saving === trapper.user_id ? "var(--line)" : "var(--persimmon)",
                      color: "var(--paper)",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      cursor: !reason.trim() || saving === trapper.user_id ? "not-allowed" : "pointer",
                    }}
                  >
                    確認暫停
                  </button>
                  <button
                    onClick={() => setExpandedId(null)}
                    style={{
                      padding: "8px 12px",
                      borderRadius: 8,
                      border: "1px solid var(--line)",
                      backgroundColor: "transparent",
                      color: "var(--ink-soft)",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      cursor: "pointer",
                    }}
                  >
                    取消
                  </button>
                </div>
              )}

              {/* Show suspension reason */}
              {trapper.suspended && trapper.suspended_reason && (
                <div style={{ padding: "0 16px 10px" }}>
                  <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--persimmon)" }}>
                    原因：{trapper.suspended_reason}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
