import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

const VALID_SPECIES = ["cat", "dog"];
const VALID_EAR_NOTCH = ["left", "right", "none", "unclear"];
const VALID_NEUTER_STATUS = ["confirmed_neutered", "confirmed_intact", "possibly_intact", "unknown"];
const VALID_SEX = ["male", "female", "unknown"];

function parseCsvRow(row: string): string[] {
  const cols: string[] = [];
  let cur = "", inQuote = false;
  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"') { inQuote = !inQuote; continue; }
    if (ch === "," && !inQuote) { cols.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  cols.push(cur.trim());
  return cols;
}

export async function POST(request: NextRequest) {
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();
  const { data: profile } = await db.from("profiles").select("role").eq("id", user.id).single();
  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const text = await request.text();
  const lines = text.split("\n").map(l => l.replace(/\r$/, "").trim()).filter(Boolean);
  if (lines.length < 2) return NextResponse.json({ error: "CSV 至少需要標題列與一筆資料" }, { status: 400 });
  if (lines.length > 501) return NextResponse.json({ error: "單次最多匯入 500 筆，請分批上傳" }, { status: 400 });

  const header = parseCsvRow(lines[0]).map(h => h.toLowerCase());
  const colIdx = (name: string) => header.indexOf(name);

  const iSpecies = colIdx("species");
  const iEarNotch = colIdx("ear_notch");
  const iNeuterStatus = colIdx("neuter_status");
  const iName = colIdx("name");
  const iSex = colIdx("sex");
  const iCoatColor = colIdx("coat_color");
  const iMicrochip = colIdx("microchip");
  const iMarks = colIdx("marks");

  if (iSpecies === -1 || iEarNotch === -1 || iNeuterStatus === -1) {
    return NextResponse.json({ error: "CSV 缺少必要欄位：species、ear_notch、neuter_status" }, { status: 400 });
  }

  const rows: Record<string, string | null>[] = [];
  const errors: { row: number; reason: string }[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    const get = (idx: number) => (idx >= 0 && idx < cols.length ? cols[idx].trim() || null : null);

    const species = get(iSpecies);
    const ear_notch = get(iEarNotch);
    const neuter_status = get(iNeuterStatus);

    if (!species || !VALID_SPECIES.includes(species)) { errors.push({ row: i + 1, reason: `species 無效：${species}` }); continue; }
    if (!ear_notch || !VALID_EAR_NOTCH.includes(ear_notch)) { errors.push({ row: i + 1, reason: `ear_notch 無效：${ear_notch}` }); continue; }
    if (!neuter_status || !VALID_NEUTER_STATUS.includes(neuter_status)) { errors.push({ row: i + 1, reason: `neuter_status 無效：${neuter_status}` }); continue; }

    const rawSex = get(iSex);
    const sanitize = (s: string | null, max: number) =>
      s ? s.replace(/^[=+\-@]/, "").slice(0, max) || null : null;
    rows.push({
      species,
      ear_notch,
      neuter_status,
      name: sanitize(get(iName), 60),
      sex: rawSex && VALID_SEX.includes(rawSex) ? rawSex : "unknown",
      coat_color: sanitize(get(iCoatColor), 100) || "unknown",
      microchip: sanitize(get(iMicrochip), 20),
      marks: sanitize(get(iMarks), 500),
    });
  }

  if (rows.length === 0) {
    return NextResponse.json({ error: "沒有可匯入的有效資料", errors }, { status: 400 });
  }

  const inserts = rows.map(r => ({ ...r, status: "active", created_by: user.id }));
  const { data: inserted, error: insertErr } = await db.from("animals").insert(inserts).select("id");

  if (insertErr) {
    console.error("org animals import error:", insertErr);
    return NextResponse.json({ error: "匯入失敗" }, { status: 500 });
  }

  return NextResponse.json({ imported: inserted?.length ?? 0, skipped: errors.length, errors });
}
