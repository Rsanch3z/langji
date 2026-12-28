"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { PawPrint, WarningCircle, X, Check, ShieldCheck, DownloadSimple, Plus, UploadSimple } from "@phosphor-icons/react";
import Link from "next/link";

interface OrgAnimal {
  id: string;
  species: "cat" | "dog";
  name: string | null;
  status: string;
  coat_color: string;
  ear_notch: string;
  neuter_status: string;
  sex: string;
  is_protected: boolean;
  lat: number | null;
  lng: number | null;
  sighting_count: number;
  latest_sighting_at: string | null;
}

type SpeciesFilter = "all" | "cat" | "dog";
type NeuterFilter = "all" | "confirmed_neutered" | "possibly_intact" | "unknown";
type ProtectedFilter = "all" | "protected";

const EAR_NOTCH_LABEL: Record<string, string> = {
  left: "左耳剪",
  right: "右耳剪",
  none: "未剪耳",
  unclear: "不明",
};

const EAR_NOTCH_COLOR: Record<string, string> = {
  left: "var(--ochre)",
  right: "var(--moss)",
  none: "var(--persimmon)",
  unclear: "var(--ink-soft)",
};

const NEUTER_LABEL: Record<string, string> = {
  confirmed_neutered: "已絕育",
  confirmed_intact: "未絕育",
  possibly_intact: "可能未絕育",
  unknown: "不明",
};

const NEUTER_COLOR: Record<string, string> = {
  confirmed_neutered: "var(--moss)",
  confirmed_intact: "var(--persimmon)",
  possibly_intact: "var(--ochre)",
  unknown: "var(--ink-soft)",
};

const SEX_LABEL: Record<string, string> = {
  male: "公",
  female: "母",
  unknown: "不明",
};

const PAGE_SIZE = 50;

function Badge({ label, color }: { label: string; color: string }) {
  return (
    <span style={{
      display: "inline-block",
      padding: "2px 8px",
      borderRadius: 999,
      fontSize: 12,
      fontFamily: "var(--font-mono)",
      backgroundColor: color + "22",
      color: color,
      border: `1px solid ${color}44`,
    }}>
      {label}
    </span>
  );
}

