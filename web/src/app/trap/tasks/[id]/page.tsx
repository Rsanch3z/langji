"use client";

export const dynamic = "force-dynamic";

import { useEffect, useCallback, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  CaretLeft, Package, Stethoscope, ArrowCounterClockwise,
  PawPrint, SealCheck, HourglassMedium, X,
  Cpu, Timer
} from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

type TaskStatus = "planned" | "set" | "trapped" | "at_vet" | "chip_found" | "neutered" | "already_neutered" | "vet_declined" | "released" | "cancelled";

interface TrapEvent {
  id: number;
  from_status: string | null;
  to_status: string;
  photo_url: string | null;
  lat: number | null;
  lng: number | null;
  note: string | null;
  created_at: string;
}

interface TrapTask {
  id: string;
  status: TaskStatus;
  verification: string;
  set_lat: number | null;
  set_lng: number | null;
  set_at: string | null;
  chip_result: string | null;
  vet_outcome: string | null;
  release_lat: number | null;
  release_lng: number | null;
  released_at: string | null;
  created_at: string;
  animal_id: string | null;
}

interface AnimalInfo {
  id: string;
  species: string;
  name: string | null;
}

const STATUS_STEPS: { status: TaskStatus; label: string; icon: React.ReactNode }[] = [
  { status: "planned", label: "建立任務", icon: <Package size={16} /> },
  { status: "set", label: "放置籠子", icon: <Package size={16} weight="fill" /> },
  { status: "trapped", label: "誘捕成功", icon: <PawPrint size={16} weight="fill" /> },
  { status: "at_vet", label: "送醫", icon: <Stethoscope size={16} /> },
  { status: "neutered", label: "完成絕育", icon: <SealCheck size={16} weight="fill" /> },
  { status: "released", label: "放回原地", icon: <ArrowCounterClockwise size={16} weight="fill" /> },
];

const STATUS_LABEL: Record<string, string> = {
  planned: "計劃中",
  set: "籠子已放置",
  trapped: "誘捕成功",
  at_vet: "送醫中",
  chip_found: "發現晶片",
  neutered: "已絕育",
  already_neutered: "已確認絕育",
  vet_declined: "醫生拒絕手術",
  released: "已放回",
  cancelled: "已取消",
};

const NEXT_ACTION: Record<string, { label: string; to: TaskStatus }> = {
  planned: { label: "記錄放籠位置", to: "set" },
  set: { label: "回報誘捕成功", to: "trapped" },
  trapped: { label: "回報已送醫", to: "at_vet" },
  at_vet: { label: "上傳絕育結果", to: "neutered" },
  neutered: { label: "回報已放回", to: "released" },
  already_neutered: { label: "回報已放回", to: "released" },
  chip_found: { label: "回報已放回", to: "released" },
};

function getStepState(step: TaskStatus, current: TaskStatus): "done" | "current" | "future" | "na" {
  const orderedSteps: TaskStatus[] = ["planned", "set", "trapped", "at_vet", "neutered", "released"];
  const stepIdx = orderedSteps.indexOf(step);
  const currIdx = orderedSteps.indexOf(current);

  if (current === "cancelled") return "na";
  if (stepIdx < 0) return "na";
  if (stepIdx < currIdx) return "done";
  if (stepIdx === currIdx) return "current";
  return "future";
}

