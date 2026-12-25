"use client";

export const dynamic = "force-dynamic";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import { useRouter, useParams } from "next/navigation";
import {
  CaretLeft,
  ShieldCheck,
  Cat,
  Dog,
  SealCheck,
  WarningCircle,
  HourglassMedium,
  Flag,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";

// ── Types ────────────────────────────────────────────────────────────────────

interface Animal {
  id: string;
  species: "cat" | "dog";
  name: string | null;
  status: string;
  ear_notch: string | null;
  sex: string | null;
  coat_color: string | null;
  coat_pattern: string | null;
  body_size: string | null;
  marks: string | null;
  neuter_status: string | null;
  is_protected: boolean;
  created_at: string;
}

interface Sighting {
  id: string;
  taken_at: string;
  lat: number;
  lng: number;
  crop_url: string | null;
  similarity: number | null;
  is_mine: boolean;
}

interface AnimalData {
  animal: Animal;
  main_photo_url: string | null;
  sightings: Sighting[];
}

type PageState = "loading" | "ready" | "error" | "forbidden";

// ── Helpers ──────────────────────────────────────────────────────────────────

function animalNumber(id: string): string {
  return String(parseInt(id.slice(-4), 16) % 10000).padStart(4, "0");
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}.${m}.${day}`;
}

const SEX_LABEL: Record<string, string> = {
  male: "公",
  female: "母",
  unknown: "未知",
};

const EAR_LABEL: Record<string, string> = {
  left: "左剪耳",
  right: "右剪耳",
  both: "雙剪耳",
  none: "無剪耳",
  unclear: "不明",
};

const SIZE_LABEL: Record<string, string> = {
  small: "小型",
  medium: "中型",
  large: "大型",
};

// ── Location map helpers ──────────────────────────────────────────────────────

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371, toRad = (d: number) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const TIME_PERIODS = [
  { label: "深夜", start: 0, end: 6 },
  { label: "早晨", start: 6, end: 12 },
  { label: "午後", start: 12, end: 18 },
  { label: "傍晚", start: 18, end: 24 },
];

function SightingMap({ sightings, species }: { sightings: Sighting[]; species: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  const sorted = [...sightings].sort((a, b) => new Date(a.taken_at).getTime() - new Date(b.taken_at).getTime());
  const latest = sorted[sorted.length - 1];

  // Distinct positions (by rounded coordinate key)
  const distinctCount = new Set(sorted.map(s => `${s.lat.toFixed(4)},${s.lng.toFixed(4)}`)).size;

  // Stats
  const count = sightings.length;
  const periodCounts = TIME_PERIODS.map(p => ({
    label: p.label,
    n: sightings.filter(s => { const h = new Date(s.taken_at).getHours(); return h >= p.start && h < p.end; }).length,
  }));
  const commonPeriod = periodCounts.sort((a, b) => b.n - a.n)[0];

  // Center for initial map view
  const lats = sorted.map(s => s.lat);
  const lngs = sorted.map(s => s.lng);
  const centerLat = lats.reduce((a, b) => a + b, 0) / lats.length;
  const centerLng = lngs.reduce((a, b) => a + b, 0) / lngs.length;

  // Distance from user's last known position to latest sighting
  const nearbyKm = (() => {
    try {
      const saved = typeof window !== "undefined" ? localStorage.getItem("langji_last_lnglat") : null;
      if (saved && latest) {
        const [uLng, uLat] = JSON.parse(saved) as [number, number];
        return Math.round(haversineKm(uLat, uLng, latest.lat, latest.lng) * 10) / 10;
      }
    } catch {}
    return null;
  })();

  useEffect(() => {
    if (!containerRef.current || sorted.length === 0) return;
    let map: import("maplibre-gl").Map | null = null;

    import("maplibre-gl").then(({ Map, setWorkerUrl }) => {
      if (!containerRef.current) return;
      setWorkerUrl("/maplibre-gl-worker.mjs");
      map = new Map({
        container: containerRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center: [centerLng, centerLat],
        zoom: species === "cat" ? 15 : 13,
        interactive: false,
        attributionControl: false,
      });

      map.on("load", () => {
        if (!map) return;

        // Bounding area: only when 3+ distinct positions
        if (distinctCount >= 3) {
          const pad = 0.0012;
          const minLat = Math.min(...lats) - pad, maxLat = Math.max(...lats) + pad;
          const minLng = Math.min(...lngs) - pad, maxLng = Math.max(...lngs) + pad;
          const box: [number, number][] = [[minLng, minLat], [maxLng, minLat], [maxLng, maxLat], [minLng, maxLat], [minLng, minLat]];
          map.addSource("range", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [box] } } });
          map.addLayer({ id: "range-fill", type: "fill", source: "range", paint: { "fill-color": "#2F5D50", "fill-opacity": 0.08 } });
          map.addLayer({ id: "range-line", type: "line", source: "range", paint: { "line-color": "#2F5D50", "line-width": 1.5, "line-dasharray": [4, 2] } });
        }

        // Trajectory line: oldest → newest
        if (sorted.length >= 2) {
          const coords = sorted.map(s => [s.lng, s.lat] as [number, number]);
          map.addSource("traj", { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } } });
          map.addLayer({ id: "traj-line", type: "line", source: "traj", paint: { "line-color": "#2F5D50", "line-width": 2, "line-dasharray": [3, 2] } });
        }

        // Dots for each sighting (latest = filled, older = hollow)
        const features = sorted.map((s, i) => ({
          type: "Feature" as const,
          properties: { latest: i === sorted.length - 1 ? 1 : 0 },
          geometry: { type: "Point" as const, coordinates: [s.lng, s.lat] },
        }));
        map.addSource("dots", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({ id: "dots-circle", type: "circle", source: "dots", paint: {
          "circle-radius": 6,
          "circle-color": ["case", ["==", ["get", "latest"], 1], "#2F5D50", "#F4EFE6"] as unknown as string,
          "circle-stroke-color": "#2F5D50",
          "circle-stroke-width": 2,
        }});

        // Fit all points into view
        if (sorted.length > 1) {
          map.fitBounds(
            [[Math.min(...lngs) - 0.004, Math.min(...lats) - 0.003], [Math.max(...lngs) + 0.004, Math.max(...lats) + 0.003]],
            { padding: 24, maxZoom: 15, animate: false }
          );
        }
      });
    });

    return () => { map?.remove(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sightings.length, centerLat, centerLng, species, distinctCount]);

  if (sorted.length === 0) return null;

  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>目擊範圍</h2>
          {nearbyKm !== null && nearbyKm <= 5 && (
            <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--moss)", backgroundColor: "rgba(47,93,80,0.1)", padding: "2px 8px", borderRadius: 999 }}>
              附近 {nearbyKm} km
            </span>
          )}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>共 {count} 次</span>
          {count >= 3 && commonPeriod.n > 0 && (
            <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--moss)" }}>{commonPeriod.label}常見</span>
          )}
        </div>
      </div>
      <div ref={containerRef} style={{ width: "100%", height: 200, borderRadius: 12, overflow: "hidden", border: "1px solid var(--line)" }} />
      <p style={{ fontSize: 11, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", marginTop: 6 }}>
        最後目擊 {latest ? formatDate(latest.taken_at) : "—"}
        {nearbyKm !== null && nearbyKm > 5 && <span>　距您 {nearbyKm} km</span>}
        {distinctCount < 3 && count > 0 && <span>　位置紀錄未滿 3 個</span>}
      </p>
    </div>
  );
}

// ── Skeleton ─────────────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div
      style={{
        minHeight: "100dvh",
        backgroundColor: "var(--paper)",
        maxWidth: 390,
        margin: "0 auto",
      }}
    >
      {/* Photo placeholder */}
      <div
        style={{
          width: "100%",
          height: "55vw",
          maxHeight: 214,
          backgroundColor: "var(--line)",
          borderRadius: "0 0 14px 14px",
          animation: "pulse 1.5s ease-in-out infinite",
        }}
      />
      <div style={{ padding: "16px 16px 0" }}>
        <div
          style={{
            height: 28,
            width: "60%",
            backgroundColor: "var(--line)",
            borderRadius: 8,
            marginBottom: 12,
            animation: "pulse 1.5s ease-in-out infinite",
          }}
        />
        <div
          style={{
            height: 16,
            width: "40%",
            backgroundColor: "var(--line)",
            borderRadius: 8,
            animation: "pulse 1.5s ease-in-out infinite",
          }}
        />
      </div>
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function AnimalPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();

  const [state, setState] = useState<PageState>("loading");
  const [data, setData] = useState<AnimalData | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [reportedIds, setReportedIds] = useState<Set<string>>(new Set());
  const [revokedIds, setRevokedIds] = useState<Set<string>>(new Set());

  async function handleReport(sightingId: string) {
    setReportingId(sightingId);
    try {
      const res = await fetch(`/api/sightings/${sightingId}/detach-request`, { method: "POST" });
      if (res.ok || res.status === 409) {
        setReportedIds(prev => new Set([...prev, sightingId]));
      }
    } finally {
      setReportingId(null);
    }
  }

  async function handleRevoke(sightingId: string) {
    setRevokingId(sightingId);
    try {
      const res = await fetch(`/api/sightings/${sightingId}/self-revoke`, { method: "POST" });
      if (res.ok) {
        setRevokedIds(prev => new Set([...prev, sightingId]));
        setData(prev => prev ? {
          ...prev,
          sightings: prev.sightings.filter(s => s.id !== sightingId),
        } : prev);
      }
    } finally {
      setRevokingId(null);
    }
  }

  useEffect(() => {
    if (!id) return;
    fetch(`/api/animals/${id}`)
      .then(async (res) => {
        if (res.status === 403) { setState("forbidden"); return; }
        if (!res.ok) { setState("error"); return; }
        const json = await res.json();
        setData(json);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, [id]);

  if (state === "loading") return <Skeleton />;

  if (state === "forbidden") {
    return (
      <div
        style={{
          minHeight: "100dvh",
          backgroundColor: "var(--paper)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 32px",
          textAlign: "center",
          maxWidth: 390,
          margin: "0 auto",
        }}
      >
        <WarningCircle size={48} color="var(--ochre)" weight="duotone" />
        <p
          style={{
            fontFamily: "var(--font-heading)",
            fontSize: 20,
            color: "var(--ink)",
            margin: "16px 0 8px",
          }}
        >
          這隻動物還沒收藏
        </p>
        <p
          style={{
            fontSize: 14,
            color: "var(--ink-soft)",
            fontFamily: "var(--font-body)",
            lineHeight: 1.6,
            marginBottom: 28,
          }}
        >
          拍下牠後才能看完整資訊
        </p>
        <button
          onClick={() => router.push("/capture")}
          style={{
            padding: "13px 32px",
            borderRadius: "var(--radius-btn)",
            border: "none",
            backgroundColor: "var(--persimmon)",
            color: "var(--paper)",
            fontSize: 15,
            fontFamily: "var(--font-heading)",
            cursor: "pointer",
            minHeight: 44,
          }}
        >
          拍下來認識牠
        </button>
      </div>
    );
  }

  if (state === "error" || !data) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          backgroundColor: "var(--paper)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 32px",
          textAlign: "center",
          maxWidth: 390,
          margin: "0 auto",
        }}
      >
        <WarningCircle size={48} color="var(--persimmon)" weight="duotone" />
        <p
          style={{
            fontFamily: "var(--font-heading)",
            fontSize: 20,
            color: "var(--ink)",
            margin: "16px 0 8px",
          }}
        >
          載入失敗
        </p>
        <p
          style={{
            fontSize: 14,
            color: "var(--ink-soft)",
            fontFamily: "var(--font-body)",
            marginBottom: 28,
          }}
        >
          請檢查網路後再試
        </p>
        <button
          onClick={() => { setState("loading"); fetch(`/api/animals/${id}`).then(async (res) => { if (res.status === 403) { setState("forbidden"); return; } if (!res.ok) { setState("error"); return; } const json = await res.json(); setData(json); setState("ready"); }).catch(() => setState("error")); }}
          style={{
            padding: "13px 32px",
            borderRadius: "var(--radius-btn)",
            border: "none",
            backgroundColor: "var(--moss)",
            color: "var(--paper)",
            fontSize: 15,
            fontFamily: "var(--font-heading)",
            cursor: "pointer",
            minHeight: 44,
          }}
        >
          再試一次
        </button>
      </div>
    );
  }

  const { animal, main_photo_url, sightings } = data;
  const num = animalNumber(animal.id);

  // Neuter status display
  let NeuterIcon: React.FC<{ size: number; color: string; weight?: "regular" | "fill" | "bold" | "thin" | "light" | "duotone" }> = WarningCircle;
  let neuterColor = "var(--ink-soft)";
  let neuterLabel = "絕育未知";

  if (animal.neuter_status === "confirmed_neutered") {
    NeuterIcon = SealCheck;
    neuterColor = "var(--moss)";
    neuterLabel = "已確認絕育";
  } else if (animal.neuter_status === "confirmed_intact") {
    NeuterIcon = WarningCircle;
    neuterColor = "var(--persimmon)";
    neuterLabel = "已確認未絕育";
  } else if (animal.neuter_status === "possibly_intact") {
    NeuterIcon = WarningCircle;
    neuterColor = "var(--ochre)";
    neuterLabel = "可能未絕育";
  } else {
    NeuterIcon = HourglassMedium;
    neuterColor = "var(--ink-soft)";
    neuterLabel = "絕育未知";
  }

  const SpeciesIcon = animal.species === "cat" ? Cat : Dog;

  return (
    <div
      style={{
        minHeight: "100dvh",
        backgroundColor: "var(--paper)",
        maxWidth: 390,
        margin: "0 auto",
        paddingBottom: 40,
      }}
    >
      {/* ── Hero ── */}
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "55vw",
          maxHeight: 214,
          backgroundColor: "var(--line)",
          overflow: "hidden",
          borderRadius: "0 0 14px 14px",
        }}
      >
        {main_photo_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={main_photo_url}
            alt={animal.name ?? "動物照片"}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <SpeciesIcon
              size={80}
              color="var(--ink-soft)"
              weight="thin"
              style={{ opacity: 0.3 }}
            />
          </div>
        )}

        {/* Back button */}
        <button
          onClick={() => router.back()}
          aria-label="返回"
          style={{
            position: "absolute",
            top: 12,
            left: 12,
            width: 44,
            height: 44,
            borderRadius: "var(--radius-btn)",
            backgroundColor: "rgba(31,42,36,0.72)",
            border: "none",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <CaretLeft size={22} color="var(--paper)" weight="bold" />
        </button>

        {/* Protected badge */}
        {animal.is_protected && (
          <div
            style={{
              position: "absolute",
              top: 12,
              right: 12,
              width: 44,
              height: 44,
              borderRadius: "var(--radius-btn)",
              backgroundColor: "rgba(31,42,36,0.72)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <ShieldCheck size={22} color="var(--moss)" weight="fill" />
          </div>
        )}

        {/* Species stamp */}
        <div
          style={{
            position: "absolute",
            bottom: 12,
            right: 12,
            width: 40,
            height: 40,
            borderRadius: 999,
            backgroundColor: "var(--moss)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 1px 6px rgba(0,0,0,0.25)",
          }}
        >
          <SpeciesIcon size={22} color="var(--paper)" weight="fill" />
        </div>
      </div>

      {/* ── Identity ── */}
      <div style={{ padding: "16px 16px 0" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 4 }}>
          <h1
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: 28,
              color: "var(--ink)",
              margin: 0,
              lineHeight: 1.2,
            }}
          >
            {animal.name ?? "？？？"}
          </h1>
        </div>
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "var(--ink-soft)",
            margin: "0 0 16px",
          }}
        >
          No.{num}
        </p>

        {/* ── Trait tags ── */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginBottom: 20,
          }}
        >
          {/* Neuter status */}
          <TraitTag color={neuterColor}>
            <NeuterIcon size={13} color={neuterColor} weight="fill" />
            <span>{neuterLabel}</span>
          </TraitTag>

          {/* Ear notch */}
          {animal.ear_notch && animal.ear_notch !== "unclear" && (
            <TraitTag color="var(--ink-soft)">
              <span>{EAR_LABEL[animal.ear_notch] ?? animal.ear_notch}</span>
            </TraitTag>
          )}

          {/* Sex */}
          {animal.sex && animal.sex !== "unknown" && (
            <TraitTag color="var(--ink-soft)">
              <span>{SEX_LABEL[animal.sex] ?? animal.sex}</span>
            </TraitTag>
          )}

          {/* Body size */}
          {animal.body_size && (
            <TraitTag color="var(--ink-soft)">
              <span>{SIZE_LABEL[animal.body_size] ?? animal.body_size}</span>
            </TraitTag>
          )}

          {/* Coat color */}
          {animal.coat_color && (
            <TraitTag color="var(--ink-soft)">
              <span>{animal.coat_color}</span>
            </TraitTag>
          )}
        </div>

        {/* Marks / notes */}
        {animal.marks && (
          <p
            style={{
              fontSize: 13,
              color: "var(--ink-soft)",
              fontFamily: "var(--font-body)",
              lineHeight: 1.6,
              marginBottom: 20,
              paddingLeft: 12,
              borderLeft: "2px solid var(--line)",
            }}
          >
            {animal.marks}
          </p>
        )}

        {/* ── Location map ── */}
        {sightings.length > 0 && (
          <SightingMap sightings={sightings} species={animal.species} />
        )}

        {/* ── Timeline ── */}
        {sightings.length > 0 && (
          <section>
            <h2
              style={{
                fontFamily: "var(--font-heading)",
                fontSize: 16,
                color: "var(--ink)",
                marginBottom: 16,
              }}
            >
              目擊紀錄
            </h2>

            <div style={{ position: "relative", paddingLeft: 20 }}>
              {/* Vertical spine */}
              <div
                style={{
                  position: "absolute",
                  left: 7,
                  top: 8,
                  bottom: 8,
                  width: 1,
                  backgroundColor: "var(--line)",
                }}
              />

              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                {sightings.map((s, i) => (
                  <div key={s.id} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    {/* Timeline dot */}
                    <div
                      style={{
                        position: "absolute",
                        left: 3,
                        width: 9,
                        height: 9,
                        borderRadius: 999,
                        backgroundColor: i === 0 ? "var(--moss)" : "var(--line)",
                        border: i === 0 ? "2px solid var(--moss)" : "2px solid var(--line)",
                        marginTop: 15,
                        flexShrink: 0,
                      }}
                    />

                    {/* Thumbnail */}
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        overflow: "hidden",
                        backgroundColor: "var(--line)",
                        flexShrink: 0,
                      }}
                    >
                      {s.crop_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={s.crop_url}
                          alt=""
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: "100%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <SpeciesIcon size={18} color="var(--ink-soft)" weight="thin" />
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div style={{ flex: 1, paddingTop: 2 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                        <span
                          style={{
                            fontFamily: "var(--font-mono)",
                            fontSize: 12,
                            color: "var(--ink)",
                          }}
                        >
                          {formatDate(s.taken_at)}
                        </span>
                        {i === 0 && (
                          <span
                            style={{
                              fontSize: 10,
                              fontFamily: "var(--font-mono)",
                              color: "var(--moss)",
                              backgroundColor: "rgba(47,93,80,0.1)",
                              padding: "1px 6px",
                              borderRadius: 999,
                            }}
                          >
                            最近目擊
                          </span>
                        )}
                      </div>
                      <p style={{ fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", margin: 0 }}>
                        {s.lat.toFixed(3)}, {s.lng.toFixed(3)}
                      </p>
                      {/* Report / Revoke action */}
                      {!revokedIds.has(s.id) && (
                        s.is_mine ? (
                          <button
                            onClick={() => handleRevoke(s.id)}
                            disabled={revokingId === s.id}
                            style={{ marginTop: 4, display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 999, border: "1px solid var(--line)", backgroundColor: "transparent", cursor: "pointer", fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", opacity: revokingId === s.id ? 0.5 : 1 }}
                          >
                            <ArrowCounterClockwise size={10} />撤回
                          </button>
                        ) : (
                          reportedIds.has(s.id) ? (
                            <span style={{ marginTop: 4, display: "inline-flex", alignItems: "center", gap: 4, fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--persimmon)" }}>已回報</span>
                          ) : (
                            <button
                              onClick={() => handleReport(s.id)}
                              disabled={reportingId === s.id}
                              style={{ marginTop: 4, display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 999, border: "1px solid var(--line)", backgroundColor: "transparent", cursor: "pointer", fontFamily: "var(--font-mono)", fontSize: 10, color: "var(--ink-soft)", opacity: reportingId === s.id ? 0.5 : 1 }}
                            >
                              <Flag size={10} />回報放錯
                            </button>
                          )
                        )
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {sightings.length === 0 && (
          <p
            style={{
              textAlign: "center",
              color: "var(--ink-soft)",
              fontFamily: "var(--font-body)",
              fontSize: 13,
              padding: "32px 0",
            }}
          >
            尚無目擊紀錄
          </p>
        )}
      </div>
    </div>
  );
}

// ── TraitTag ─────────────────────────────────────────────────────────────────

function TraitTag({
  children,
  color,
}: {
  children: React.ReactNode;
  color: string;
}) {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "4px 10px",
        borderRadius: "var(--radius-tag)",
        border: `1px solid ${color}`,
        backgroundColor: "var(--paper-raised)",
        fontSize: 12,
        fontFamily: "var(--font-body)",
        color,
      }}
    >
      {children}
    </div>
  );
}
