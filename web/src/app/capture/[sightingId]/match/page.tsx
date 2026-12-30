"use client";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import { CaretLeft, MapPin, HourglassMedium, Cat, Dog } from "@phosphor-icons/react";

import { CONFLICT_LABEL } from "@/lib/match-penalties";

interface Candidate {
  animal_id: string;
  rank: number;
  similarity: number;
  adj_similarity: number;
  nearby: boolean;
  conflicts: string[];
  species: "cat" | "dog";
  name: string | null;
  coat_color: string | null;
  coat_pattern: string | null;
  photo_url: string | null;
}

type PageState = "selecting" | "pending";

function simLevel(s: number) {
  if (s >= 0.75) return "high";
  if (s >= 0.5) return "mid";
  return "low";
}
function simColor(level: string) {
  if (level === "high") return "var(--moss)";
  if (level === "mid") return "var(--ochre)";
  return "var(--ink-soft)";
}
const SIM_LABEL: Record<string, string> = { high: "很像", mid: "有點像", low: "不太像" };

export default function MatchPage() {
  const router = useRouter();
  const { sightingId } = useParams<{ sightingId: string }>();
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [myPhotoUrl, setMyPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageState, setPageState] = useState<PageState>("selecting");
  const [submitting, setSubmitting] = useState(false);
  const [matchError, setMatchError] = useState("");

  useEffect(() => {
    fetch(`/api/sightings/${sightingId}/candidates`)
      .then(r => r.json())
      .then(d => {
        setCandidates(d.candidates ?? []);
        setMyPhotoUrl(d.my_photo_url ?? null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [sightingId]);

  async function handleSelect(animalId: string) {
    setSubmitting(true);
    setMatchError("");
    const res = await fetch(`/api/sightings/${sightingId}/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ animal_id: animalId }),
    });
    setSubmitting(false);
    if (res.ok) {
      setPageState("pending");
    } else {
      const d = await res.json().catch(() => ({}));
      setMatchError((d as { error?: string }).error ?? "送出失敗，請再試一次");
    }
  }

  if (loading) return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <p style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>載入候選中…</p>
    </div>
  );

  if (pageState === "pending") {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px", textAlign: "center" }}>
        <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--ochre)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 24 }}>
          <HourglassMedium size={28} color="var(--paper)" weight="bold" />
        </div>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", marginBottom: 12 }}>審核中</h2>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7, maxWidth: 280 }}>
          已送出給已收藏這隻動物的使用者審核。<br />
          審核通過後你就能正式收藏牠了。
        </p>
        <p style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginTop: 12 }}>12 小時內未完成將轉交管理員</p>
        <button onClick={() => router.push("/capture")}
          style={{ marginTop: 32, padding: "13px 32px", borderRadius: 10, border: "none", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 15, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
          繼續拍照
        </button>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)" }}>
      <div style={{ maxWidth: 390, margin: "0 auto", padding: "0 16px 48px" }}>
        {/* Header */}
        <div style={{ padding: "16px 0 8px", display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => router.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }} aria-label="返回">
            <CaretLeft size={22} color="var(--ink)" />
          </button>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>選擇最像的個體</h1>
        </div>

        {/* My photo */}
        {myPhotoUrl && (
          <div style={{ marginBottom: 16 }}>
            <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", marginBottom: 6 }}>你拍的照片</p>
            <div style={{ width: 72, height: 72, borderRadius: 10, overflow: "hidden", border: "2px solid var(--persimmon)" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={myPhotoUrl} alt="你的照片" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            </div>
          </div>
        )}

        {/* Step indicator */}
        <div style={{ display: "flex", borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden", marginBottom: 16 }}>
          <div style={{ flex: 1, padding: "10px 0", backgroundColor: "var(--persimmon)", textAlign: "center" as const }}>
            <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--paper)", fontWeight: 700 }}>① 選擇個體</p>
          </div>
          <div style={{ flex: 1, padding: "10px 0", textAlign: "center" as const, backgroundColor: "var(--paper-raised)" }}>
            <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>② 收藏者審核</p>
          </div>
        </div>

        {/* Candidates */}
        <div style={{ display: "flex", flexDirection: "column" as const, gap: 10 }}>
          {candidates.map(c => {
            // 使用降分後的分數決定視覺等級
            const displaySim = c.adj_similarity ?? c.similarity;
            const level = simLevel(displaySim);
            const color = simColor(level);
            const speciesLabel = c.species === "cat" ? "貓" : "狗";
            const nameDisplay = speciesLabel; // SPEC §5.3：候選不顯示名字

            return (
              <div key={c.animal_id} style={{ borderRadius: 14, border: `1px solid ${level === "high" ? "var(--moss)" : "var(--line)"}`, backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 14px 10px" }}>
                  {/* Animal photo or placeholder */}
                  <div style={{ width: 56, height: 56, borderRadius: 10, overflow: "hidden", backgroundColor: "var(--line)", flexShrink: 0 }}>
                    {c.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={c.photo_url} alt={nameDisplay} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--paper-raised)" }}>
                        {c.species === "cat"
                          ? <Cat size={28} color="var(--ink-soft)" weight="duotone" />
                          : <Dog size={28} color="var(--ink-soft)" weight="duotone" />}
                      </div>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)", marginBottom: 2 }}>{nameDisplay}</p>
                    {c.coat_color && (
                      <p style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                        {c.coat_color}{c.coat_pattern ? `・${c.coat_pattern}` : ""}
                      </p>
                    )}
                    <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 4 }}>
                      <MapPin size={9} color={c.nearby ? "var(--moss)" : "var(--ink-soft)"} />
                      <span style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: c.nearby ? "var(--moss)" : "var(--ink-soft)" }}>
                        {c.nearby ? "附近曾出現" : "不常在這附近出現"}
                      </span>
                    </div>
                    {/* 衝突提示（TASK §5） */}
                    {c.conflicts?.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                        {c.conflicts.map(cf => (
                          <span key={cf} style={{ fontSize: 9, fontFamily: "var(--font-mono)", color: "var(--persimmon)", backgroundColor: "rgba(var(--persimmon-rgb,220,80,60),0.08)", padding: "2px 6px", borderRadius: 4, border: "1px solid rgba(var(--persimmon-rgb,220,80,60),0.25)" }}>
                            {CONFLICT_LABEL[cf] ?? cf}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Similarity bars */}
                  <div style={{ display: "flex", flexDirection: "column" as const, alignItems: "center", gap: 4, flexShrink: 0 }}>
                    <div style={{ display: "flex", gap: 3, alignItems: "flex-end" }}>
                      {[1, 2, 3].map(i => {
                        const filled = level === "high" ? 3 : level === "mid" ? 2 : 1;
                        return <div key={i} style={{ width: 6, borderRadius: 2, height: 8 + i * 5, backgroundColor: i <= filled ? color : "var(--line)" }} />;
                      })}
                    </div>
                    <span style={{ fontSize: 9, fontFamily: "var(--font-mono)", color }}>{SIM_LABEL[level]}</span>
                  </div>

                  <button onClick={() => handleSelect(c.animal_id)} disabled={submitting}
                    style={{ minWidth: 60, minHeight: 44, borderRadius: 10, padding: "0 12px", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--moss)", color: "var(--paper)", border: "none", cursor: submitting ? "not-allowed" : "pointer", fontFamily: "var(--font-heading)", fontSize: 13, flexShrink: 0 }}>
                    就是牠
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {matchError && (
          <p style={{ marginTop: 8, fontSize: 13, color: "var(--persimmon)", padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--persimmon)" }}>{matchError}</p>
        )}

        <button onClick={() => router.push(`/capture/${sightingId}/new`)}
          style={{ width: "100%", marginTop: 12, padding: "13px 0", borderRadius: 10, border: "1px solid var(--line)", color: "var(--ink-soft)", backgroundColor: "var(--paper-raised)", fontSize: 14, cursor: "pointer", fontFamily: "var(--font-body)", minHeight: 44 }}>
          都不是，這是新的個體
        </button>
      </div>
    </div>
  );
}
