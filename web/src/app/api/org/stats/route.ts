import { createServiceSupabase, createServerSupabase } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function GET() {
  // 1. Verify user is authenticated
  const auth = await createServerSupabase();
  const { data: { user } } = await auth.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = createServiceSupabase();

  // 2. Check role
  const { data: profile } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["org", "admin"].includes(profile.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // 3. Total active/provisional animals
  const { count: total } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"]);

  // 4. By species
  const { count: cats } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("species", "cat");

  const { count: dogs } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("species", "dog");

  // 5. By neuter_status
  const { count: neutered } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("neuter_status", "confirmed_neutered");

  const { count: confirmedIntact } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("neuter_status", "confirmed_intact");

  const { count: possiblyIntact } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("neuter_status", "possibly_intact");

  const { count: unknown } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("neuter_status", "unknown");

  // 6. By ear_notch
  const { count: earNotchLeft } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("ear_notch", "left");

  const { count: earNotchRight } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("ear_notch", "right");

  const { count: earNotchNone } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("ear_notch", "none");

  const { count: earNotchUnclear } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .eq("ear_notch", "unclear");

  // 7. Pending sightings needing review
  const { count: pendingSightings } = await db
    .from("sightings")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  // 8. New animals in last 30 days
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { count: newAnimals30d } = await db
    .from("animals")
    .select("id", { count: "exact", head: true })
    .in("status", ["active", "provisional"])
    .gte("created_at", thirtyDaysAgo);

  // 9. Confirmed sightings in last 7 days
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { count: sightings7d } = await db
    .from("sightings")
    .select("id", { count: "exact", head: true })
    .eq("status", "confirmed")
    .gte("created_at", sevenDaysAgo);

  return NextResponse.json({
    total: total ?? 0,
    cats: cats ?? 0,
    dogs: dogs ?? 0,
    neutered: neutered ?? 0,
    confirmed_intact: confirmedIntact ?? 0,
    possibly_intact: possiblyIntact ?? 0,
    unknown: unknown ?? 0,
    ear_notch_left: earNotchLeft ?? 0,
    ear_notch_right: earNotchRight ?? 0,
    ear_notch_none: earNotchNone ?? 0,
    ear_notch_unclear: earNotchUnclear ?? 0,
    pending_sightings: pendingSightings ?? 0,
    new_animals_30d: newAnimals30d ?? 0,
    sightings_7d: sightings7d ?? 0,
  }, { headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=300" } });
}