function EditDrawer({
  animal,
  onClose,
  onSaved,
}: {
  animal: OrgAnimal;
  onClose: () => void;
  onSaved: (updated: Partial<OrgAnimal>) => void;
}) {
  const [name, setName] = useState(animal.name ?? "");
  const [neuterStatus, setNeuterStatus] = useState(animal.neuter_status);
  const [earNotch, setEarNotch] = useState(animal.ear_notch);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/org/animals/${animal.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim() || null,
          neuter_status: neuterStatus,
          ear_notch: earNotch,
        }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError((d as { error?: string }).error ?? "儲存失敗");
        setSaving(false);
        return;
      }
      onSaved({ name: name.trim() || null, neuter_status: neuterStatus, ear_notch: earNotch });
    } catch {
      setError("網路錯誤，請再試一次");
      setSaving(false);
    }
  }

  const earNotchOptions: Array<{ value: string; label: string }> = [
    { value: "left", label: "左耳剪" },
    { value: "right", label: "右耳剪" },
    { value: "none", label: "未剪耳" },
    { value: "unclear", label: "不明" },
  ];

  const neuterOptions: Array<{ value: string; label: string }> = [
    { value: "confirmed_neutered", label: "已確認絕育" },
    { value: "confirmed_intact", label: "確認未絕育" },
    { value: "possibly_intact", label: "可能未絕育" },
    { value: "unknown", label: "不明" },
  ];

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "10px 12px",
    borderRadius: 10,
    border: "1px solid var(--line)",
    backgroundColor: "var(--paper)",
    fontSize: 14,
    color: "var(--ink)",
    outline: "none",
    boxSizing: "border-box",
    fontFamily: "var(--font-body)",
  };

  return (
    <div style={{
      borderTop: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      padding: "16px",
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>
          編輯動物資料
        </span>
        <button
          onClick={onClose}
          style={{
            padding: 6,
            borderRadius: 8,
            border: "1px solid var(--line)",
            backgroundColor: "transparent",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
          }}
          aria-label="關閉"
        >
          <X size={14} color="var(--ink-soft)" />
        </button>
      </div>

      {/* Name */}
      <div style={{ marginBottom: 12 }}>
        <label style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 6 }}>
          名稱
        </label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="輸入名稱（選填）"
          maxLength={30}
          style={inputStyle}
        />
      </div>

      {/* Ear Notch chips */}
      <div style={{ marginBottom: 12 }}>
        <label style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 8 }}>
          耳剪標記
        </label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {earNotchOptions.map(({ value, label }) => {
            const active = earNotch === value;
            const color = EAR_NOTCH_COLOR[value] ?? "var(--ink-soft)";
            return (
              <button
                key={value}
                onClick={() => setEarNotch(value)}
                style={{
                  padding: "6px 14px",
                  borderRadius: 999,
                  border: `1px solid ${active ? color : "var(--line)"}`,
                  backgroundColor: active ? color + "22" : "transparent",
                  color: active ? color : "var(--ink-soft)",
                  fontFamily: "var(--font-body)",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Neuter status dropdown */}
      <div style={{ marginBottom: 16 }}>
        <label style={{ fontSize: 12, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", display: "block", marginBottom: 6 }}>
          絕育狀態
        </label>
        <select
          value={neuterStatus}
          onChange={(e) => setNeuterStatus(e.target.value)}
          style={{
            ...inputStyle,
            appearance: "none" as const,
            backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24'%3E%3Cpath fill='%23888' d='M7 10l5 5 5-5z'/%3E%3C/svg%3E\")",
            backgroundRepeat: "no-repeat",
            backgroundPosition: "right 12px center",
            paddingRight: 36,
          }}
        >
          {neuterOptions.map(({ value, label }) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      {error && (
        <p style={{
          fontSize: 12,
          color: "var(--persimmon)",
          fontFamily: "var(--font-body)",
          marginBottom: 12,
          padding: "8px 12px",
          borderRadius: 8,
          border: "1px solid var(--persimmon)",
          backgroundColor: "var(--paper)",
        }}>
          {error}
        </p>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        style={{
          width: "100%",
          padding: "12px 0",
          borderRadius: 10,
          border: "none",
          backgroundColor: saving ? "var(--line)" : "var(--ochre)",
          color: "var(--paper)",
          fontFamily: "var(--font-heading)",
          fontSize: 14,
          cursor: saving ? "not-allowed" : "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
        }}
      >
        <Check size={14} />
        {saving ? "儲存中…" : "儲存"}
      </button>
    </div>
  );
}

function AnimalRow({
  animal,
  expanded,
  onToggle,
  onSaved,
}: {
  animal: OrgAnimal;
  expanded: boolean;
  onToggle: () => void;
  onSaved: (id: string, updated: Partial<OrgAnimal>) => void;
}) {
  const displayName = animal.name ?? "未命名";

  return (
    <div style={{
      borderRadius: 12,
      border: `1px solid ${expanded ? "var(--ochre)" : animal.is_protected ? "var(--persimmon)44" : "var(--line)"}`,
      backgroundColor: "var(--paper-raised)",
      overflow: "hidden",
      marginBottom: 10,
    }}>
      {/* Row content */}
      <div style={{ display: "flex" }}>
        <button
          onClick={onToggle}
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 12,
            padding: "12px 14px",
            flex: 1,
            background: "none",
            border: "none",
            cursor: "pointer",
            textAlign: "left",
          }}
        >
          {/* Species icon */}
          <div style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            backgroundColor: animal.species === "cat" ? "var(--ochre)" + "22" : "var(--moss)" + "22",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}>
            <PawPrint
              size={18}
              color={animal.species === "cat" ? "var(--ochre)" : "var(--moss)"}
              weight="fill"
            />
          </div>

          {/* Info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
              <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>
                {displayName}
              </span>
              <Badge
                label={animal.species === "cat" ? "貓" : "狗"}
                color={animal.species === "cat" ? "var(--ochre)" : "var(--moss)"}
              />
              <Badge
                label={NEUTER_LABEL[animal.neuter_status] ?? animal.neuter_status}
                color={NEUTER_COLOR[animal.neuter_status] ?? "var(--ink-soft)"}
              />
              {animal.is_protected && (
                <span style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  padding: "2px 8px",
                  borderRadius: 999,
                  fontSize: 12,
                  fontFamily: "var(--font-mono)",
                  backgroundColor: "var(--persimmon)22",
                  color: "var(--persimmon)",
                  border: "1px solid var(--persimmon)44",
                }}>
                  <ShieldCheck size={10} weight="fill" />
                  受保護
                </span>
              )}
            </div>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", marginBottom: 2 }}>
              {SEX_LABEL[animal.sex] ?? animal.sex} · {EAR_NOTCH_LABEL[animal.ear_notch] ?? animal.ear_notch} · {animal.sighting_count} 次目擊
            </p>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
              ID: {animal.id.slice(0, 8)}…
            </p>
          </div>

          {/* Expand indicator */}
          <span style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "var(--ochre)",
            flexShrink: 0,
            marginTop: 2,
            transform: expanded ? "rotate(180deg)" : "none",
            transition: "transform 0.2s",
            display: "inline-block",
          }}>
            ▾
          </span>
        </button>

        {/* Detail link */}
        <Link
          href={`/org/animals/${animal.id}`}
          style={{
            display: "flex",
            alignItems: "center",
            padding: "12px 12px",
            color: "var(--ink-soft)",
            textDecoration: "none",
            borderLeft: "1px solid var(--line)",
            alignSelf: "stretch",
          }}
          title="查看詳情"
        >
          ›
        </Link>
      </div>

      {/* Edit drawer (inline expand) */}
      {expanded && (
        <EditDrawer
          animal={animal}
          onClose={onToggle}
          onSaved={(updated) => onSaved(animal.id, updated)}
        />
      )}
    </div>
  );
}

export default function OrgAnimalsPage() {
  const router = useRouter();
  const [animals, setAnimals] = useState<OrgAnimal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>("all");
  const [neuterFilter, setNeuterFilter] = useState<NeuterFilter>("all");
  const [protectedFilter, setProtectedFilter] = useState<ProtectedFilter>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const fetchAnimals = useCallback(() => {
    const params = new URLSearchParams();
    if (speciesFilter !== "all") params.set("species", speciesFilter);
    if (neuterFilter !== "all") params.set("neuter_status", neuterFilter);

    const url = `/api/org/animals${params.toString() ? "?" + params.toString() : ""}`;

    fetch(url)
      .then((r) => {
        if (r.status === 403) {
          router.replace("/dex");
          return null;
        }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((d) => {
        if (!d) return;
        setAnimals((d as { animals: OrgAnimal[] }).animals ?? []);
        setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, [speciesFilter, neuterFilter, router]);

  useEffect(() => {
    fetchAnimals();
  }, [fetchAnimals]);

  // Reset visible count when filters change
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [speciesFilter, neuterFilter, protectedFilter]);

  function handleSaved(id: string, updated: Partial<OrgAnimal>) {
    setAnimals((prev) => prev.map((a) => a.id === id ? { ...a, ...updated } : a));
    setExpandedId(null);
  }

  const speciesOptions: Array<{ value: SpeciesFilter; label: string }> = [
    { value: "all", label: "全部" },
    { value: "cat", label: "貓" },
    { value: "dog", label: "狗" },
  ];

  const neuterOptions: Array<{ value: NeuterFilter; label: string }> = [
    { value: "all", label: "全部絕育狀態" },
    { value: "confirmed_neutered", label: "已絕育" },
    { value: "possibly_intact", label: "可能未絕育" },
    { value: "unknown", label: "不明" },
  ];

  const protectedOptions: Array<{ value: ProtectedFilter; label: string }> = [
    { value: "all", label: "全部" },
    { value: "protected", label: "受保護" },
  ];

  // Apply client-side protected filter
  const filtered = protectedFilter === "protected"
    ? animals.filter((a) => a.is_protected)
    : animals;

  const visible = filtered.slice(0, visibleCount);
  const hasMore = filtered.length > visibleCount;

  return (
    <div style={{ padding: "28px 28px 48px" }}>
      {/* Page title */}
      <div style={{ marginBottom: 16, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", margin: 0 }}>動物管理</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <Link
            href="/org/animals/new"
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 14px", borderRadius: 8,
              border: "none", backgroundColor: "var(--ochre)",
              color: "var(--paper)", cursor: "pointer",
              fontFamily: "var(--font-body)", fontSize: 12,
              textDecoration: "none",
            }}
          >
            <Plus size={15} />
            新增建檔
          </Link>
          <Link
            href="/org/animals/ai-import"
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 14px", borderRadius: 8,
              border: "1px solid var(--line)", backgroundColor: "transparent",
              color: "var(--ink-soft)", cursor: "pointer",
              fontFamily: "var(--font-body)", fontSize: 12,
              textDecoration: "none",
            }}
          >
            <UploadSimple size={15} />
            智慧匯入
          </Link>
          <button
            onClick={() => window.open("/api/org/export", "_blank")}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              padding: "8px 14px", borderRadius: 8,
              border: "1px solid var(--line)", backgroundColor: "transparent",
              color: "var(--ink-soft)", cursor: "pointer",
              fontFamily: "var(--font-body)", fontSize: 12,
            }}
          >
            <DownloadSimple size={15} />
            匯出 CSV
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div style={{ marginBottom: 16 }}>
        {/* Species filter */}
        <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
          {speciesOptions.map(({ value, label }) => {
            const active = speciesFilter === value;
            return (
              <button
                key={value}
                onClick={() => { setLoading(true); setExpandedId(null); setSpeciesFilter(value); }}
                style={{
                  padding: "5px 14px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "var(--ochre)" : "var(--line)"}`,
                  backgroundColor: active ? "var(--ochre)" : "transparent",
                  color: active ? "var(--paper)" : "var(--ink-soft)",
                  fontFamily: "var(--font-body)",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Neuter status filter */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
          {neuterOptions.map(({ value, label }) => {
            const active = neuterFilter === value;
            return (
              <button
                key={value}
                onClick={() => { setLoading(true); setExpandedId(null); setNeuterFilter(value); }}
                style={{
                  padding: "4px 12px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "var(--moss)" : "var(--line)"}`,
                  backgroundColor: active ? "var(--moss)" + "22" : "transparent",
                  color: active ? "var(--moss)" : "var(--ink-soft)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Protected filter */}
        <div style={{ display: "flex", gap: 6 }}>
          {protectedOptions.map(({ value, label }) => {
            const active = protectedFilter === value;
            return (
              <button
                key={value}
                onClick={() => setProtectedFilter(value)}
                style={{
                  padding: "4px 12px",
                  borderRadius: 999,
                  border: `1px solid ${active ? "var(--persimmon)" : "var(--line)"}`,
                  backgroundColor: active ? "var(--persimmon)" + "22" : "transparent",
                  color: active ? "var(--persimmon)" : "var(--ink-soft)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                {value === "protected" && <ShieldCheck size={10} weight="fill" />}
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Animal list */}
      <div>
        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} style={{
                height: 80,
                borderRadius: 12,
                border: "1px solid var(--line)",
                backgroundColor: "var(--paper-raised)",
                opacity: 0.5,
              }} />
            ))}
          </div>
        ) : error ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <WarningCircle size={40} color="var(--persimmon)" weight="duotone" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>{error}</p>
            <button
              onClick={() => { setLoading(true); setError(null); fetchAnimals(); }}
              style={{
                padding: "8px 20px",
                borderRadius: 10,
                border: "1px solid var(--persimmon)",
                backgroundColor: "transparent",
                color: "var(--persimmon)",
                fontFamily: "var(--font-body)",
                fontSize: 12,
                cursor: "pointer",
              }}
            >
              再試一次
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 0", textAlign: "center" }}>
            <PawPrint size={40} color="var(--ink-soft)" weight="duotone" />
            <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>
              沒有符合條件的動物
            </p>
          </div>
        ) : (
          <div>
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", marginBottom: 10 }}>
              顯示 {visible.length} / {filtered.length} 筆
            </p>
            {visible.map((animal) => (
              <AnimalRow
                key={animal.id}
                animal={animal}
                expanded={expandedId === animal.id}
                onToggle={() => setExpandedId(expandedId === animal.id ? null : animal.id)}
                onSaved={handleSaved}
              />
            ))}
            {hasMore && (
              <button
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                style={{
                  width: "100%",
                  padding: "12px 0",
                  borderRadius: 10,
                  border: "1px solid var(--line)",
                  backgroundColor: "transparent",
                  color: "var(--ink-soft)",
                  fontFamily: "var(--font-body)",
                  fontSize: 12,
                  cursor: "pointer",
                  marginTop: 6,
                }}
              >
                顯示更多（還有 {filtered.length - visibleCount} 筆）
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
