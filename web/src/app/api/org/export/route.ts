import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

function escapeCsvField(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  let str = String(val);
  // Prevent CSV formula injection (Excel/LibreOffice would execute these as formulas)
  if (/^[=+\-@]/.test(str)) str = "'" + str;
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET() {
  // 1. Auth
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Role check
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Query animals (active + provisional)
  const { data: animals, error } = await db
    .from("animals")
    .select("id, species, name, status, coat_color, ear_notch, neuter_status, sex, is_protected, created_at")
    .in("status", ["active", "provisional"])
    .order("created_at", { ascending: true });

  if (error) {
    console.error("org/export GET error:", error);
    return NextResponse.json({ error: "Query failed" }, { status: 500 });
  }

  if (!animals || animals.length === 0) {
    // Return empty CSV with headers
    const headers = "id,species,name,status,coat_color,ear_notch,neuter_status,sex,is_protected,lat,lng,sighting_count,latest_sighting_at,created_at\n";
    return new NextResponse(headers, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="langji-animals.csv"',
      },
    });
  }

  const animalIds = animals.map((a) => a.id);

  // 4. Get sighting counts and latest sighting per animal
  const [{ data: sightingCounts }, { data: latestSightings }] = await Promise.all([
    db.from("sightings").select("animal_id").in("animal_id", animalIds).eq("status", "confirmed"),
    db.from("sightings")
      .select("animal_id, lat, lng, taken_at")
      .in("animal_id", animalIds)
      .eq("status", "confirmed")
      .order("taken_at", { ascending: false }),
  ]);

  const countMap = new Map<string, number>();
  for (const s of sightingCounts ?? []) {
    countMap.set(s.animal_id, (countMap.get(s.animal_id) ?? 0) + 1);
  }

  const latestMap = new Map<string, { lat: number; lng: number; taken_at: string }>();
  for (const s of latestSightings ?? []) {
    if (!latestMap.has(s.animal_id)) {
      latestMap.set(s.animal_id, { lat: s.lat, lng: s.lng, taken_at: s.taken_at });
    }
  }

  // 5. Build CSV
  const csvHeader = "id,species,name,status,coat_color,ear_notch,neuter_status,sex,is_protected,lat,lng,sighting_count,latest_sighting_at,created_at\n";
  const csvRows = animals.map((a) => {
    const latest = latestMap.get(a.id);
    const row = [
      escapeCsvField(a.id),
      escapeCsvField(a.species),
      escapeCsvField(a.name),
      escapeCsvField(a.status),
      escapeCsvField(a.coat_color),
      escapeCsvField(a.ear_notch),
      escapeCsvField(a.neuter_status),
      escapeCsvField(a.sex),
      escapeCsvField(a.is_protected ? "true" : "false"),
      escapeCsvField(latest?.lat ?? null),
      escapeCsvField(latest?.lng ?? null),
      escapeCsvField(countMap.get(a.id) ?? 0),
      escapeCsvField(latest?.taken_at ?? null),
      escapeCsvField(a.created_at),
    ];
    return row.join(",");
  });

  const csv = csvHeader + csvRows.join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="langji-animals.csv"',
    },
  });
}
