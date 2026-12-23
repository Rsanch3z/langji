"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Plus, PencilSimple, Trash, X, Check, WarningCircle } from "@phosphor-icons/react";

type AnnouncementKind = "education" | "emergency" | "tnr_event" | "adoption" | "notice";

interface Announcement {
  id: string;
  kind: AnnouncementKind;
  title: string;
  body: string;
  area: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

const KIND_LABELS: Record<AnnouncementKind, string> = {
  education: "宣導教育",
  emergency: "緊急通報",
  tnr_event: "TNR 活動",
  adoption: "認養資訊",
  notice: "一般公告",
};

// Teal/moss for education, persimmon/red for emergency, ochre/amber for tnr_event,
// moss for adoption, ink-soft/gray for notice
const KIND_COLORS: Record<AnnouncementKind, string> = {
  education: "#2a9d8f",   // teal (distinct from moss green)
  emergency: "var(--persimmon)",
  tnr_event: "var(--ochre)",
  adoption: "var(--moss)",
  notice: "var(--ink-soft)",
};

interface FormState {
  kind: AnnouncementKind;
  title: string;
  body: string;
  area: string;
  starts_at: string;
  ends_at: string;
  is_published: boolean;
}

const EMPTY_FORM: FormState = {
  kind: "notice",
  title: "",
  body: "",
  area: "",
  starts_at: "",
  ends_at: "",
  is_published: false,
};

function KindBadge({ kind }: { kind: AnnouncementKind }) {
  const color = KIND_COLORS[kind];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "2px 8px",
        borderRadius: 6,
        fontSize: 11,
        fontFamily: "var(--font-mono)",
        fontWeight: 600,
        color: color,
        backgroundColor: color + "1a",
        border: `1px solid ${color}33`,
        whiteSpace: "nowrap",
      }}
    >
      {KIND_LABELS[kind]}
    </span>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("zh-TW", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
}

