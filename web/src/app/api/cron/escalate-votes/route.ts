import { createServiceSupabase } from "@/lib/supabase-server";
import { NextRequest, NextResponse } from "next/server";

// Vercel cron: runs every 30 min, escalates vote_cases expired past 12h
// Protected by CRON_SECRET env var

export async function GET(request: NextRequest) {
  const secret = request.headers.get("authorization");
  if (secret !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = createServiceSupabase();

  const { data: expired, error } = await db
    .from("vote_cases")
    .select("id")
    .eq("status", "open")
    .lt("expires_at", new Date().toISOString());

  if (error) {
    console.error("escalate-votes db error:", error.message);
    return NextResponse.json({ error: "伺服器錯誤，請稍後再試" }, { status: 500 });
  }
  if (!expired?.length) return NextResponse.json({ escalated: 0 });

  const ids = expired.map(c => c.id);
  await db.from("vote_cases").update({ status: "escalated" }).in("id", ids);

  return NextResponse.json({ escalated: ids.length });
}
