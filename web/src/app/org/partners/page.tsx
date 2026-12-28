"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import { Stethoscope, Warehouse, Plus, X, Check, ToggleLeft, ToggleRight } from "@phosphor-icons/react";

interface Partner {
  id: string;
  name: string;
  type: "vet" | "station";
  address: string | null;
  phone: string | null;
  opening_hours: string | null;
  active: boolean;
}

type TabType = "vet" | "station";

const TAB_LABELS: Record<TabType, string> = { vet: "獸醫院", station: "借籠點" };
const TAB_ICONS: Record<TabType, React.FC<{ size: number; color: string; weight?: "regular" | "fill" | "duotone" }>> = {
  vet: Stethoscope,
  station: Warehouse,
};

function formatDate(ts: string) {
  return new Date(ts).toLocaleDateString("zh-TW");
}

export default function OrgPartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<TabType>("vet");
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  // Add form state
  const [addName, setAddName] = useState("");
  const [addAddress, setAddAddress] = useState("");
  const [addPhone, setAddPhone] = useState("");
  const [addHours, setAddHours] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const r = await fetch("/api/org/partners");
        const d = await r.json();
        setPartners(d.partners ?? []);
      } catch {
        setError("載入失敗");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const filtered = partners.filter(p => p.type === tab);

  async function handleAdd() {
    if (!addName.trim()) { setAddError("請填寫名稱"); return; }
    setSaving(true); setAddError(null);
    try {
      const res = await fetch("/api/org/partners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: addName.trim(), type: tab, address: addAddress.trim() || null, phone: addPhone.trim() || null, opening_hours: addHours.trim() || null }),
      });
      const json = await res.json();
      if (!res.ok) { setAddError(json.error ?? "新增失敗"); return; }
      const newPartner: Partner = { id: json.id, name: addName.trim(), type: tab, address: addAddress.trim() || null, phone: addPhone.trim() || null, opening_hours: addHours.trim() || null, active: true };
      setPartners(prev => [...prev, newPartner]);
      setShowAdd(false); setAddName(""); setAddAddress(""); setAddPhone(""); setAddHours("");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(partner: Partner) {
    setToggling(partner.id);
    const res = await fetch(`/api/org/partners/${partner.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !partner.active }),
    });
    if (res.ok) {
      setPartners(prev => prev.map(p => p.id === partner.id ? { ...p, active: !p.active } : p));
    }
    setToggling(null);
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/org/partners/${id}`, { method: "DELETE" });
    if (res.ok) setPartners(prev => prev.filter(p => p.id !== id));
  }

  const TabIcon = TAB_ICONS[tab];

  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 760 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>夥伴管理</h1>
        <button
          onClick={() => { setShowAdd(true); setAddError(null); }}
          style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 16px", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: "pointer", minHeight: 40 }}
        >
          <Plus size={15} weight="bold" />新增
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        {(["vet", "station"] as TabType[]).map(t => (
          <button key={t} onClick={() => setTab(t)}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: "var(--radius-btn)", border: `1px solid ${tab === t ? "var(--moss)" : "var(--line)"}`, backgroundColor: tab === t ? "rgba(47,93,80,0.08)" : "transparent", color: tab === t ? "var(--moss)" : "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 14, cursor: "pointer", minHeight: 36 }}>
            {t === "vet" ? <Stethoscope size={15} /> : <Warehouse size={15} />}
            {TAB_LABELS[t]}
            <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, opacity: 0.8 }}>
              {partners.filter(p => p.type === t).length}
            </span>
          </button>
        ))}
      </div>

      {/* Add form */}
      {showAdd && (
        <div style={{ marginBottom: 20, padding: 16, borderRadius: 12, border: "1px solid var(--moss)", backgroundColor: "rgba(47,93,80,0.04)" }}>
          <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 12 }}>新增{TAB_LABELS[tab]}</p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input value={addName} onChange={e => setAddName(e.target.value)} placeholder="名稱（必填）"
              style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line)", fontFamily: "var(--font-body)", fontSize: 14, backgroundColor: "var(--paper)", color: "var(--ink)", outline: "none" }} />
            <input value={addAddress} onChange={e => setAddAddress(e.target.value)} placeholder="地址"
              style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line)", fontFamily: "var(--font-body)", fontSize: 14, backgroundColor: "var(--paper)", color: "var(--ink)", outline: "none" }} />
            <input value={addPhone} onChange={e => setAddPhone(e.target.value)} placeholder="電話"
              style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line)", fontFamily: "var(--font-body)", fontSize: 14, backgroundColor: "var(--paper)", color: "var(--ink)", outline: "none" }} />
            <input value={addHours} onChange={e => setAddHours(e.target.value)} placeholder="營業時間（選填）"
              style={{ padding: "9px 12px", borderRadius: 8, border: "1px solid var(--line)", fontFamily: "var(--font-body)", fontSize: 14, backgroundColor: "var(--paper)", color: "var(--ink)", outline: "none" }} />
          </div>
          {addError && <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--persimmon)", marginTop: 8 }}>{addError}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <button onClick={handleAdd} disabled={saving}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 18px", borderRadius: "var(--radius-btn)", border: "none", backgroundColor: "var(--moss)", color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: saving ? "not-allowed" : "pointer", opacity: saving ? 0.6 : 1, minHeight: 40 }}>
              <Check size={15} weight="bold" />{saving ? "儲存中…" : "儲存"}
            </button>
            <button onClick={() => { setShowAdd(false); setAddError(null); }}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: "var(--radius-btn)", border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 14, cursor: "pointer", minHeight: 40 }}>
              <X size={14} />取消
            </button>
          </div>
        </div>
      )}

      {/* Partner list */}
      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[0, 1, 2].map(i => <div key={i} style={{ height: 72, borderRadius: 12, backgroundColor: "var(--line)", opacity: 0.4 }} />)}
        </div>
      ) : error ? (
        <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--persimmon)" }}>{error}</p>
      ) : filtered.length === 0 ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12, padding: "48px 24px", borderRadius: 16, border: "1px dashed var(--line)", backgroundColor: "var(--paper-raised)", textAlign: "center" }}>
          <TabIcon size={36} color="var(--ink-soft)" weight="duotone" />
          <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>尚無{TAB_LABELS[tab]}</p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {filtered.map(p => (
            <div key={p.id} style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "14px 16px", borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", opacity: p.active ? 1 : 0.6 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <span style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)" }}>{p.name}</span>
                  {!p.active && (
                    <span style={{ padding: "1px 7px", borderRadius: 999, backgroundColor: "var(--line)", fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>停用</span>
                  )}
                </div>
                {p.address && <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", margin: "2px 0" }}>{p.address}</p>}
                {p.phone && <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", margin: 0 }}>{p.phone}</p>}
              </div>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                <button onClick={() => handleToggle(p)} disabled={toggling === p.id} title={p.active ? "停用" : "啟用"}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: 8, border: "1px solid var(--line)", backgroundColor: "transparent", cursor: "pointer", color: p.active ? "var(--moss)" : "var(--ink-soft)", opacity: toggling === p.id ? 0.5 : 1 }}>
                  {p.active ? <ToggleRight size={18} weight="fill" /> : <ToggleLeft size={18} />}
                </button>
                <button onClick={() => handleDelete(p.id)} title="刪除"
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 36, height: 36, borderRadius: 8, border: "1px solid var(--line)", backgroundColor: "transparent", cursor: "pointer", color: "var(--persimmon)" }}>
                  <X size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", marginTop: 24 }}>
        共 {filtered.length} 筆{TAB_LABELS[tab]}
      </p>
    </div>
  );
}
