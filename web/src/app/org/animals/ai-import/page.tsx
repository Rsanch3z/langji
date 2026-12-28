"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CaretLeft, UploadSimple, CheckCircle, Warning, ArrowRight } from "@phosphor-icons/react";

// ── 同義詞對應表 ──────────────────────────────────────────────

type SystemField = "species" | "name" | "ear_notch" | "sex" | "coat_color" | "neuter_status" | "microchip" | "marks" | "(略過)";

const FIELD_ALIASES: Record<SystemField, string[]> = {
  // 政府開放資料欄位名：animal_kind / animal_Variety 也對應到 species
  species:       ["種類","物種","貓狗","cat_dog","type","動物種類","犬貓","animal_type","species",
                  "animal_kind","animalkind","種","類別","動物類別"],
  name:          ["名字","名稱","暱稱","動物名","姓名","animal_name","nickname","name",
                  "animal_title","animaltitle","稱呼"],
  ear_notch:     ["耳剪","耳缺","耳朵剪","tnr標記","耳剪標記","ear_cut","ear_tip","ear_notch","耳標",
                  "tnr","剪耳","剪耳狀態"],
  sex:           ["性別","公母","gender","sex","animal_sex","animalsex","性"],
  coat_color:    ["毛色","顏色","毛的顏色","外觀","color","fur_color","coat_color","coat","毛",
                  "animal_colour","animalcolour","體色","花色"],
  neuter_status: ["絕育狀態","絕育","是否絕育","neutered","neuter","結紮","neuter_status","絕育情況",
                  "animal_sterilization","animalsterilization","是否結紮","結紮狀態","去勢"],
  microchip:     ["晶片","晶片號碼","晶片號","chip","microchip_number","chip_number","microchip",
                  "晶片植入","晶片編號","chip_id","頸牌號碼"],
  marks:         ["特徵","備註","備注","其他","notes","remarks","description","描述","marks","特殊標記",
                  "animal_remark","animalremark","其他說明","體型備註","品種","animal_variety","動物品種"],
  "(略過)":      [],
};

const VALUE_MAP: Record<string, Record<string, string>> = {
  species: {
    // 中文
    貓:"cat", 貓咪:"cat", 喵:"cat", 貓貓:"cat",
    狗:"dog", 狗狗:"dog", 汪:"dog", 犬:"dog", 犬隻:"dog",
    // 政府資料格式
    cat:"cat", dog:"dog",
  },
  ear_notch: {
    // 中文自然語言
    左耳剪:"left", 左剪:"left", 左耳缺:"left", 左耳:"left", 左:"left",
    右耳剪:"right", 右剪:"right", 右耳缺:"right", 右耳:"right", 右:"right",
    無:"none", 沒有:"none", 無耳剪:"none", 無剪:"none", 未剪:"none",
    不確定:"unclear", 不明:"unclear", 不清楚:"unclear", 未知:"unclear", 看不清楚:"unclear",
    // 英文
    left:"left", l:"left", right:"right", r:"right",
    none:"none", no:"none", unclear:"unclear", unknown:"unclear",
  },
  neuter_status: {
    // 政府格式 T/F/N = 是/否/未輸入
    t:"confirmed_neutered", f:"confirmed_intact", n:"unknown",
    // 中文
    已絕育:"confirmed_neutered", 絕育:"confirmed_neutered", 已結紮:"confirmed_neutered",
    結紮:"confirmed_neutered", 去勢:"confirmed_neutered", 是:"confirmed_neutered",
    未絕育:"confirmed_intact", 未結紮:"confirmed_intact", 否:"confirmed_intact",
    可能未絕育:"possibly_intact", 疑似未絕育:"possibly_intact", 疑似:"possibly_intact",
    不明:"unknown", 不知道:"unknown", 不確定:"unknown", 未輸入:"unknown",
    // 英文
    confirmed_neutered:"confirmed_neutered", neutered:"confirmed_neutered",
    yes:"confirmed_neutered", "true":"confirmed_neutered", "1":"confirmed_neutered",
    confirmed_intact:"confirmed_intact", intact:"confirmed_intact",
    no:"confirmed_intact", "false":"confirmed_intact", "0":"confirmed_intact",
    possibly_intact:"possibly_intact", possibly:"possibly_intact",
    unknown:"unknown",
  },
  sex: {
    // 政府格式 M/F
    m:"male", f:"female",
    // 中文
    公:"male", 雄:"male", 公的:"male", 公貓:"male", 公狗:"male",
    母:"female", 雌:"female", 母的:"female", 母貓:"female", 母狗:"female",
    不明:"unknown", 未知:"unknown", 不確定:"unknown", 不詳:"unknown",
    // 英文
    male:"male", female:"female", unknown:"unknown",
  },
};

