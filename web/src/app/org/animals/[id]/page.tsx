"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { WarningCircle, PawPrint, CaretLeft, Check, SealCheck } from "@phosphor-icons/react";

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

const NEUTER_OPTIONS = [
  { value: "confirmed_neutered", label: "已確認絕育" },
  { value: "confirmed_intact", label: "確認未絕育" },
  { value: "possibly_intact", label: "可能未絕育" },
  { value: "unknown", label: "不明" },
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

type EditField = "name" | "neuter_status" | "microchip" | "is_protected" | null;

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
  const [editProtected, setEditProtected] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    // Use the org animals endpoint (bypasses collection check)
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
    if (field === "is_protected") setEditProtected(animal.is_protected);
  }

  async function saveEdit() {
    if (!animal || !editField) return;
    setSaving(true);
    setSaveError(null);

    const body: Record<string, unknown> = {};
    if (editField === "name") body.name = editName.trim() || null;
    if (editField === "neuter_status") body.neuter_status = editNeuter;
    if (editField === "microchip") body.microchip = editMicrochip.trim() || null;
    if (editField === "is_protected") body.is_protected = editProtected;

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
      // Update local state
      setAnimal((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          name: editField === "name" ? (editName.trim() || null) : prev.name,
          neuter_status: editField === "neuter_status" ? editNeuter : prev.neuter_status,
          microchip: editField === "microchip" ? (editMicrochip.trim() || null) : prev.microchip,
          is_protected: editField === "is_protected" ? editProtected : prev.is_protected,
        };
      });
      setEditField(null);
    } catch {
      setSaveError("網路錯誤，請再試一次");
    } finally {
      setSaving(false);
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
            style={{
              ...inputStyle,
              appearance: "none" as const,
            }}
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
        >
          <input
            value={editMicrochip}
            onChange={(e) => setEditMicrochip(e.target.value)}
            placeholder="晶片號碼（選填）"
            maxLength={50}
            style={inputStyle}
          />
        </FieldRow>

        {/* is_protected */}
        <FieldRow
          label="保護動物"
          value={animal.is_protected ? "是" : "否"}
          isEditing={editField === "is_protected"}
          onEdit={() => openEdit("is_protected")}
          onCancel={() => setEditField(null)}
          onSave={saveEdit}
          saving={saving}
          saveError={saveError}
          last
        >
          <div style={{ display: "flex", gap: 10 }}>
            {[true, false].map((val) => (
              <button
                key={String(val)}
                onClick={() => setEditProtected(val)}
                style={{
                  padding: "7px 20px",
                  borderRadius: 8,
                  border: `1px solid ${editProtected === val ? "var(--moss)" : "var(--line)"}`,
                  backgroundColor: editProtected === val ? "var(--moss)" + "22" : "transparent",
                  color: editProtected === val ? "var(--moss)" : "var(--ink-soft)",
                  fontFamily: "var(--font-body)",
                  fontSize: 13,
                  cursor: "pointer",
                }}
              >
                {val ? "是" : "否"}
              </button>
            ))}
          </div>
        </FieldRow>
      </div>

      {/* Sighting timeline */}
      <div style={{
        borderRadius: 12,
        border: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        overflow: "hidden",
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
              <div
                key={s.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                }}
              >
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

                {/* Confirmed badge */}
                <SealCheck size={18} color="var(--moss)" weight="fill" />
              </div>
            ))}
          </div>
        )}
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
      {/* Row header */}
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

      {/* Edit area */}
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
