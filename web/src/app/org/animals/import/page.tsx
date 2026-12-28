"use client";

export const dynamic = "force-dynamic";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CaretLeft, DownloadSimple, UploadSimple, CheckCircle, Warning } from "@phosphor-icons/react";

const CSV_TEMPLATE = `species,name,ear_notch,sex,coat_color,neuter_status,microchip,marks
cat,小花,left,female,橘白相間,confirmed_neutered,,
dog,,none,unknown,全黑,possibly_intact,,後腿有疤
cat,阿黑,right,male,全黑,unknown,900123456789012,`;

const FIELD_DOCS = [
  { col: "species", required: true, values: "cat / dog" },
  { col: "name", required: false, values: "任意文字" },
  { col: "ear_notch", required: true, values: "left / right / none / unclear" },
  { col: "sex", required: false, values: "male / female / unknown（空白視為 unknown）" },
  { col: "coat_color", required: false, values: "任意文字描述" },
  { col: "neuter_status", required: true, values: "confirmed_neutered / confirmed_intact / possibly_intact / unknown" },
  { col: "microchip", required: false, values: "15 碼晶片號碼" },
  { col: "marks", required: false, values: "特徵備註" },
];

function downloadTemplate() {
  const blob = new Blob([CSV_TEMPLATE], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "langji-import-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function OrgAnimalImportPage() {
  const router = useRouter();
  const [csvText, setCsvText] = useState("");
  const [preview, setPreview] = useState<string[][] | null>(null);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: { row: number; reason: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const text = ev.target?.result as string;
      setCsvText(text);
      const lines = text.split("\n").map(l => l.trim()).filter(Boolean).slice(0, 6);
      setPreview(lines.map(l => l.split(",")));
      setResult(null);
      setError(null);
    };
    reader.readAsText(file, "utf-8");
  }

  async function handleImport() {
    if (!csvText.trim()) return;
    setImporting(true);
    setError(null);
    try {
      const res = await fetch("/api/org/animals/import", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: csvText,
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "匯入失敗"); return; }
      setResult(data);
    } catch {
      setError("網路錯誤，請重試");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div style={{ padding: "24px 28px 60px", maxWidth: 700 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
        <Link href="/org/animals" style={{ color: "var(--ink-soft)", display: "flex" }}>
          <CaretLeft size={20} />
        </Link>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", margin: 0 }}>
          CSV 批次匯入
        </h1>
      </div>

      {/* Template download */}
      <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", padding: 20, marginBottom: 24 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 12 }}>欄位說明</h2>
        <div style={{ overflowX: "auto", marginBottom: 16 }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "var(--font-mono)", fontSize: 12 }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--line)" }}>
                <th style={thStyle}>欄位</th>
                <th style={thStyle}>必填</th>
                <th style={thStyle}>可接受值</th>
              </tr>
            </thead>
            <tbody>
              {FIELD_DOCS.map(f => (
                <tr key={f.col} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={tdStyle}>{f.col}</td>
                  <td style={{ ...tdStyle, color: f.required ? "var(--persimmon)" : "var(--ink-soft)" }}>
                    {f.required ? "必填" : "選填"}
                  </td>
                  <td style={{ ...tdStyle, color: "var(--ink-soft)" }}>{f.values}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          onClick={downloadTemplate}
          style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "8px 14px", borderRadius: 8,
            border: "1px solid var(--line)", backgroundColor: "transparent",
            color: "var(--ink-soft)", cursor: "pointer",
            fontFamily: "var(--font-body)", fontSize: 12,
          }}
        >
          <DownloadSimple size={15} />
          下載範例 CSV
        </button>
      </div>

      {/* Upload */}
      <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", padding: 20, marginBottom: 20 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 14 }}>上傳 CSV</h2>
        <label style={{
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          gap: 10, padding: "32px 20px",
          borderRadius: 10, border: "2px dashed var(--line)",
          cursor: "pointer", backgroundColor: "var(--paper)",
        }}>
          <UploadSimple size={28} color="var(--ink-soft)" />
          <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)" }}>
            {csvText ? "已選取檔案，點此更換" : "點此選取 CSV 檔案"}
          </span>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} style={{ display: "none" }} />
        </label>
      </div>

      {/* Preview */}
      {preview && (
        <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", padding: 20, marginBottom: 20 }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 12 }}>
            預覽（前 5 筆）
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontFamily: "var(--font-mono)", fontSize: 12 }}>
              <tbody>
                {preview.map((row, i) => (
                  <tr key={i} style={{ borderBottom: "1px solid var(--line)" }}>
                    {row.map((cell, j) => (
                      <td key={j} style={{ ...tdStyle, fontWeight: i === 0 ? 600 : 400 }}>{cell || "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Result */}
      {result && (
        <div style={{
          borderRadius: 12, border: `1px solid ${result.skipped > 0 ? "var(--ochre)" : "var(--moss)"}`,
          backgroundColor: "var(--paper-raised)", padding: 20, marginBottom: 20,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            {result.skipped > 0 ? <Warning size={20} color="var(--ochre)" weight="fill" /> : <CheckCircle size={20} color="var(--moss)" weight="fill" />}
            <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", margin: 0 }}>匯入完成</h2>
          </div>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--moss)", marginBottom: 4 }}>
            成功匯入 {result.imported} 筆
          </p>
          {result.skipped > 0 && (
            <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--persimmon)", marginBottom: 8 }}>
              略過 {result.skipped} 筆（格式錯誤）
            </p>
          )}
          {result.errors.map(e => (
            <p key={e.row} style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
              第 {e.row} 列：{e.reason}
            </p>
          ))}
          {result.imported > 0 && (
            <button
              onClick={() => router.push("/org/animals")}
              style={{
                marginTop: 14, padding: "10px 20px", borderRadius: 10,
                border: "none", backgroundColor: "var(--moss)",
                color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14, cursor: "pointer",
              }}
            >
              查看動物清單
            </button>
          )}
        </div>
      )}

      {error && (
        <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--persimmon)", marginBottom: 16 }}>{error}</p>
      )}

      {csvText && !result && (
        <button
          onClick={handleImport}
          disabled={importing}
          style={{
            width: "100%", padding: "14px", borderRadius: 12,
            border: "none", backgroundColor: importing ? "var(--line)" : "var(--ochre)",
            color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 14,
            cursor: importing ? "not-allowed" : "pointer",
          }}
        >
          {importing ? "匯入中…" : "確認匯入"}
        </button>
      )}
    </div>
  );
}

const thStyle: React.CSSProperties = {
  textAlign: "left", padding: "8px 12px",
  color: "var(--ink-soft)", fontWeight: 600, whiteSpace: "nowrap",
};
const tdStyle: React.CSSProperties = {
  padding: "8px 12px", color: "var(--ink)", verticalAlign: "top",
};