const SYSTEM_FIELDS: SystemField[] = ["species","name","ear_notch","sex","coat_color","neuter_status","microchip","marks","(略過)"];
const FIELD_LABELS: Record<SystemField, string> = {
  species: "種類*", name: "名字", ear_notch: "耳剪*", sex: "性別",
  coat_color: "毛色", neuter_status: "絕育狀態*", microchip: "晶片號碼", marks: "特徵備註", "(略過)": "（略過）",
};

function normalizeKey(s: string) {
  return s.toLowerCase().replace(/[\s_\-]/g, "");
}

function matchField(header: string): SystemField {
  const key = normalizeKey(header);
  for (const [field, aliases] of Object.entries(FIELD_ALIASES) as [SystemField, string[]][]) {
    if (field === "(略過)") continue;
    if (aliases.some(a => normalizeKey(a) === key)) return field;
  }
  return "(略過)";
}

function normalizeValue(field: SystemField, raw: string): string {
  if (!raw) return "";
  const map = VALUE_MAP[field];
  if (!map) return raw;
  return map[normalizeKey(raw)] ?? raw;
}

function parseCsv(text: string): string[][] {
  return text.split("\n").map(line => {
    const cols: string[] = [];
    let cur = "", inQ = false;
    for (const ch of line) {
      if (ch === '"') { inQ = !inQ; continue; }
      if (ch === "," && !inQ) { cols.push(cur.trim()); cur = ""; continue; }
      cur += ch;
    }
    cols.push(cur.trim());
    return cols;
  }).filter(r => r.some(c => c));
}

function toCsvLine(cols: string[]) {
  return cols.map(c => (c.includes(",") ? `"${c}"` : c)).join(",");
}

// ── 元件 ─────────────────────────────────────────────────────

