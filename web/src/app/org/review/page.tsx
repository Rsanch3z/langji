"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { HourglassMedium, WarningCircle, Check, X, PawPrint } from "@phosphor-icons/react";

interface ReviewCase {
  case_id: string;
  sighting_id: string;
  animal_id: string;
  animal_name: string | null;
  animal_species: "cat" | "dog" | null;
  agree_count: number;
  disagree_count: number;
  new_photo_url: string | null;
  similarity: number | null;
  expires_at: string | null;
  created_at: string;
}

interface HistoricalSighting {
  id: string;
  crop_url: string | null;
  taken_at: string | null;
  similarity: number | null;
}

function simLevel(s: number): "high" | "mid" | "low" {
  if (s >= 0.75) return "high";
  if (s >= 0.5) return "mid";
  return "low";
}

function simLabel(level: "high" | "mid" | "low"): string {
  if (level === "high") return "很像";
  if (level === "mid") return "有點像";
  return "不太像";
}

function simColor(level: "high" | "mid" | "low"): string {
  if (level === "high") return "var(--moss)";
  if (level === "mid") return "var(--ochre)";
  return "var(--ink-soft)";
}

function SkeletonRow() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        padding: "14px 16px",
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
      }}
    >
      <div style={{ width: 60, height: 60, borderRadius: 10, backgroundColor: "var(--line)", opacity: 0.5, flexShrink: 0 }} />
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ height: 14, width: "40%", backgroundColor: "var(--line)", borderRadius: 6, opacity: 0.5 }} />
        <div style={{ height: 11, width: "60%", backgroundColor: "var(--line)", borderRadius: 4, opacity: 0.4 }} />
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ width: 60, height: 32, borderRadius: 8, backgroundColor: "var(--line)", opacity: 0.4 }} />
        <div style={{ width: 60, height: 32, borderRadius: 8, backgroundColor: "var(--line)", opacity: 0.4 }} />
      </div>
    </div>
  );
}

