"use client";

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState } from "react";
import { UserCircle, Medal, PencilSimple, Check, X } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

interface Profile {
  nickname: string;
  role: string;
  show_on_leaderboard: boolean;
  avatar_url: string | null;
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
  const [editing, setEditing] = useState(false);
  const [editNickname, setEditNickname] = useState("");
  const [editAvatar, setEditAvatar] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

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

  function startEdit() {
    setEditNickname(data?.profile.nickname ?? "");
    setEditAvatar(null);
    setEditAvatarPreview(null);
    setEditing(true);
  }

  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditAvatar(file);
    setEditAvatarPreview(URL.createObjectURL(file));
  }

  async function saveProfile() {
    if (!editNickname.trim()) return;
    setSaving(true);
    const form = new FormData();
    form.append("nickname", editNickname.trim());
    if (editAvatar) form.append("avatar", editAvatar);
    const res = await fetch("/api/me", { method: "PATCH", body: form });
    if (res.ok) {
      setData(prev => prev ? {
        ...prev,
        profile: {
          ...prev.profile,
          nickname: editNickname.trim(),
          avatar_url: editAvatarPreview ?? prev.profile.avatar_url,
        },
      } : prev);
      setEditing(false);
    }
    setSaving(false);
  }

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
            {editing ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24, gap: 12 }}>
                {/* 頭像編輯 */}
                <button onClick={() => avatarInputRef.current?.click()}
                  style={{ width: 80, height: 80, borderRadius: 999, overflow: "hidden", border: "2px dashed var(--moss)", backgroundColor: "var(--paper-raised)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {editAvatarPreview || data.profile.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={editAvatarPreview ?? data.profile.avatar_url!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <UserCircle size={48} color="var(--ink-soft)" weight="duotone" />
                  )}
                </button>
                <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarFile} style={{ display: "none" }} />
                <p style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>點頭像更換照片</p>

                {/* 暱稱輸入 */}
                <input
                  value={editNickname}
                  onChange={e => setEditNickname(e.target.value)}
                  maxLength={20}
                  placeholder="暱稱（最多 20 字）"
                  style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid var(--moss)", backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", outline: "none", boxSizing: "border-box", textAlign: "center", fontFamily: "var(--font-heading)" }}
                />

                {/* 儲存 / 取消 */}
                <div style={{ display: "flex", gap: 10, width: "100%" }}>
                  <button onClick={() => setEditing(false)}
                    style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink-soft)", fontSize: 14, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                    <X size={14} /> 取消
                  </button>
                  <button onClick={saveProfile} disabled={saving || !editNickname.trim()}
                    style={{ flex: 1, padding: "10px 0", borderRadius: 10, border: "none", backgroundColor: saving ? "var(--line)" : "var(--moss)", color: "var(--paper)", fontSize: 14, cursor: saving ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}>
                    <Check size={14} /> {saving ? "儲存中…" : "儲存"}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24 }}>
                {/* 頭像 */}
                <div style={{ width: 72, height: 72, borderRadius: 999, overflow: "hidden", marginBottom: 10 }}>
                  {data.profile.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={data.profile.avatar_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <UserCircle size={72} color="var(--ink-soft)" weight="duotone" />
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>
                    {data.profile.nickname}
                  </h1>
                  <button onClick={startEdit}
                    style={{ padding: 6, borderRadius: 8, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", cursor: "pointer", display: "flex", alignItems: "center" }}
                    aria-label="編輯個人資料">
                    <PencilSimple size={14} color="var(--ink-soft)" />
                  </button>
                </div>
                <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginTop: 4 }}>
                  {data.profile.role === "admin" ? "管理員" : "玩家"}
                </span>
              </div>
            )}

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