export default function OrgAiImportPage() {
  const router = useRouter();
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<SystemField[]>([]);
  const [step, setStep] = useState<"upload" | "map" | "preview" | "done">("upload");
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<{ imported: number; skipped: number; errors: { row: number; reason: string }[] } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleFile = useCallback((file: File) => {
    const reader = new FileReader();
    reader.onload = e => {
      const text = e.target?.result as string;
      const parsed = parseCsv(text);
      if (parsed.length < 2) return;
      setRows(parsed);
      setMapping(parsed[0].map(h => matchField(h)));
      setStep("map");
    };
    reader.readAsText(file, "utf-8");
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  // Build preview rows with normalised values
  const header = rows[0] ?? [];
  const dataRows = rows.slice(1, 6); // first 5 for preview

  const mappedHeader = SYSTEM_FIELDS.filter(f => f !== "(略過)" && mapping.includes(f));

  function buildOutputCsv() {
    const outHeader = ["species","name","ear_notch","sex","coat_color","neuter_status","microchip","marks"];
    const outRows = rows.slice(1).map(row => {
      const obj: Record<string, string> = {};
      header.forEach((_h, i) => {
        const field = mapping[i];
        if (field && field !== "(略過)") {
          obj[field] = normalizeValue(field, row[i] ?? "");
        }
      });
      return outHeader.map(f => obj[f] ?? "");
    });
    return [toCsvLine(outHeader), ...outRows.map(toCsvLine)].join("\n");
  }

  async function handleImport() {
    setImporting(true);
    setImportError(null);
    try {
      const csv = buildOutputCsv();
      const res = await fetch("/api/org/animals/import", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: csv,
      });
      const data = await res.json();
      if (!res.ok) { setImportError(data.error ?? "匯入失敗"); return; }
      setResult(data);
      setStep("done");
    } catch {
      setImportError("網路錯誤，請重試");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div style={{ padding: "24px 28px 60px", maxWidth: 800 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <Link href="/org/animals" style={{ color: "var(--ink-soft)", display: "flex" }}>
          <CaretLeft size={20} />
        </Link>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", margin: 0 }}>
          智慧匯入
        </h1>
      </div>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--ink-soft)", marginBottom: 24, lineHeight: 1.6 }}>
        上傳任意格式的 CSV，系統自動辨識欄位並轉換成統一格式。
      </p>

      {/* Step indicators */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 28, fontFamily: "var(--font-mono)", fontSize: 12 }}>
        {(["upload","map","preview","done"] as const).map((s, i) => {
          const labels = ["上傳","對應欄位","預覽","完成"];
          const active = s === step;
          const done = ["upload","map","preview","done"].indexOf(step) > i;
          return (
            <span key={s} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{
                padding: "2px 10px", borderRadius: 999,
                backgroundColor: done ? "var(--moss)" : active ? "var(--ochre)" : "var(--line)",
                color: done || active ? "var(--paper)" : "var(--ink-soft)",
              }}>
                {labels[i]}
              </span>
              {i < 3 && <ArrowRight size={12} color="var(--ink-soft)" />}
            </span>
          );
        })}
      </div>

      {/* ── Step 1: Upload ── */}
      {step === "upload" && (
        <label
          onDrop={handleDrop}
          onDragOver={e => e.preventDefault()}
          style={{
            display: "flex", flexDirection: "column", alignItems: "center",
            justifyContent: "center", gap: 12, padding: "48px 24px",
            borderRadius: 14, border: "2px dashed var(--line)",
            backgroundColor: "var(--paper-raised)", cursor: "pointer",
          }}
        >
          <UploadSimple size={36} color="var(--ink-soft)" />
          <p style={{ fontFamily: "var(--font-body)", fontSize: 15, color: "var(--ink)", margin: 0 }}>
            點此選取 CSV 或拖曳到這裡
          </p>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)", margin: 0 }}>
            支援任意欄位名稱，中英文皆可
          </p>
          <input type="file" accept=".csv,text/csv" style={{ display: "none" }}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
        </label>
      )}

      {/* ── Step 2: Column mapping ── */}
      {step === "map" && (
        <div>
          <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden", marginBottom: 20 }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>
              <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)", margin: 0 }}>
                欄位對應
              </h2>
              <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginTop: 4, marginBottom: 0 }}>
                系統已自動辨識，請確認或手動調整
              </p>
            </div>
            <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
              {header.map((h, i) => {
                const matched = mapping[i] !== "(略過)";
                return (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                      flex: 1, padding: "8px 12px", borderRadius: 8,
                      border: "1px solid var(--line)", backgroundColor: "var(--paper)",
                      fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--ink)",
                    }}>
                      {h || `（欄 ${i + 1}）`}
                    </div>
                    <ArrowRight size={14} color={matched ? "var(--moss)" : "var(--ink-soft)"} />
                    <select
                      value={mapping[i]}
                      onChange={e => setMapping(prev => { const n = [...prev]; n[i] = e.target.value as SystemField; return n; })}
                      style={{
                        flex: 1, padding: "8px 12px", borderRadius: 8,
                        border: `1px solid ${matched ? "var(--moss)" : "var(--line)"}`,
                        backgroundColor: "var(--paper-raised)",
                        color: matched ? "var(--moss)" : "var(--ink-soft)",
                        fontFamily: "var(--font-body)", fontSize: 13, cursor: "pointer",
                      }}
                    >
                      {SYSTEM_FIELDS.map(f => (
                        <option key={f} value={f}>{FIELD_LABELS[f]}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick preview of raw data */}
          <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden", marginBottom: 20 }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)" }}>
              <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)", margin: 0 }}>原始資料預覽</h2>
            </div>
            <div style={{ overflowX: "auto", padding: 16 }}>
              <table style={{ borderCollapse: "collapse", fontFamily: "var(--font-mono)", fontSize: 11, whiteSpace: "nowrap" }}>
                <tbody>
                  {[header, ...dataRows].map((row, ri) => (
                    <tr key={ri} style={{ borderBottom: "1px solid var(--line)" }}>
                      {row.map((cell, ci) => (
                        <td key={ci} style={{ padding: "6px 12px", color: ri === 0 ? "var(--ink)" : "var(--ink-soft)", fontWeight: ri === 0 ? 600 : 400 }}>
                          {cell || "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <button
            onClick={() => setStep("preview")}
            style={{
              width: "100%", padding: "14px", borderRadius: 12, border: "none",
              backgroundColor: "var(--ochre)", color: "var(--paper)",
              fontFamily: "var(--font-heading)", fontSize: 15, cursor: "pointer",
            }}
          >
            下一步：預覽轉換結果
          </button>
        </div>
      )}

      {/* ── Step 3: Preview converted data ── */}
      {step === "preview" && (
        <div>
          <div style={{ borderRadius: 12, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", overflow: "hidden", marginBottom: 20 }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--line)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)", margin: 0 }}>
                轉換後預覽（前 5 筆）
              </h2>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 12, color: "var(--ink-soft)" }}>
                共 {rows.length - 1} 筆
              </span>
            </div>
            <div style={{ overflowX: "auto", padding: 16 }}>
              <table style={{ borderCollapse: "collapse", fontFamily: "var(--font-mono)", fontSize: 12, whiteSpace: "nowrap" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--line)" }}>
                    {mappedHeader.map(f => (
                      <th key={f} style={{ padding: "6px 12px", color: "var(--ink)", textAlign: "left", fontWeight: 600 }}>
                        {FIELD_LABELS[f]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {dataRows.map((row, ri) => {
                    const obj: Record<string, string> = {};
                    header.forEach((_, ci) => {
                      const field = mapping[ci];
                      if (field && field !== "(略過)") {
                        obj[field] = normalizeValue(field, row[ci] ?? "");
                      }
                    });
                    return (
                      <tr key={ri} style={{ borderBottom: "1px solid var(--line)" }}>
                        {mappedHeader.map(f => {
                          const val = obj[f] ?? "";
                          const isOk = f !== "species" && f !== "ear_notch" && f !== "neuter_status"
                            ? true
                            : ["cat","dog","left","right","none","unclear","confirmed_neutered","confirmed_intact","possibly_intact","unknown"].includes(val);
                          return (
                            <td key={f} style={{ padding: "6px 12px", color: isOk ? "var(--ink)" : "var(--persimmon)" }}>
                              {val || <span style={{ color: "var(--ink-soft)" }}>—</span>}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
            <button
              onClick={() => setStep("map")}
              style={{
                flex: 1, padding: "12px", borderRadius: 12,
                border: "1px solid var(--line)", backgroundColor: "transparent",
                color: "var(--ink-soft)", fontFamily: "var(--font-body)", fontSize: 14, cursor: "pointer",
              }}
            >
              返回調整對應
            </button>
            <button
              onClick={handleImport}
              disabled={importing}
              style={{
                flex: 2, padding: "12px", borderRadius: 12, border: "none",
                backgroundColor: importing ? "var(--line)" : "var(--moss)",
                color: "var(--paper)", fontFamily: "var(--font-heading)", fontSize: 15,
                cursor: importing ? "not-allowed" : "pointer",
              }}
            >
              {importing ? "匯入中…" : `確認匯入 ${rows.length - 1} 筆`}
            </button>
          </div>
          {importError && (
            <p style={{ fontFamily: "var(--font-body)", fontSize: 13, color: "var(--persimmon)" }}>{importError}</p>
          )}
        </div>
      )}

      {/* ── Step 4: Done ── */}
      {step === "done" && result && (
        <div style={{ borderRadius: 12, border: `1px solid ${result.skipped > 0 ? "var(--ochre)" : "var(--moss)"}`, backgroundColor: "var(--paper-raised)", padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
            {result.skipped > 0
              ? <Warning size={24} color="var(--ochre)" weight="fill" />
              : <CheckCircle size={24} color="var(--moss)" weight="fill" />}
            <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 18, color: "var(--ink)", margin: 0 }}>匯入完成</h2>
          </div>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 14, color: "var(--moss)", marginBottom: 4 }}>
            成功匯入 {result.imported} 筆
          </p>
          {result.skipped > 0 && (
            <>
              <p style={{ fontFamily: "var(--font-mono)", fontSize: 14, color: "var(--persimmon)", marginBottom: 8 }}>
                略過 {result.skipped} 筆
              </p>
              {result.errors.map(e => (
                <p key={e.row} style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginBottom: 2 }}>
                  第 {e.row} 列：{e.reason}
                </p>
              ))}
            </>
          )}
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button
              onClick={() => router.push("/org/animals")}
              style={{
                flex: 1, padding: "12px", borderRadius: 12, border: "none",
                backgroundColor: "var(--ochre)", color: "var(--paper)",
                fontFamily: "var(--font-heading)", fontSize: 14, cursor: "pointer",
              }}
            >
              查看動物清單
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