export default function OrgReviewPage() {
  const router = useRouter();
  const [cases, setCases] = useState<ReviewCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ caseId: string; message: string } | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/org/review")
      .then((r) => {
        if (r.status === 403) { router.replace("/dex"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!d) return;
        setCases((d as { cases: ReviewCase[] }).cases ?? []);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [router]);

  async function handleDecision(caseId: string, decision: "pass" | "reject") {
    setActionError(null);
    setDeciding(caseId + decision);
    try {
      const res = await fetch(`/api/org/review/${caseId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setActionError({ caseId, message: (d as { error?: string }).error ?? "操作失敗" });
        setDeciding(null);
        return;
      }
      setCases((prev) => prev.filter((c) => c.case_id !== caseId));
      if (expanded === caseId) setExpanded(null);
    } catch {
      setActionError({ caseId, message: "網路錯誤" });
    } finally {
      setDeciding(null);
    }
  }

  function handleToggleExpand(caseId: string) {
    setExpanded((prev) => (prev === caseId ? null : caseId));
    setActionError(null);
  }

  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 760 }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: 6 }}>
          待裁定
        </h1>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }}>
          escalated 超過 12 小時的比對案件
        </p>
      </div>

      {/* Content */}
      {error ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
          <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
          <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
        </div>
      ) : loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <SkeletonRow />
          <SkeletonRow />
          <SkeletonRow />
        </div>
      ) : cases.length === 0 ? (
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 14,
          padding: "64px 0",
          textAlign: "center",
        }}>
          <HourglassMedium size={44} color="var(--ink-soft)" weight="duotone" />
          <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>
            目前沒有待裁定的案件
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", marginBottom: 4 }}>
            共 {cases.length} 件
          </p>
          {cases.map((c) => (
            <CaseRow
              key={c.case_id}
              reviewCase={c}
              deciding={deciding}
              onDecide={handleDecision}
              expanded={expanded === c.case_id}
              onToggleExpand={handleToggleExpand}
              actionError={actionError?.caseId === c.case_id ? actionError.message : null}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CaseRow({
  reviewCase: c,
  deciding,
  onDecide,
  expanded,
  onToggleExpand,
  actionError,
}: {
  reviewCase: ReviewCase;
  deciding: string | null;
  onDecide: (caseId: string, decision: "pass" | "reject") => void;
  expanded: boolean;
  onToggleExpand: (caseId: string) => void;
  actionError: string | null;
}) {
  const displayName = c.animal_name ?? (c.animal_species === "cat" ? "未命名貓" : c.animal_species === "dog" ? "未命名狗" : "未命名動物");
  const passKey = c.case_id + "pass";
  const rejectKey = c.case_id + "reject";

  const simLvl = c.similarity !== null ? simLevel(c.similarity) : null;

  return (
    <div
      style={{
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        overflow: "hidden",
      }}
    >
      {/* Collapsed row (clickable) */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onToggleExpand(c.case_id)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggleExpand(c.case_id); } }}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "14px 16px",
          cursor: "pointer",
        }}
      >
        {/* Photo thumbnail */}
        <div style={{
          width: 60,
          height: 60,
          borderRadius: 10,
          overflow: "hidden",
          flexShrink: 0,
          backgroundColor: "var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}>
          {c.new_photo_url ? (
            <Image
              src={c.new_photo_url}
              alt={displayName}
              width={60}
              height={60}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
              unoptimized
            />
          ) : (
            <PawPrint size={28} color="var(--ink-soft)" weight="duotone" />
          )}
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 4 }}>
            {displayName}
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <span style={{
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--moss)",
            }}>
              同意 {c.agree_count} 票
            </span>
            <span style={{
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--persimmon)",
            }}>
              不同意 {c.disagree_count} 票
            </span>
            {simLvl && (
              <span style={{
                fontFamily: "var(--font-mono)",
                fontSize: 12,
                color: simColor(simLvl),
              }}>
                {simLabel(simLvl)} {Math.round((c.similarity ?? 0) * 100)}%
              </span>
            )}
          </div>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", marginTop: 3 }}>
            {new Date(c.created_at).toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>

        {/* Expand indicator */}
        <span style={{
          fontFamily: "var(--font-mono)",
          fontSize: 14,
          color: "var(--ink-soft)",
          flexShrink: 0,
          transform: expanded ? "rotate(90deg)" : "none",
          display: "inline-block",
          transition: "transform 0.2s",
        }}>
          ›
        </span>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <ExpandedDetail
          reviewCase={c}
          deciding={deciding}
          onDecide={onDecide}
          actionError={actionError}
          passKey={passKey}
          rejectKey={rejectKey}
        />
      )}
    </div>
  );
}

function ExpandedDetail({
  reviewCase: c,
  deciding,
  onDecide,
  actionError,
  passKey,
  rejectKey,
}: {
  reviewCase: ReviewCase;
  deciding: string | null;
  onDecide: (caseId: string, decision: "pass" | "reject") => void;
  actionError: string | null;
  passKey: string;
  rejectKey: string;
}) {
  const [historicalSightings, setHistoricalSightings] = useState<HistoricalSighting[] | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setFetchError(null);
      try {
        const r = await fetch(`/api/org/animals/${c.animal_id}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d: { sightings: HistoricalSighting[] } = await r.json();
        setHistoricalSightings(d.sightings.slice(0, 3));
      } catch (e) {
        setFetchError((e as Error).message);
      }
    }
    load();
  }, [c.animal_id]);

  const simLvl = c.similarity !== null ? simLevel(c.similarity) : null;

  return (
    <div style={{
      borderTop: "1px solid var(--line)",
      padding: "16px",
    }}>
      {/* Photo comparison */}
      <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        {/* New photo */}
        <div style={{ flex: 1 }}>
          <p style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "var(--ink-soft)",
            marginBottom: 6,
          }}>
            新照片
          </p>
          <div style={{
            borderRadius: 10,
            overflow: "hidden",
            backgroundColor: "var(--line)",
            aspectRatio: "1",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
            {c.new_photo_url ? (
              <Image
                src={c.new_photo_url}
                alt="新照片"
                width={200}
                height={200}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                unoptimized
              />
            ) : (
              <PawPrint size={40} color="var(--ink-soft)" weight="duotone" />
            )}
          </div>
        </div>

        {/* Historical photos */}
        <div style={{ flex: 2 }}>
          <p style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "var(--ink-soft)",
            marginBottom: 6,
          }}>
            歷史照片（已確認）
          </p>
          {fetchError ? (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <WarningCircle size={14} color="var(--persimmon)" weight="duotone" />
              <span style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }}>
                {fetchError}
              </span>
            </div>
          ) : historicalSightings === null ? (
            <div style={{ display: "flex", gap: 8 }}>
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    aspectRatio: "1",
                    borderRadius: 8,
                    backgroundColor: "var(--line)",
                    opacity: 0.4,
                  }}
                />
              ))}
            </div>
          ) : historicalSightings.length === 0 ? (
            <div style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              height: 80,
            }}>
              <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }}>
                尚無已確認照片
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8 }}>
              {historicalSightings.map((s) => (
                <div
                  key={s.id}
                  style={{
                    flex: 1,
                    aspectRatio: "1",
                    borderRadius: 8,
                    overflow: "hidden",
                    backgroundColor: "var(--line)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {s.crop_url ? (
                    <Image
                      src={s.crop_url}
                      alt="歷史照片"
                      width={120}
                      height={120}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      unoptimized
                    />
                  ) : (
                    <PawPrint size={22} color="var(--ink-soft)" weight="duotone" />
                  )}
                </div>
              ))}
              {/* Fill empty slots */}
              {Array.from({ length: Math.max(0, 3 - historicalSightings.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  style={{
                    flex: 1,
                    aspectRatio: "1",
                    borderRadius: 8,
                    backgroundColor: "var(--line)",
                    opacity: 0.2,
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Similarity badge + action buttons */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
        {/* Similarity badge */}
        <div>
          {simLvl ? (
            <span style={{
              display: "inline-block",
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: simColor(simLvl),
              backgroundColor: "var(--paper)",
              border: `1px solid ${simColor(simLvl)}`,
              borderRadius: 6,
              padding: "3px 8px",
            }}>
              {simLabel(simLvl)} · {Math.round((c.similarity ?? 0) * 100)}%
            </span>
          ) : (
            <span style={{
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--ink-soft)",
            }}>
              相似度不明
            </span>
          )}
        </div>

        {/* Decision buttons */}
        <div style={{ display: "flex", gap: 8, flexShrink: 0 }}>
          <button
            onClick={() => onDecide(c.case_id, "pass")}
            disabled={deciding !== null}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "7px 14px",
              borderRadius: 8,
              border: "none",
              backgroundColor: deciding === passKey ? "var(--line)" : "var(--moss)",
              color: "var(--paper)",
              fontFamily: "var(--font-body)",
              fontSize: 12,
              cursor: deciding !== null ? "not-allowed" : "pointer",
              opacity: deciding !== null && deciding !== passKey ? 0.5 : 1,
            }}
          >
            <Check size={14} weight="bold" />
            通過
          </button>
          <button
            onClick={() => onDecide(c.case_id, "reject")}
            disabled={deciding !== null}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 5,
              padding: "7px 14px",
              borderRadius: 8,
              border: "none",
              backgroundColor: deciding === rejectKey ? "var(--line)" : "var(--persimmon)",
              color: "var(--paper)",
              fontFamily: "var(--font-body)",
              fontSize: 12,
              cursor: deciding !== null ? "not-allowed" : "pointer",
              opacity: deciding !== null && deciding !== rejectKey ? 0.5 : 1,
            }}
          >
            <X size={14} weight="bold" />
            否決
          </button>
        </div>
      </div>

      {/* Inline action error */}
      {actionError && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 10 }}>
          <WarningCircle size={14} color="var(--persimmon)" weight="duotone" />
          <span style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--persimmon)" }}>
            {actionError}
          </span>
        </div>
      )}
    </div>
  );
}