function AnnouncePageContent() {
  const searchParams = useSearchParams();
  const animalIdParam = searchParams.get("animal_id");
  const kindParam = searchParams.get("kind") as AnnouncementKind | null;

  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Publishing toggle state
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/org/announcements");
      if (!res.ok) throw new Error("載入失敗");
      const data = await res.json();
      setAnnouncements(data.announcements ?? []);
    } catch {
      setError("無法載入宣導列表");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAnnouncements();
  }, [fetchAnnouncements]);

  // If navigated from animal detail page, pre-open the form with pre-filled kind
  useEffect(() => {
    if (animalIdParam && !showForm) {
      const validKinds: AnnouncementKind[] = ["education", "emergency", "tnr_event", "adoption", "notice"];
      const preKind = kindParam && validKinds.includes(kindParam) ? kindParam : "notice";
      setEditingId(null);
      setForm({ ...EMPTY_FORM, kind: preKind });
      setFormError(null);
      setShowForm(true);
    }
    // Only run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openNewForm() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setShowForm(true);
  }

  function openEditForm(a: Announcement) {
    setEditingId(a.id);
    setForm({
      kind: a.kind,
      title: a.title,
      body: a.body,
      area: a.area ?? "",
      starts_at: a.starts_at ? a.starts_at.slice(0, 16) : "",
      ends_at: a.ends_at ? a.ends_at.slice(0, 16) : "",
      is_published: a.is_published,
    });
    setFormError(null);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) {
      setFormError("標題和內容為必填");
      return;
    }
    setSubmitting(true);
    setFormError(null);

    const payload = {
      kind: form.kind,
      title: form.title.trim(),
      body: form.body.trim(),
      area: form.area.trim() || undefined,
      starts_at: form.starts_at || undefined,
      ends_at: form.ends_at || undefined,
      is_published: form.is_published,
    };

    try {
      const url = editingId
        ? `/api/org/announcements/${editingId}`
        : "/api/org/announcements";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "儲存失敗");
      }
      await fetchAnnouncements();
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "儲存失敗");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("確定要刪除這則宣導？")) return;
    try {
      const res = await fetch(`/api/org/announcements/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("刪除失敗");
      await fetchAnnouncements();
    } catch {
      alert("刪除失敗，請再試一次");
    }
  }

  async function handleTogglePublish(a: Announcement) {
    if (togglingId) return;
    setTogglingId(a.id);
    try {
      const res = await fetch(`/api/org/announcements/${a.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_published: !a.is_published }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        alert(d.error ?? "操作失敗");
        return;
      }
      setAnnouncements((prev) =>
        prev.map((item) =>
          item.id === a.id ? { ...item, is_published: !item.is_published } : item
        )
      );
    } catch {
      alert("網路錯誤，請再試一次");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div style={{ padding: "28px 24px", maxWidth: 800 }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 24,
        }}
      >
        <div>
          <h1
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: 22,
              color: "var(--ink)",
              margin: 0,
            }}
          >
            宣導管理
          </h1>
          <p
            style={{
              fontFamily: "var(--font-body)",
              fontSize: 13,
              color: "var(--ink-soft)",
              marginTop: 4,
            }}
          >
            發布機構宣導、緊急通報與活動資訊
          </p>
        </div>
        <button
          onClick={openNewForm}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 14px",
            borderRadius: 8,
            backgroundColor: "var(--moss)",
            color: "var(--paper)",
            border: "none",
            cursor: "pointer",
            fontFamily: "var(--font-body)",
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <Plus size={15} weight="bold" />
          新增宣導
        </button>
      </div>

      {/* "From animal page" notice */}
      {animalIdParam && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 14px",
            borderRadius: 8,
            backgroundColor: "var(--ochre)1a",
            border: "1px solid var(--ochre)44",
            marginBottom: 16,
          }}
        >
          <WarningCircle size={15} color="var(--ochre)" weight="fill" />
          <span
            style={{
              fontFamily: "var(--font-body)",
              fontSize: 13,
              color: "var(--ochre)",
            }}
          >
            從動物頁面跳轉：動物 ID {animalIdParam.slice(0, 8)}…
          </span>
        </div>
      )}

      {/* Inline form */}
      {showForm && (
        <div
          style={{
            backgroundColor: "var(--paper-raised)",
            border: "1px solid var(--line)",
            borderRadius: 12,
            padding: "20px 20px",
            marginBottom: 24,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 16,
            }}
          >
            <h2
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: 15,
                color: "var(--ink)",
                margin: 0,
              }}
            >
              {editingId ? "編輯宣導" : "新增宣導"}
            </h2>
            <button
              onClick={closeForm}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "var(--ink-soft)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <X size={18} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div style={{ display: "grid", gap: 14 }}>
              {/* Kind */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-body)",
                    fontSize: 12,
                    color: "var(--ink-soft)",
                    marginBottom: 4,
                  }}
                >
                  類型
                </label>
                <select
                  value={form.kind}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, kind: e.target.value as AnnouncementKind }))
                  }
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    backgroundColor: "var(--paper)",
                    color: "var(--ink)",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                  }}
                >
                  {(Object.keys(KIND_LABELS) as AnnouncementKind[]).map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Title */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-body)",
                    fontSize: 12,
                    color: "var(--ink-soft)",
                    marginBottom: 4,
                  }}
                >
                  標題
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="宣導標題"
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    backgroundColor: "var(--paper)",
                    color: "var(--ink)",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Body */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-body)",
                    fontSize: 12,
                    color: "var(--ink-soft)",
                    marginBottom: 4,
                  }}
                >
                  內容
                </label>
                <textarea
                  value={form.body}
                  onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                  placeholder="宣導內容"
                  rows={4}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    backgroundColor: "var(--paper)",
                    color: "var(--ink)",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                    resize: "vertical",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Area (optional) */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontFamily: "var(--font-body)",
                    fontSize: 12,
                    color: "var(--ink-soft)",
                    marginBottom: 4,
                  }}
                >
                  地區（選填）
                </label>
                <input
                  type="text"
                  value={form.area}
                  onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                  placeholder="例：台北市大安區"
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: 8,
                    border: "1px solid var(--line)",
                    backgroundColor: "var(--paper)",
                    color: "var(--ink)",
                    fontFamily: "var(--font-body)",
                    fontSize: 13,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Date range */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      color: "var(--ink-soft)",
                      marginBottom: 4,
                    }}
                  >
                    開始時間（選填）
                  </label>
                  <input
                    type="datetime-local"
                    value={form.starts_at}
                    onChange={(e) => setForm((f) => ({ ...f, starts_at: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: "1px solid var(--line)",
                      backgroundColor: "var(--paper)",
                      color: "var(--ink)",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
                <div>
                  <label
                    style={{
                      display: "block",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      color: "var(--ink-soft)",
                      marginBottom: 4,
                    }}
                  >
                    結束時間（選填）
                  </label>
                  <input
                    type="datetime-local"
                    value={form.ends_at}
                    onChange={(e) => setForm((f) => ({ ...f, ends_at: e.target.value }))}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: 8,
                      border: "1px solid var(--line)",
                      backgroundColor: "var(--paper)",
                      color: "var(--ink)",
                      fontFamily: "var(--font-body)",
                      fontSize: 12,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </div>

              {/* Publish toggle */}
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  cursor: "pointer",
                  fontFamily: "var(--font-body)",
                  fontSize: 13,
                  color: "var(--ink)",
                }}
              >
                <input
                  type="checkbox"
                  checked={form.is_published}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_published: e.target.checked }))
                  }
                />
                立即發布
              </label>
            </div>

            {formError && (
              <p
                style={{
                  fontFamily: "var(--font-body)",
                  fontSize: 12,
                  color: "var(--persimmon)",
                  marginTop: 10,
                }}
              >
                {formError}
              </p>
            )}

            <div style={{ display: "flex", gap: 8, marginTop: 16, justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={closeForm}
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--line)",
                  backgroundColor: "transparent",
                  color: "var(--ink-soft)",
                  cursor: "pointer",
                  fontFamily: "var(--font-body)",
                  fontSize: 13,
                }}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={submitting}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 5,
                  padding: "7px 14px",
                  borderRadius: 8,
                  backgroundColor: submitting ? "var(--ink-soft)" : "var(--moss)",
                  color: "var(--paper)",
                  border: "none",
                  cursor: submitting ? "not-allowed" : "pointer",
                  fontFamily: "var(--font-body)",
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <Check size={14} weight="bold" />
                {submitting ? "儲存中…" : "儲存"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* List */}
      {loading ? (
        <p
          style={{
            fontFamily: "var(--font-body)",
            fontSize: 13,
            color: "var(--ink-soft)",
            textAlign: "center",
            padding: "32px 0",
          }}
        >
          載入中…
        </p>
      ) : error ? (
        <p
          style={{
            fontFamily: "var(--font-body)",
            fontSize: 13,
            color: "var(--persimmon)",
            textAlign: "center",
            padding: "32px 0",
          }}
        >
          {error}
        </p>
      ) : announcements.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "48px 0",
            color: "var(--ink-soft)",
          }}
        >
          <p style={{ fontFamily: "var(--font-body)", fontSize: 14 }}>
            目前沒有宣導，點擊「新增宣導」開始建立。
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {announcements.map((a) => (
            <div
              key={a.id}
              style={{
                backgroundColor: "var(--paper-raised)",
                border: "1px solid var(--line)",
                borderRadius: 10,
                padding: "14px 16px",
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
              }}
            >
              {/* Content */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: 4,
                  }}
                >
                  <KindBadge kind={a.kind} />
                  {/* Publish toggle button */}
                  <button
                    onClick={() => handleTogglePublish(a)}
                    disabled={togglingId === a.id}
                    title={a.is_published ? "點擊取消發布" : "點擊發布"}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      padding: "2px 8px",
                      borderRadius: 5,
                      fontSize: 11,
                      fontFamily: "var(--font-mono)",
                      color: a.is_published ? "var(--moss)" : "var(--ink-soft)",
                      backgroundColor: a.is_published
                        ? "var(--moss)1a"
                        : "var(--paper)",
                      border: `1px solid ${a.is_published ? "var(--moss)44" : "var(--line)"}`,
                      cursor: togglingId === a.id ? "not-allowed" : "pointer",
                      opacity: togglingId === a.id ? 0.6 : 1,
                      transition: "opacity 0.15s",
                    }}
                  >
                    {a.is_published ? (
                      <>
                        <Check size={10} weight="bold" />
                        已發布
                      </>
                    ) : (
                      "草稿"
                    )}
                  </button>
                </div>
                <p
                  style={{
                    fontFamily: "var(--font-body)",
                    fontSize: 14,
                    fontWeight: 600,
                    color: "var(--ink)",
                    margin: "0 0 4px",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {a.title}
                </p>
                <div
                  style={{
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  {a.area && (
                    <span
                      style={{
                        fontFamily: "var(--font-body)",
                        fontSize: 12,
                        color: "var(--ink-soft)",
                      }}
                    >
                      {a.area}
                    </span>
                  )}
                  {(a.starts_at || a.ends_at) && (
                    <span
                      style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: 11,
                        color: "var(--ink-soft)",
                      }}
                    >
                      {formatDate(a.starts_at)}
                      {a.starts_at && a.ends_at ? " – " : ""}
                      {formatDate(a.ends_at)}
                    </span>
                  )}
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 11,
                      color: "var(--ink-soft)",
                    }}
                  >
                    {formatDate(a.created_at)}
                  </span>
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: "flex", gap: 4, flexShrink: 0 }}>
                <button
                  onClick={() => openEditForm(a)}
                  title="編輯"
                  style={{
                    padding: "5px 7px",
                    borderRadius: 7,
                    border: "1px solid var(--line)",
                    backgroundColor: "transparent",
                    color: "var(--ink-soft)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <PencilSimple size={14} />
                </button>
                <button
                  onClick={() => handleDelete(a.id)}
                  title="刪除"
                  style={{
                    padding: "5px 7px",
                    borderRadius: 7,
                    border: "1px solid var(--line)",
                    backgroundColor: "transparent",
                    color: "var(--persimmon)",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                  }}
                >
                  <Trash size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AnnouncePage() {
  return (
    <Suspense fallback={
      <div style={{ padding: "28px 24px" }}>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)" }}>
          載入中…
        </p>
      </div>
    }>
      <AnnouncePageContent />
    </Suspense>
  );
}