export default function TrapTaskPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [task, setTask] = useState<TrapTask | null>(null);
  const [animal, setAnimal] = useState<AnimalInfo | null>(null);
  const [events, setEvents] = useState<TrapEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [advError, setAdvError] = useState<string | null>(null);

  const loadTask = useCallback(async () => {
    try {
      const res = await fetch(`/api/trap/tasks/${id}`);
      if (!res.ok) { setLoading(false); return; }
      const d = await res.json();
      setTask(d.task);
      setAnimal(d.animal ?? null);
      setEvents(d.events ?? []);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { loadTask(); }, [loadTask]);

  async function advance(to: TaskStatus) {
    if (advancing) return;
    setAdvancing(true);
    setAdvError(null);
    try {
      const res = await fetch(`/api/trap/tasks/${id}/advance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to_status: to }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error ?? "操作失敗");
      }
      await loadTask();
    } catch (e) {
      setAdvError(e instanceof Error ? e.message : "發生錯誤");
    } finally {
      setAdvancing(false);
    }
  }

  async function cancel() {
    if (!confirm("確定要取消此任務？")) return;
    await advance("cancelled" as TaskStatus);
  }

  if (loading) {
    return (
      <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink-soft)" }}>載入中…</p>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (!task) {
    return (
      <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--persimmon)" }}>找不到任務</p>
        </div>
        <BottomNav />
      </div>
    );
  }

  const isTerminal = task.status === "released" || task.status === "cancelled";
  const nextAction = NEXT_ACTION[task.status];

  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
      {/* Header */}
      <div style={{ padding: "16px 16px 0", flexShrink: 0, display: "flex", alignItems: "center", gap: 12, borderBottom: "1px solid var(--line)", paddingBottom: 16 }}>
        <button onClick={() => router.back()} style={{ background: "none", border: "none", cursor: "pointer", padding: 4, display: "flex", alignItems: "center" }} aria-label="返回">
          <CaretLeft size={22} color="var(--ink)" />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 18, color: "var(--ink)", marginBottom: 2 }}>
            {animal ? `${animal.species === "dog" ? "狗" : "貓"} ${animal.name ?? ""}` : "區域誘捕"}
          </h1>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
            {STATUS_LABEL[task.status] ?? task.status}
          </p>
        </div>
        {/* Verification badge */}
        {task.verification === "verified" && (
          <SealCheck size={22} color="var(--moss)" weight="fill" />
        )}
        {task.verification === "pending" && (
          <HourglassMedium size={22} color="var(--ochre)" weight="fill" />
        )}
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: "20px 16px 24px" }}>

        {/* 警告：看守提醒 */}
        {task.status === "set" && (
          <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--ochre)", backgroundColor: "rgba(195,152,70,0.07)", marginBottom: 20, display: "flex", gap: 10 }}>
            <Timer size={16} color="var(--ochre)" weight="fill" style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.6, margin: 0 }}>
              籠子已放置，請每 60 分鐘回來查看。超過 6 小時未回報將標示為可能無人看守。
            </p>
          </div>
        )}

        {/* 垂直進度軸 */}
        <div style={{ marginBottom: 24 }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)", marginBottom: 16 }}>任務進度</h2>
          <div style={{ position: "relative", paddingLeft: 32 }}>
            {/* vertical line */}
            <div style={{ position: "absolute", left: 10, top: 8, bottom: 8, width: 2, backgroundColor: "var(--line)" }} />

            {STATUS_STEPS.map((step, i) => {
              const state = getStepState(step.status, task.status);
              const dotColor = state === "done" ? "var(--moss)" : state === "current" ? "var(--persimmon)" : "var(--line)";
              const textColor = state === "future" ? "var(--ink-soft)" : "var(--ink)";
              const event = events.find(e => e.to_status === step.status);

              return (
                <div key={step.status} style={{ position: "relative", marginBottom: i < STATUS_STEPS.length - 1 ? 20 : 0 }}>
                  {/* dot */}
                  <div style={{
                    position: "absolute",
                    left: -32,
                    top: 2,
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    backgroundColor: state === "done" || state === "current" ? dotColor : "var(--paper)",
                    border: `2px solid ${dotColor}`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: state === "done" || state === "current" ? "var(--paper)" : dotColor,
                    zIndex: 1,
                  }}>
                    {state === "done" && <span style={{ fontSize: 11, fontFamily: "var(--font-heading)" }}>✓</span>}
                    {state === "current" && <div style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: "var(--paper)" }} />}
                  </div>

                  <div>
                    <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: textColor, marginBottom: event ? 2 : 0 }}>
                      {step.label}
                    </p>
                    {event && (
                      <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>
                        {new Date(event.created_at).toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        {event.note ? ` · ${event.note}` : ""}
                      </p>
                    )}
                    {event?.photo_url && (
                      <img src={event.photo_url} alt="事件照片" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, marginTop: 6, border: "1px solid var(--line)" }} />
                    )}
                  </div>
                </div>
              );
            })}

            {/* cancelled marker */}
            {task.status === "cancelled" && (
              <div style={{ position: "relative", marginTop: 16 }}>
                <div style={{ position: "absolute", left: -32, top: 2, width: 20, height: 20, borderRadius: 999, backgroundColor: "var(--persimmon)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1 }}>
                  <X size={12} color="var(--paper)" weight="bold" />
                </div>
                <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--persimmon)" }}>已取消</p>
              </div>
            )}
          </div>
        </div>

        {/* 特殊狀態說明 */}
        {task.status === "chip_found" && (
          <div style={{ padding: "14px 16px", borderRadius: 12, border: "1px solid var(--moss)", backgroundColor: "rgba(47,93,80,0.06)", marginBottom: 20, display: "flex", gap: 10 }}>
            <Cpu size={16} color="var(--moss)" weight="fill" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 4 }}>發現晶片</p>
              <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.65 }}>
                此動物有晶片，可能是走失的家庭寵物。請聯絡動保處（1959），並將動物留在獸醫院等候認領。
              </p>
            </div>
          </div>
        )}

        {task.verification === "pending" && (
          <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--ochre)", backgroundColor: "rgba(195,152,70,0.07)", marginBottom: 20, display: "flex", gap: 10 }}>
            <HourglassMedium size={16} color="var(--ochre)" weight="fill" style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 13, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.6, margin: 0 }}>
              絕育結果待機構驗證，驗證後會計入排行榜。
            </p>
          </div>
        )}

        {task.verification === "verified" && (
          <div style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid var(--moss)", backgroundColor: "rgba(47,93,80,0.06)", marginBottom: 20, display: "flex", gap: 10 }}>
            <SealCheck size={16} color="var(--moss)" weight="fill" style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 13, color: "var(--moss)", fontFamily: "var(--font-mono)", lineHeight: 1.6, margin: 0 }}>
              絕育已驗證，已計入排行榜
            </p>
          </div>
        )}

        {advError && (
          <p style={{ color: "var(--persimmon)", fontSize: 13, fontFamily: "var(--font-mono)", marginBottom: 12 }}>{advError}</p>
        )}

        {/* 下一步操作 */}
        {!isTerminal && nextAction && (
          <button
            onClick={() => advance(nextAction.to)}
            disabled={advancing}
            style={{ width: "100%", padding: "14px 0", borderRadius: 12, border: "none", cursor: advancing ? "not-allowed" : "pointer", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 15, marginBottom: 12, opacity: advancing ? 0.6 : 1 }}
          >
            {advancing ? "處理中…" : nextAction.label}
          </button>
        )}

        {!isTerminal && (
          <button
            onClick={cancel}
            disabled={advancing}
            style={{ width: "100%", padding: "12px 0", borderRadius: 12, border: "1px solid var(--line)", cursor: advancing ? "not-allowed" : "pointer", backgroundColor: "transparent", color: "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 14 }}
          >
            取消任務
          </button>
        )}
      </div>

      <BottomNav />
    </div>
  );
}
