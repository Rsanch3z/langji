"use client";

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import "maplibre-gl/dist/maplibre-gl.css";
import { WarningCircle, PawPrint, CaretLeft, Check, SealCheck, ShieldCheck, X } from "@phosphor-icons/react";

interface Animal {
  id: string;
  species: "cat" | "dog";
  name: string | null;
  status: string;
  ear_notch: string;
  sex: string;
  coat_color: string;
  coat_pattern: string | null;
  body_size: string | null;
  marks: string | null;
  neuter_status: string;
  is_protected: boolean;
  microchip: string | null;
  created_at: string;
}

interface Sighting {
  id: string;
  taken_at: string;
  lat: number;
  lng: number;
  crop_url: string | null;
  similarity: number | null;
}

function SightingMap({ sightings, species }: { sightings: Sighting[]; species: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const sorted = [...sightings].sort((a, b) => new Date(a.taken_at).getTime() - new Date(b.taken_at).getTime());
  const lats = sorted.map(s => s.lat);
  const lngs = sorted.map(s => s.lng);
  const centerLat = lats.length ? lats.reduce((a, b) => a + b, 0) / lats.length : 25.04;
  const centerLng = lngs.length ? lngs.reduce((a, b) => a + b, 0) / lngs.length : 121.51;
  const distinctCount = new Set(sorted.map(s => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`)).size;

  useEffect(() => {
    if (!containerRef.current || sorted.length === 0) return;
    let map: import("maplibre-gl").Map | null = null;

    import("maplibre-gl").then(({ Map, setWorkerUrl }) => {
      if (!containerRef.current) return;
      setWorkerUrl("/maplibre-gl-worker.mjs");
      map = new Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [centerLng, centerLat],
        zoom: species === "cat" ? 15 : 13,
        interactive: true,
        attributionControl: false,
      });

      map.on("load", () => {
        if (!map) return;

        if (distinctCount >= 3) {
          const pad = 0.0012;
          const minLat = Math.min(...lats) - pad, maxLat = Math.max(...lats) + pad;
          const minLng = Math.min(...lngs) - pad, maxLng = Math.max(...lngs) + pad;
          const box: [number, number][] = [[minLng, minLat], [maxLng, minLat], [maxLng, maxLat], [minLng, maxLat], [minLng, minLat]];
          map.addSource("range", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [box] } } });
          map.addLayer({ id: "range-fill", type: "fill", source: "range", paint: { "fill-color": "#2F5D50", "fill-opacity": 0.08 } });
          map.addLayer({ id: "range-line", type: "line", source: "range", paint: { "line-color": "#2F5D50", "line-width": 1.5, "line-dasharray": [4, 2] } });
        }

        if (sorted.length >= 2) {
          const coords = sorted.map(s => [s.lng, s.lat] as [number, number]);
          map.addSource("traj", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
          map.addLayer({ id: "traj-line", type: "line", source: "traj", paint: { "line-color": "#2F5D50", "line-width": 2, "line-dasharray": [3, 2] } });
        }

        const features = sorted.map((s, i) => ({
          type: "Feature" as const,
          properties: { latest: i === sorted.length - 1 ? 1 : 0 },
          geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
        }));
        map.addSource("dots", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({ id: "dots-circle", type: "circle", source: "dots", paint: {
          "circle-radius": 7,
          "circle-color": ["case", ["==", ["get", "latest"], 1], "#2F5D50", "#F4EFE6"] as unknown as string,
          "circle-stroke-color": "#2F5D50",
          "circle-stroke-width": 2,
        }});

        if (sorted.length > 1) {
          map.fitBounds(
            [[Math.min(...lngs) - 0.005, Math.min(...lats) - 0.004], [Math.max(...lngs) + 0.005, Math.max(...lats) + 0.004]],
            { padding: 32, maxZoom: 16, animate: false }
          );
        }
      });
    });

    return () => { map?.remove(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sightings.length, centerLat, centerLng, species, distinctCount]);

  if (sorted.length === 0) return null;

  const latest = sorted[sorted.length - 1];
  return (
    <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden", marginBottom: 24 }}>
      <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>
          完整軌跡
          <span style={{ marginLeft: 8, fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", fontWeight: 400 }}>
            {sightings.length} 個目擊點
          </span>
        </h2>
        <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>
          最後目擊 {new Date(latest.taken_at).toLocaleString("zh-TW", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })}
        </span>
      </div>
      <div ref={containerRef} style={{ width: "100%", height: 280 }} />
    </div>
  );
}

const NEUTER_OPTIONS = [
  { value: "confirmed_neutered", label: "已確認絕育" },
  { value: "confirmed_intact", label: "確認未絕育" },
  { value: "possibly_intact", label: "可能未絕育" },
  { value: "unknown", label: "不明" },
];

const PROTECTION_REASON_OPTIONS = [
  { value: "pregnant_or_nursing", label: "懷孕/帶幼崽" },
  { value: "injured", label: "受傷" },
  { value: "harassment_report", label: "遭騷擾通報" },
  { value: "other", label: "其他" },
];

const NEUTER_LABEL: Record<string, string> = {
  confirmed_neutered: "已確認絕育",
  confirmed_intact: "確認未絕育",
  possibly_intact: "可能未絕育",
  unknown: "不明",
};
const NEUTER_COLOR: Record<string, string> = {
  confirmed_neutered: "var(--moss)",
  confirmed_intact: "var(--persimmon)",
  possibly_intact: "var(--ochre)",
  unknown: "var(--ink-soft)",
};
const EAR_NOTCH_LABEL: Record<string, string> = { left: "左耳剪", right: "右耳剪", none: "未剪耳", unclear: "不明" };
const SEX_LABEL: Record<string, string> = { male: "公", female: "母", unknown: "不明" };

type EditField = "name" | "neuter_status" | "microchip" | null;

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span style={{
      display: "inline-block",
      padding: "2px 10px",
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

export default function OrgAnimalDetailPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [animal, setAnimal] = useState<Animal | null>(null);
  const [sightings, setSightings] = useState<Sighting[]>([]);
  const [mainPhotoUrl, setMainPhotoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Editing state
  const [editField, setEditField] = useState<EditField>(null);
  const [editName, setEditName] = useState("");
  const [editNeuter, setEditNeuter] = useState("");
  const [editMicrochip, setEditMicrochip] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Protection editing state
  const [protectionEditing, setProtectionEditing] = useState(false);
  const [protectionReason, setProtectionReason] = useState("pregnant_or_nursing");
  const [protectionNote, setProtectionNote] = useState("");
  const [protectionSaving, setProtectionSaving] = useState(false);
  const [protectionError, setProtectionError] = useState<string | null>(null);
  const [showUnprotectConfirm, setShowUnprotectConfirm] = useState(false);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/org/animals/${id}`)
      .then((r) => {
        if (r.status === 403) { router.replace("/dex"); return null; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!d) return;
        const data = d as { animal: Animal; main_photo_url: string | null; sightings: Sighting[] };
        setAnimal(data.animal);
        setMainPhotoUrl(data.main_photo_url);
        setSightings(data.sightings ?? []);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [id, router]);

  function openEdit(field: EditField) {
    if (!animal) return;
    setSaveError(null);
    setEditField(field);
    if (field === "name") setEditName(animal.name ?? "");
    if (field === "neuter_status") setEditNeuter(animal.neuter_status);
    if (field === "microchip") setEditMicrochip(animal.microchip ?? "");
  }

  async function saveEdit() {
    if (!animal || !editField) return;
    setSaving(true);
    setSaveError(null);

    const body: Record<string, unknown> = {};
    if (editField === "name") body.name = editName.trim() || null;
    if (editField === "neuter_status") body.neuter_status = editNeuter;
    if (editField === "microchip") body.microchip = editMicrochip.trim() || null;

    try {
      const res = await fetch(`/api/org/animals/${animal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setSaveError((d as { error?: string }).error ?? "儲存失敗");
        setSaving(false);
        return;
      }
      setAnimal((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          name: editField === "name" ? (editName.trim() || null) : prev.name,
          neuter_status: editField === "neuter_status" ? editNeuter : prev.neuter_status,
          microchip: editField === "microchip" ? (editMicrochip.trim() || null) : prev.microchip,
        };
      });
      setEditField(null);
    } catch {
      setSaveError("網路錯誤，請再試一次");
    } finally {
      setSaving(false);
    }
  }

  async function saveProtection(setTo: boolean) {
    if (!animal) return;
    setProtectionSaving(true);
    setProtectionError(null);

    const reasonLabel = PROTECTION_REASON_OPTIONS.find((o) => o.value === protectionReason)?.label ?? protectionReason;
    const reasonText = protectionNote.trim()
      ? `${reasonLabel}：${protectionNote.trim()}`
      : reasonLabel;

    const body: Record<string, unknown> = { is_protected: setTo };
    if (setTo) body.protection_reason = reasonText;

    try {
      const res = await fetch(`/api/org/animals/${animal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setProtectionError((d as { error?: string }).error ?? "儲存失敗");
        setProtectionSaving(false);
        return;
      }
      setAnimal((prev) => prev ? { ...prev, is_protected: setTo } : prev);
      setProtectionEditing(false);
      setShowUnprotectConfirm(false);
      setProtectionNote("");
    } catch {
      setProtectionError("網路錯誤，請再試一次");
    } finally {
      setProtectionSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "9px 12px",
    borderRadius: 8,
    border: "1px solid var(--line)",
    backgroundColor: "var(--paper)",
    fontSize: 14,
    color: "var(--ink)",
    outline: "none",
    boxSizing: "border-box",
    fontFamily: "var(--font-body)",
  };

  if (loading) {
    return (
      <div style={{ padding: "28px 28px 48px", maxWidth: 760 }}>
        <div style={{ height: 200, borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: 0.5, marginBottom: 16 }} />
        <div style={{ height: 300, borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: 0.4 }} />
      </div>
    );
  }

  if (error || !animal) {
    return (
      <div style={{ padding: "28px 28px 48px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
        <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
        <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error ?? "動物不存在"}</p>
        <Link href="/org/animals" style={{ color: "var(--moss)", fontFamily: "var(--font-body)", fontSize: 13 }}>返回動物管理</Link>
      </div>
    );
  }

  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 760 }}>
      {/* Back link */}
      <Link
        href="/org/animals"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 5,
          color: "var(--ink-soft)",
          fontFamily: "var(--font-body)",
          fontSize: 13,
          textDecoration: "none",
          marginBottom: 20,
        }}
      >
        <CaretLeft size={14} />
        返回動物管理
      </Link>

      {/* Protection warning banner */}
      {animal.is_protected && (
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "12px 16px",
          borderRadius: 10,
          backgroundColor: "var(--persimmon)18",
          border: "1px solid var(--persimmon)66",
          marginBottom: 20,
        }}>
          <ShieldCheck size={22} color="var(--persimmon)" weight="fill" />
          <div style={{ flex: 1 }}>
            <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--persimmon)", marginBottom: 2 }}>
              受保護動物
            </p>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--persimmon)" }}>
              此動物已標記為受保護，請勿驅趕或移除。
            </p>
          </div>
        </div>
      )}

      {/* Animal header */}
      <div style={{ display: "flex", gap: 18, alignItems: "flex-start", marginBottom: 24 }}>
        {/* Photo */}
        <div style={{
          width: 90,
          height: 90,
          borderRadius: 14,
          overflow: "hidden",
          flexShrink: 0,
          backgroundColor: "var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}>
          {mainPhotoUrl ? (
            <Image
              src={mainPhotoUrl}
              alt={animal.name ?? "動物照片"}
              width={90}
              height={90}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
              unoptimized
            />
          ) : (
            <PawPrint size={36} color="var(--ink-soft)" weight="duotone" />
          )}
        </div>

        {/* Basic info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)", marginBottom: 8 }}>
            {animal.name ?? "未命名"}
          </h1>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Badge
              label={NEUTER_LABEL[animal.neuter_status] ?? animal.neuter_status}
              color={NEUTER_COLOR[animal.neuter_status] ?? "var(--ink-soft)"}
            />
            <Badge label={EAR_NOTCH_LABEL[animal.ear_notch] ?? animal.ear_notch} color="var(--ochre)" />
            <Badge label={SEX_LABEL[animal.sex] ?? animal.sex} color="var(--ink-soft)" />
            {animal.is_protected && (
              <Badge label="保護動物" color="var(--persimmon)" />
            )}
          </div>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginTop: 6 }}>
            {animal.species === "cat" ? "貓" : "狗"} · {animal.coat_color}
            {animal.microchip && ` · 晶片：${animal.microchip}`}
          </p>
        </div>
      </div>

      {/* Editable fields */}
      <div style={{
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        marginBottom: 24,
        overflow: "hidden",
      }}>
        <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>可編輯欄位</h2>
        </div>

        {/* Name */}
        <FieldRow
          label="名稱"
          value={animal.name ?? "（未設定）"}
          isEditing={editField === "name"}
          onEdit={() => openEdit("name")}
          onCancel={() => setEditField(null)}
          onSave={saveEdit}
          saving={saving}
          saveError={saveError}
        >
          <input
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            placeholder="輸入名稱（選填）"
            maxLength={30}
            style={inputStyle}
          />
        </FieldRow>

        {/* Neuter status */}
        <FieldRow
          label="絕育狀態"
          value={NEUTER_LABEL[animal.neuter_status] ?? animal.neuter_status}
          isEditing={editField === "neuter_status"}
          onEdit={() => openEdit("neuter_status")}
          onCancel={() => setEditField(null)}
          onSave={saveEdit}
          saving={saving}
          saveError={saveError}
        >
          <select
            value={editNeuter}
            onChange={(e) => setEditNeuter(e.target.value)}
            style={{ ...inputStyle, appearance: "none" as const }}
          >
            {NEUTER_OPTIONS.map(({ value, label }) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </FieldRow>

        {/* Microchip */}
        <FieldRow
          label="晶片號碼"
          value={animal.microchip ?? "（未設定）"}
          isEditing={editField === "microchip"}
          onEdit={() => openEdit("microchip")}
          onCancel={() => setEditField(null)}
          onSave={saveEdit}
          saving={saving}
          saveError={saveError}
          last
        >
          <input
            value={editMicrochip}
            onChange={(e) => setEditMicrochip(e.target.value)}
            placeholder="晶片號碼（選填）"
            maxLength={50}
            style={inputStyle}
          />
        </FieldRow>
      </div>

      {/* Protection section */}
      <div style={{
        borderRadius: 12,
        border: `1px solid ${animal.is_protected ? "var(--persimmon)66" : "var(--line)"}`,
        backgroundColor: "var(--paper-raised)",
        marginBottom: 24,
        overflow: "hidden",
      }}>
        <div style={{
          padding: "14px 16px",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={16} color={animal.is_protected ? "var(--persimmon)" : "var(--ink-soft)"} weight={animal.is_protected ? "fill" : "regular"} />
            <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>受保護動物</h2>
          </div>
          <span style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: animal.is_protected ? "var(--persimmon)" : "var(--ink-soft)",
            fontWeight: animal.is_protected ? 600 : 400,
          }}>
            {animal.is_protected ? "已保護" : "未保護"}
          </span>
        </div>

        <div style={{ padding: "16px" }}>
          {animal.is_protected ? (
            <>
              <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>
                此動物目前處於保護狀態，不得驅趕或妨礙其活動。
              </p>

              {/* Unprotect confirm dialog */}
              {showUnprotectConfirm ? (
                <div style={{
                  padding: "14px",
                  borderRadius: 10,
                  border: "1px solid var(--persimmon)44",
                  backgroundColor: "var(--persimmon)0D",
                  marginBottom: 12,
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 10 }}>
                    <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--persimmon)" }}>
                      確認解除保護？
                    </p>
                    <button
                      onClick={() => setShowUnprotectConfirm(false)}
                      style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}
                    >
                      <X size={14} color="var(--ink-soft)" />
                    </button>
                  </div>
                  <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginBottom: 14 }}>
                    解除後此動物將不再標記為受保護，請確認操作。
                  </p>
                  {protectionError && (
                    <p style={{ fontSize: 12, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginBottom: 10 }}>
                      {protectionError}
                    </p>
                  )}
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => saveProtection(false)}
                      disabled={protectionSaving}
                      style={{
                        padding: "8px 18px",
                        borderRadius: 8,
                        border: "none",
                        backgroundColor: protectionSaving ? "var(--line)" : "var(--persimmon)",
                        color: "var(--paper)",
                        fontFamily: "var(--font-body)",
                        fontSize: 13,
                        cursor: protectionSaving ? "not-allowed" : "pointer",
                      }}
                    >
                      {protectionSaving ? "處理中…" : "確認解除"}
                    </button>
                    <button
                      onClick={() => setShowUnprotectConfirm(false)}
                      style={{
                        padding: "8px 14px",
                        borderRadius: 8,
                        border: "1px solid var(--line)",
                        backgroundColor: "transparent",
                        color: "var(--ink-soft)",
                        fontFamily: "var(--font-body)",
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => { setProtectionError(null); setShowUnprotectConfirm(true); }}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 8,
                    border: "1px solid var(--persimmon)66",
                    backgroundColor: "transparent",
                    color: "var(--persimmon)",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <ShieldCheck size={14} />
                  解除保護
                </button>
              )}
            </>
          ) : (
            <>
              <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginBottom: 14 }}>
                將此動物標記為受保護後，系統將顯示警示，提醒民眾勿驅趕。
              </p>

              {protectionEditing ? (
                <div>
                  {/* Reason dropdown */}
                  <div style={{ marginBottom: 12 }}>
                    <label style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 6 }}>
                      保護原因
                    </label>
                    <select
                      value={protectionReason}
                      onChange={(e) => setProtectionReason(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--line)",
                        backgroundColor: "var(--paper)",
                        fontSize: 14,
                        color: "var(--ink)",
                        outline: "none",
                        boxSizing: "border-box" as const,
                        fontFamily: "var(--font-body)",
                        appearance: "none" as const,
                      }}
                    >
                      {PROTECTION_REASON_OPTIONS.map(({ value, label }) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </div>

                  {/* Optional note */}
                  <div style={{ marginBottom: 14 }}>
                    <label style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 6 }}>
                      補充說明（選填）
                    </label>
                    <input
                      value={protectionNote}
                      onChange={(e) => setProtectionNote(e.target.value)}
                      placeholder="例：左後腿骨折"
                      maxLength={80}
                      style={{
                        width: "100%",
                        padding: "9px 12px",
                        borderRadius: 8,
                        border: "1px solid var(--line)",
                        backgroundColor: "var(--paper)",
                        fontSize: 14,
                        color: "var(--ink)",
                        outline: "none",
                        boxSizing: "border-box" as const,
                        fontFamily: "var(--font-body)",
                      }}
                    />
                  </div>

                  {protectionError && (
                    <p style={{ fontSize: 12, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginBottom: 10 }}>
                      {protectionError}
                    </p>
                  )}

                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => saveProtection(true)}
                      disabled={protectionSaving}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 5,
                        padding: "9px 18px",
                        borderRadius: 8,
                        border: "none",
                        backgroundColor: protectionSaving ? "var(--line)" : "var(--persimmon)",
                        color: "var(--paper)",
                        fontFamily: "var(--font-body)",
                        fontSize: 13,
                        cursor: protectionSaving ? "not-allowed" : "pointer",
                      }}
                    >
                      <Check size={13} weight="bold" />
                      {protectionSaving ? "儲存中…" : "設為受保護"}
                    </button>
                    <button
                      onClick={() => { setProtectionEditing(false); setProtectionError(null); }}
                      style={{
                        padding: "9px 14px",
                        borderRadius: 8,
                        border: "1px solid var(--line)",
                        backgroundColor: "transparent",
                        color: "var(--ink-soft)",
                        fontFamily: "var(--font-body)",
                        fontSize: 13,
                        cursor: "pointer",
                      }}
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => { setProtectionEditing(true); setProtectionError(null); }}
                  style={{
                    padding: "9px 18px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    backgroundColor: "transparent",
                    color: "var(--ink-soft)",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <ShieldCheck size={14} />
                  設為受保護
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Trajectory map */}
      {sightings.length > 0 && (
        <SightingMap sightings={sightings} species={animal.species} />
      )}

      {/* Sighting timeline */}
      <div style={{
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        overflow: "hidden",
        marginBottom: 24,
      }}>
        <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>
            目擊時間軸
            <span style={{ marginLeft: 8, fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", fontWeight: 400 }}>
              共 {sightings.length} 筆確認目擊
            </span>
          </h2>
        </div>

        {sightings.length === 0 ? (
          <div style={{ padding: "32px 16px", textAlign: "center" }}>
            <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)" }}>目前沒有確認目擊紀錄</p>
          </div>
        ) : (
          <div style={{ padding: "12px 16px", display: "flex", flexDirection: "column", gap: 12 }}>
            {sightings.map((s) => (
              <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                {/* Thumbnail */}
                <div style={{
                  width: 48,
                  height: 48,
                  borderRadius: 8,
                  overflow: "hidden",
                  flexShrink: 0,
                  backgroundColor: "var(--line)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}>
                  {s.crop_url ? (
                    <Image
                      src={s.crop_url}
                      alt="目擊照片"
                      width={48}
                      height={48}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      unoptimized
                    />
                  ) : (
                    <PawPrint size={20} color="var(--ink-soft)" />
                  )}
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink)", marginBottom: 2 }}>
                    {new Date(s.taken_at).toLocaleString("zh-TW", {
                      year: "numeric", month: "2-digit", day: "2-digit",
                      hour: "2-digit", minute: "2-digit",
                    })}
                  </p>
                  <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)" }}>
                    {s.lat.toFixed(5)}, {s.lng.toFixed(5)}
                    {s.similarity !== null && (
                      <span style={{ marginLeft: 8 }}>
                        相似度 {Math.round(s.similarity * 100)}%
                      </span>
                    )}
                  </p>
                </div>

                <SealCheck size={18} color="var(--moss)" weight="fill" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Announce section */}
      <div style={{
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        overflow: "hidden",
      }}>
        <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>宣導</h2>
        </div>
        <div style={{ padding: "16px", display: "flex", flexDirection: "column", gap: 10 }}>
          <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginBottom: 4 }}>
            發布公告或緊急通報，系統將自動帶入此動物資料。
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link
              href={`/org/announce?animal_id=${animal.id}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "10px 18px",
                borderRadius: 10,
                border: "1px solid var(--moss)66",
                backgroundColor: "var(--moss)11",
                color: "var(--moss)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                textDecoration: "none",
              }}
            >
              <PawPrint size={14} weight="fill" />
              發布認養宣導
            </Link>
            <Link
              href={`/org/announce?kind=emergency&animal_id=${animal.id}`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "10px 18px",
                borderRadius: 10,
                border: "1px solid var(--persimmon)66",
                backgroundColor: "var(--persimmon)11",
                color: "var(--persimmon)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                textDecoration: "none",
              }}
            >
              <WarningCircle size={14} weight="fill" />
              通報受傷/緊急
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function FieldRow({
  label,
  value,
  isEditing,
  onEdit,
  onCancel,
  onSave,
  saving,
  saveError,
  last,
  children,
}: {
  label: string;
  value: string;
  isEditing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  saving: boolean;
  saveError: string | null;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div style={{ borderBottom: last ? "none" : "1px solid var(--line)" }}>
      <div style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "12px 16px",
      }}>
        <div style={{ flex: 1 }}>
          <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", display: "block", marginBottom: 2 }}>
            {label}
          </span>
          {!isEditing && (
            <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)" }}>
              {value}
            </span>
          )}
        </div>
        {!isEditing && (
          <button
            onClick={onEdit}
            style={{
              padding: "5px 12px",
              borderRadius: 7,
              border: "1px solid var(--line)",
              backgroundColor: "transparent",
              color: "var(--ink-soft)",
              fontFamily: "var(--font-body)",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            編輯
          </button>
        )}
      </div>

      {isEditing && (
        <div style={{ padding: "0 16px 14px" }}>
          {children}
          {saveError && (
            <p style={{
              fontSize: 12,
              color: "var(--persimmon)",
              fontFamily: "var(--font-body)",
              margin: "8px 0",
              padding: "7px 10px",
              borderRadius: 7,
              border: "1px solid var(--persimmon)",
              backgroundColor: "var(--paper)",
            }}>
              {saveError}
            </p>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <button
              onClick={onSave}
              disabled={saving}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 5,
                padding: "8px 18px",
                borderRadius: 8,
                border: "none",
                backgroundColor: saving ? "var(--line)" : "var(--moss)",
                color: "var(--paper)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                cursor: saving ? "not-allowed" : "pointer",
              }}
            >
              <Check size={13} weight="bold" />
              {saving ? "儲存中…" : "儲存"}
            </button>
            <button
              onClick={onCancel}
              disabled={saving}
              style={{
                padding: "8px 14px",
                borderRadius: 8,
                border: "1px solid var(--line)",
                backgroundColor: "transparent",
                color: "var(--ink-soft)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
