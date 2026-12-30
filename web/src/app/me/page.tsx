"use client";

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { UserCircle, Medal, Check, X, Scissors } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";
import { cachedFetch, invalidateCache } from "@/lib/page-cache";
import { createClient } from "@/lib/supabase";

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
  { key: "first_find",      label: "首次發現" },
  { key: "find_10",         label: "發現 10 隻" },
  { key: "first_neuter",    label: "首次絕育" },
  { key: "neuter_5",        label: "絕育 5 隻" },
  { key: "neuter_tracker",  label: "絕育後追蹤者" },
];
const STATUS_LABEL: Record<string, string> = { draft: "草稿", pending: "審核中" };
const STATUS_COLOR: Record<string, string> = { draft: "var(--ink-soft)", pending: "var(--ochre)" };

// ─── Avatar Crop Modal ───────────────────────────────────────────────────────

const CROP_SIZE = 280;    // visible crop frame (px, on screen)
const OUTPUT_PX = 400;    // output canvas size

interface CropModalProps {
  src: string;
  onCancel: () => void;
  onConfirm: (blob: Blob, preview: string) => void;
}

function CropModal({ src, onCancel, onConfirm }: CropModalProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ w: 0, h: 0 });
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [scale, setScale] = useState(1);
  const drag = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const pinch = useRef<{ dist: number; scale: number } | null>(null);

  // Centre image once loaded
  const handleLoad = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const initScale = Math.max(CROP_SIZE / nw, CROP_SIZE / nh);
    const displayW = nw * initScale, displayH = nh * initScale;
    setNaturalSize({ w: nw, h: nh });
    setScale(initScale);
    setOffset({ x: (CROP_SIZE - displayW) / 2, y: (CROP_SIZE - displayH) / 2 });
    setLoaded(true);
  }, []);

  function clampOffset(ox: number, oy: number, s: number) {
    if (naturalSize.w === 0) return { x: ox, y: oy };
    const dw = naturalSize.w * s;
    const dh = naturalSize.h * s;
    return {
      x: Math.min(0, Math.max(CROP_SIZE - dw, ox)),
      y: Math.min(0, Math.max(CROP_SIZE - dh, oy)),
    };
  }

  // Mouse drag
  function onMouseDown(e: React.MouseEvent) {
    drag.current = { startX: e.clientX, startY: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onMouseMove(e: React.MouseEvent) {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.startX;
    const dy = e.clientY - drag.current.startY;
    setOffset(clampOffset(drag.current.ox + dx, drag.current.oy + dy, scale));
  }
  function onMouseUp() { drag.current = null; }

  // Touch drag + pinch
  function onTouchStart(e: React.TouchEvent) {
    if (e.touches.length === 1) {
      drag.current = { startX: e.touches[0].clientX, startY: e.touches[0].clientY, ox: offset.x, oy: offset.y };
    } else if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinch.current = { dist: Math.hypot(dx, dy), scale };
      drag.current = null;
    }
  }
  function onTouchMove(e: React.TouchEvent) {
    e.preventDefault();
    if (e.touches.length === 1 && drag.current) {
      const dx = e.touches[0].clientX - drag.current.startX;
      const dy = e.touches[0].clientY - drag.current.startY;
      setOffset(clampOffset(drag.current.ox + dx, drag.current.oy + dy, scale));
    } else if (e.touches.length === 2 && pinch.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const newDist = Math.hypot(dx, dy);
      const newScale = Math.max(0.5, Math.min(5, pinch.current.scale * newDist / pinch.current.dist));
      setScale(newScale);
      setOffset(prev => clampOffset(prev.x, prev.y, newScale));
    }
  }
  function onTouchEnd() { drag.current = null; pinch.current = null; }

  function zoomBy(delta: number) {
    setScale(prev => {
      const s = Math.max(0.5, Math.min(5, prev + delta));
      setOffset(o => clampOffset(o.x, o.y, s));
      return s;
    });
  }

  function handleConfirm() {
    const img = imgRef.current;
    if (!img) return;
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_PX;
    canvas.height = OUTPUT_PX;
    const ctx = canvas.getContext("2d")!;

    // Circular clip
    ctx.beginPath();
    ctx.arc(OUTPUT_PX / 2, OUTPUT_PX / 2, OUTPUT_PX / 2, 0, Math.PI * 2);
    ctx.clip();

    // Map: what's visible in CROP_SIZE×CROP_SIZE → OUTPUT_PX×OUTPUT_PX
    const srcX = -offset.x / scale;
    const srcY = -offset.y / scale;
    const srcW = CROP_SIZE / scale;
    const srcH = CROP_SIZE / scale;
    ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, OUTPUT_PX, OUTPUT_PX);

    canvas.toBlob(blob => {
      if (!blob) return;
      onConfirm(blob, canvas.toDataURL("image/jpeg", 0.9));
    }, "image/jpeg", 0.9);
  }

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 200, backgroundColor: "var(--overlay)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      <p style={{ color: "var(--on-overlay-soft)", fontSize: 12, fontFamily: "var(--font-body)", marginBottom: 16 }}>
        拖曳移動・雙指縮放
      </p>

      {/* Crop frame */}
      <div style={{ position: "relative", width: CROP_SIZE, height: CROP_SIZE }}>
        {/* Image canvas area */}
        <div
          style={{ width: CROP_SIZE, height: CROP_SIZE, overflow: "hidden", borderRadius: "50%", position: "relative", cursor: "grab", userSelect: "none", touchAction: "none" }}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={onMouseUp}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt=""
            onLoad={handleLoad}
            style={{
              position: "absolute",
              left: offset.x,
              top: offset.y,
              width: naturalSize.w > 0 ? naturalSize.w * scale : "auto",
              height: naturalSize.h > 0 ? naturalSize.h * scale : "auto",
              maxWidth: "none",
              pointerEvents: "none",
              display: loaded ? "block" : "none",
            }}
          />
        </div>
        {/* Border ring */}
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", border: "2px solid var(--on-overlay-border)", pointerEvents: "none" }} />
        {/* Corner guides */}
        <div style={{ position: "absolute", inset: -1, borderRadius: "50%", boxShadow: `0 0 0 9999px var(--overlay-mid)`, pointerEvents: "none" }} />
      </div>

      {/* Zoom buttons */}
      <div style={{ display: "flex", gap: 20, marginTop: 20, marginBottom: 24 }}>
        <button onClick={() => zoomBy(-0.15)} style={{ width: 44, height: 44, borderRadius: 999, border: "1px solid var(--on-overlay-border)", backgroundColor: "var(--on-overlay-bg)", color: "var(--on-overlay)", fontSize: 20, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>−</button>
        <button onClick={() => zoomBy(0.15)} style={{ width: 44, height: 44, borderRadius: 999, border: "1px solid var(--on-overlay-border)", backgroundColor: "var(--on-overlay-bg)", color: "var(--on-overlay)", fontSize: 20, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>+</button>
      </div>

      {/* Action buttons */}
      <div style={{ display: "flex", gap: 12 }}>
        <button onClick={onCancel} style={{ padding: "12px 28px", borderRadius: 10, border: "1px solid var(--on-overlay-border)", backgroundColor: "transparent", color: "var(--on-overlay)", fontSize: 14, fontFamily: "var(--font-heading)", cursor: "pointer" }}>
          取消
        </button>
        <button onClick={handleConfirm} disabled={!loaded} style={{ padding: "12px 28px", borderRadius: 10, border: "none", backgroundColor: loaded ? "var(--moss)" : "var(--on-overlay-bg)", color: "var(--on-overlay)", fontSize: 14, fontFamily: "var(--font-heading)", cursor: loaded ? "pointer" : "not-allowed" }}>
          確認裁切
        </button>
      </div>
    </div>
  );
}

// ─── Skeleton ────────────────────────────────────────────────────────────────

function SkeletonRow({ width }: { width: string }) {
  return <div style={{ height: 14, width, backgroundColor: "var(--line)", borderRadius: 6, opacity: 0.5 }} />;
}
function Skeleton() {
  return (
    <div style={{ padding: "24px 16px" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24 }}>
        <div style={{ width: 72, height: 72, borderRadius: 999, backgroundColor: "var(--line)", opacity: 0.5, marginBottom: 12 }} />
        <SkeletonRow width="120px" />
      </div>
      <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
        {[0, 1].map(i => (
          <div key={i} style={{ flex: 1, padding: 14, borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
            <div style={{ height: 28, width: "60%", backgroundColor: "var(--line)", borderRadius: 6, opacity: 0.5, marginBottom: 6 }} />
            <div style={{ height: 11, width: "80%", backgroundColor: "var(--line)", borderRadius: 4, opacity: 0.4 }} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function MePage() {
  const router = useRouter();
  const [data, setData] = useState<MeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
  }

  const [editing, setEditing] = useState(false);
  const [editNickname, setEditNickname] = useState("");
  const [editAvatar, setEditAvatar] = useState<File | null>(null);
  const [editAvatarPreview, setEditAvatarPreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    cachedFetch<MeData & { error?: string }>("/api/me")
      .then(d => {
        if (d.error) setError(d.error);
        else setData(d as MeData);
        setLoading(false);
      })
      .catch(() => { setError("載入失敗"); setLoading(false); });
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
    setCropSrc(URL.createObjectURL(file));
  }

  function handleCropConfirm(blob: Blob, preview: string) {
    const file = new File([blob], "avatar.jpg", { type: "image/jpeg" });
    setEditAvatar(file);
    setEditAvatarPreview(preview);
    setCropSrc(null);
  }

  async function saveProfile() {
    if (!editNickname.trim()) return;
    setSaving(true);
    const form = new FormData();
    form.append("nickname", editNickname.trim());
    if (editAvatar) form.append("avatar", editAvatar);
    const res = await fetch("/api/me", { method: "PATCH", body: form });
    if (res.ok) {
      invalidateCache("/api/me");
      setData(prev => prev ? {
        ...prev,
        profile: { ...prev.profile, nickname: editNickname.trim(), avatar_url: editAvatarPreview ?? prev.profile.avatar_url },
      } : prev);
      setEditing(false);
    }
    setSaving(false);
  }

  return (
    <>
      {cropSrc && (
        <CropModal
          src={cropSrc}
          onCancel={() => { setCropSrc(null); if (avatarInputRef.current) avatarInputRef.current.value = ""; }}
          onConfirm={handleCropConfirm}
        />
      )}

      <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)" }}>
        <div style={{ flex: 1, overflowY: "auto" }}>
          {loading ? <Skeleton /> : error ? (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 24px", textAlign: "center", gap: 16 }}>
              <p style={{ fontSize: 14, color: "var(--persimmon)" }}>{error}</p>
              <button onClick={() => router.push("/login")} style={{ padding: "12px 28px", borderRadius: 12, border: "none", cursor: "pointer", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14 }}>
                前往登入
              </button>
            </div>
          ) : data ? (
            <div style={{ padding: "24px 16px 24px" }}>

              {/* 頭像 + 暱稱 */}
              {editing ? (
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 24, gap: 12 }}>
                  <div style={{ position: "relative" }}>
                    <button onClick={() => avatarInputRef.current?.click()}
                      style={{ width: 80, height: 80, borderRadius: 999, overflow: "hidden", border: "2px dashed var(--moss)", backgroundColor: "var(--paper-raised)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      {editAvatarPreview || data.profile.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={editAvatarPreview ?? data.profile.avatar_url!} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                      ) : (
                        <UserCircle size={48} color="var(--ink-soft)" weight="duotone" />
                      )}
                    </button>
                    <div style={{ position: "absolute", bottom: 0, right: 0, width: 24, height: 24, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Scissors size={12} color="white" />
                    </div>
                  </div>
                  <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarFile} style={{ display: "none" }} />
                  <p style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>點頭像選圖並裁切</p>

                  <input value={editNickname} onChange={e => setEditNickname(e.target.value)} maxLength={20}
                    placeholder="暱稱（最多 20 字）"
                    style={{ width: "100%", padding: "10px 14px", borderRadius: 10, border: "1px solid var(--moss)", backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", outline: "none", boxSizing: "border-box", textAlign: "center", fontFamily: "var(--font-heading)" }} />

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
                  <div style={{ width: 72, height: 72, borderRadius: 999, overflow: "hidden", marginBottom: 10 }}>
                    {data.profile.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={data.profile.avatar_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    ) : (
                      <UserCircle size={72} color="var(--ink-soft)" weight="duotone" />
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>{data.profile.nickname}</h1>
                    <button onClick={startEdit} style={{ padding: "4px 10px", borderRadius: 8, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", cursor: "pointer", fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)" }} aria-label="編輯個人資料">
                      編輯
                    </button>
                  </div>
                  <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginTop: 4 }}>
                    {data.profile.role === "admin" ? "管理員" : data.profile.role === "org" ? "機構帳號" : "玩家"}
                  </span>
                </div>
              )}

              {/* 統計列 */}
              <div style={{ display: "flex", gap: 12, marginBottom: 24 }}>
                {[
                  { value: data.stats.collections_count, label: "收藏動物", color: "var(--moss)" },
                  { value: data.stats.points_total, label: "點數", color: "var(--ochre)" },
                ].map(({ value, label, color }) => (
                  <div key={label} style={{ flex: 1, padding: "14px 12px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                    <p style={{ fontFamily: "var(--font-mono)", fontSize: 28, color, lineHeight: 1, marginBottom: 4 }}>{value}</p>
                    <p style={{ fontFamily: "var(--font-body)", fontSize: 11, color: "var(--ink-soft)" }}>{label}</p>
                  </div>
                ))}
              </div>
              <div style={{ display: "flex", gap: 12, marginBottom: 28 }}>
                {[
                  { value: data.stats.found_count, label: "發現" },
                  { value: data.stats.neuter_count, label: "絕育" },
                ].map(({ value, label }) => (
                  <div key={label} style={{ flex: 1, padding: "10px 12px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
                    <p style={{ fontFamily: "var(--font-mono)", fontSize: 20, color: "var(--persimmon)", lineHeight: 1, marginBottom: 2 }}>{value}</p>
                    <p style={{ fontFamily: "var(--font-body)", fontSize: 10, color: "var(--ink-soft)" }}>{label}</p>
                  </div>
                ))}
              </div>

              {/* 徽章 */}
              <div style={{ marginBottom: 28 }}>
                <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)", marginBottom: 12 }}>徽章</h2>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" as const }}>
                  {ALL_BADGES.map(badge => {
                    const earned = data.badges.includes(badge.key);
                    return (
                      <div key={badge.key} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 5, padding: "10px 8px", borderRadius: 12, border: `1px solid ${earned ? "var(--moss)" : "var(--line)"}`, backgroundColor: earned ? "rgba(47,93,80,0.07)" : "var(--paper-raised)", opacity: earned ? 1 : 0.5, minWidth: 60 }}>
                        <Medal size={22} color={earned ? "var(--moss)" : "var(--line)"} weight={earned ? "fill" : "regular"} />
                        <span style={{ fontFamily: "var(--font-body)", fontSize: 10, color: earned ? "var(--ink)" : "var(--ink-soft)", textAlign: "center", lineHeight: 1.3, maxWidth: 56 }}>{badge.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 待確認紀錄 */}
              <div style={{ marginBottom: 28 }}>
                <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)", marginBottom: 12 }}>待確認紀錄</h2>
                {data.pending_sightings.length === 0 ? (
                  <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", padding: "16px 0" }}>沒有待確認的目擊紀錄</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {data.pending_sightings.map(s => (
                      <div key={s.sighting_id} style={{ display: "flex", alignItems: "center", gap: 12, padding: 12, borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
                        <div style={{ width: 48, height: 48, borderRadius: 8, overflow: "hidden", backgroundColor: "var(--line)", flexShrink: 0 }}>
                          {s.photo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={s.photo_url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          ) : (
                            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                              <span style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)" }}>無</span>
                            </div>
                          )}
                        </div>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 2 }}>
                            {s.species === "cat" ? "貓" : "狗"} · {new Date(s.taken_at).toLocaleDateString("zh-TW", { month: "numeric", day: "numeric" })}
                          </p>
                          <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: STATUS_COLOR[s.status] ?? "var(--ink-soft)" }}>
                            {STATUS_LABEL[s.status] ?? s.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 機構/管理員：回後台 */}
              {(data.profile.role === "org" || data.profile.role === "admin") && (
                <Link href="/org" style={{ display: "block", width: "100%", padding: "12px 0", borderRadius: 12, border: "1px solid var(--moss)", backgroundColor: "var(--moss-tint)", color: "var(--moss)", fontFamily: "var(--font-heading)", fontSize: 14, textAlign: "center", textDecoration: "none", marginBottom: 10 }}>
                  回機構後台
                </Link>
              )}

              {/* 登出 */}
              <button
                onClick={handleLogout}
                disabled={loggingOut}
                style={{ width: "100%", padding: "12px 0", borderRadius: 12, border: "1px solid var(--line)", cursor: loggingOut ? "not-allowed" : "pointer", backgroundColor: "transparent", color: "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 14, opacity: loggingOut ? 0.6 : 1 }}
              >
                {loggingOut ? "登出中…" : "登出"}
              </button>

            </div>
          ) : null}
        </div>
        <BottomNav />
      </div>
    </>
  );
}
