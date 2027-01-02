"use client";

export const dynamic = "force-dynamic";

import { useRef, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Camera, MapPin, Warning, CaretLeft, SealCheck, Crosshair, X, Cat, Dog, ArrowsOut } from "@phosphor-icons/react";
import { copy } from "@/lib/copy";

type LocSource = "gps" | "exif" | "manual";

interface Detection {
  species: "cat" | "dog";
  confidence: number;
  box: { x1: number; y1: number; x2: number; y2: number };
}
type LocState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "ok"; lat: number; lng: number; accuracy: number; source: LocSource }
  | { status: "denied" }
  | { status: "error" };

// ── 手動選地點的地圖彈窗 ────────────────────────────────────────────────────

function LocationPickerModal({ onConfirm, onClose, initialLat, initialLng }: {
  onConfirm: (lat: number, lng: number) => void;
  onClose: () => void;
  initialLat?: number;
  initialLng?: number;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<unknown>(null);
  // 用 ref 固定初始座標，避免 useEffect 依賴陣列需要帶入 props（地圖只初始化一次）
  const initialLatRef = useRef(initialLat);
  const initialLngRef = useRef(initialLng);

  useEffect(() => {
    let map: { getCenter: () => { lat: number; lng: number }; remove: () => void } | null = null;

    async function init() {
      if (!mapRef.current) return;
      const maplibregl = await import("maplibre-gl");
      (maplibregl as unknown as { workerUrl?: string }).workerUrl = "/maplibre-gl-worker.mjs";

      // 優先用傳入的已知座標，再從 localStorage 取上次位置，否則預設台灣中心
      let center: [number, number] = [120.9820, 23.9735];
      let zoom = 7;
      if (typeof initialLatRef.current === "number" && typeof initialLngRef.current === "number") {
        center = [initialLngRef.current, initialLatRef.current];
        zoom = 15;
      } else {
        try {
          const stored = localStorage.getItem("langji_last_lnglat");
          if (stored) {
            const [lng, lat] = JSON.parse(stored);
            if (typeof lat === "number" && typeof lng === "number") {
              center = [lng, lat];
              zoom = 15;
            }
          }
        } catch { /* ignore */ }
      }

      map = new maplibregl.Map({
        container: mapRef.current,
        style: "https://tiles.openfreemap.org/styles/liberty",
        center,
        zoom,
      });

      mapInstanceRef.current = map;
    }

    init();
    return () => { map?.remove(); };
  }, []);

  function handleConfirm() {
    const map = mapInstanceRef.current as { getCenter: () => { lat: number; lng: number } } | null;
    if (!map) return;
    const { lat, lng } = map.getCenter();
    onConfirm(lat, lng);
  }

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 200,
      display: "flex", flexDirection: "column",
      backgroundColor: "var(--paper)",
    }}>
      {/* Header */}
      <div style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, flexShrink: 0, borderBottom: "1px solid var(--line)" }}>
        <button onClick={onClose} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }} aria-label="關閉">
          <X size={22} color="var(--ink)" />
        </button>
        <div>
          <p style={{ fontFamily: "var(--font-heading)", fontSize: 16, color: "var(--ink)" }}>選擇拍照地點</p>
          <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)" }}>移動地圖，將十字對準拍照位置</p>
        </div>
      </div>

      {/* Map */}
      <div style={{ flex: 1, position: "relative" }}>
        <div ref={mapRef} style={{ width: "100%", height: "100%" }} />
        {/* 十字準心 */}
        <div style={{
          position: "absolute", top: "50%", left: "50%",
          transform: "translate(-50%, -50%)",
          pointerEvents: "none",
        }}>
          <Crosshair size={40} color="var(--persimmon)" weight="bold" />
        </div>
      </div>

      {/* Confirm */}
      <div style={{ padding: "16px", flexShrink: 0, borderTop: "1px solid var(--line)" }}>
        <button onClick={handleConfirm} style={{
          width: "100%", padding: "15px 0", borderRadius: 10,
          border: "none", backgroundColor: "var(--persimmon)",
          color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)",
          cursor: "pointer", minHeight: 44,
        }}>
          確認此位置
        </button>
      </div>
    </div>
  );
}

// ── 位置狀態列 ───────────────────────────────────────────────────────────────

function LocBar({ loc, onRetry, onManual }: {
  loc: LocState;
  onRetry: () => void;
  onManual: () => void;
}) {
  if (loc.status === "ok") {
    const label =
      loc.source === "exif" ? "從照片取得位置" :
      loc.source === "manual" ? "手動選擇的位置" :
      `GPS 定位（±${Math.round(loc.accuracy)}m）`;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--moss)", backgroundColor: "var(--paper-raised)" }}>
        <SealCheck size={16} color="var(--moss)" weight="fill" />
        <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--moss)" }}>{label}</span>
      </div>
    );
  }
  if (loc.status === "denied") {
    return (
      <div style={{ padding: "14px 16px", borderRadius: 12, border: "1px solid var(--persimmon)", backgroundColor: "var(--paper-raised)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <Warning size={18} color="var(--persimmon)" />
          <span style={{ fontSize: 14, color: "var(--ink)", fontFamily: "var(--font-heading)" }}>需要位置資訊</span>
        </div>
        <p style={{ fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 12 }}>
          選取你用 <strong>iPhone 相機</strong>拍的照片，位置會自動帶入。<br />
          或開啟 Safari 定位：網址列 <strong>AA</strong> → 網站設定 → 位置 → <strong>允許</strong>
        </p>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onRetry} style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "1px solid var(--persimmon)", backgroundColor: "transparent", color: "var(--persimmon)", fontSize: 13, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
            重新取得定位
          </button>
          <button onClick={onManual} style={{ flex: 1, padding: "10px 0", borderRadius: 8, border: "none", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 13, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
            在地圖上選
          </button>
        </div>
      </div>
    );
  }
  if (loc.status === "requesting") {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
        <MapPin size={16} color="var(--ink-soft)" />
        <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>取得定位中…</span>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
      <MapPin size={16} color="var(--ink-soft)" />
      <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>選取照片後自動取得位置</span>
    </div>
  );
}

// ── 主頁面 ────────────────────────────────────────────────────────────────────

export default function CapturePage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loc, setLoc] = useState<LocState>({ status: "requesting" });
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [showPicker, setShowPicker] = useState(false);
  const [pendingDetections, setPendingDetections] = useState<Detection[] | null>(null);
  const [showFullscreen, setShowFullscreen] = useState(false);

  // tryGps does NOT set "requesting" — caller sets it first to avoid synchronous setState in effect
  const tryGps = useCallback(() => {
    if (!navigator.geolocation) { setLoc({ status: "error" }); return; }
    navigator.geolocation.getCurrentPosition(
      pos => setLoc({
        status: "ok",
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        source: "gps",
      }),
      (err) => {
        setLoc(err.code === 1 ? { status: "denied" } : { status: "error" });
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }, []);

  function handleRetry() {
    setLoc({ status: "requesting" });
    tryGps();
  }

  useEffect(() => { setTimeout(tryGps, 0); }, [tryGps]);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setUploadError("");

    try {
      const exifr = (await import("exifr")).default;
      const gps = await exifr.gps(file);
      if (gps?.latitude && gps?.longitude) {
        setLoc({ status: "ok", lat: gps.latitude, lng: gps.longitude, accuracy: 15, source: "exif" });
        return;
      }
    } catch { /* ignore */ }

    // 照片沒有 EXIF GPS：顯示警告，讓使用者手動選點，不自動用當前瀏覽器 GPS
    setLoc({ status: "denied" });
  }

  function handleManualConfirm(lat: number, lng: number) {
    setLoc({ status: "ok", lat, lng, accuracy: 100, source: "manual" });
    setShowPicker(false);
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setUploadError("請先選擇照片"); return; }
    if (loc.status !== "ok") { setUploadError("取得位置中，請稍候再試"); return; }

    setUploading(true);
    setUploadError("");

    const form = new FormData();
    form.append("photo", file);
    form.append("lat", String(loc.lat));
    form.append("lng", String(loc.lng));
    form.append("accuracy_m", String(loc.accuracy));
    form.append("location_source", loc.source === "manual" ? "manual" : "gps");

    const res = await fetch("/api/sightings", { method: "POST", body: form });
    const data = await res.json();
    setUploading(false);

    if (!res.ok) {
      const msg = data.message || copy.capture.qualityErrors[data.error as string] || data.error || "上傳失敗";
      setUploadError(msg);
      return;
    }

    if (data.needs_selection) {
      // 多隻動物：inline 選擇，不跳頁、不先存檔（補充決定 2+3）
      setPendingDetections(data.detections as Detection[]);
      return;
    }

    if (data.candidate_count > 0) {
      router.push(`/capture/${data.sighting_id}/match`);
    } else {
      router.push(`/capture/${data.sighting_id}/new`);
    }
  }

  async function handleAnimalSelect(d: Detection) {
    const file = fileRef.current?.files?.[0];
    if (!file || loc.status !== "ok") return;

    setUploading(true);
    setUploadError("");

    const form = new FormData();
    form.append("photo", file);
    form.append("lat", String(loc.lat));
    form.append("lng", String(loc.lng));
    form.append("accuracy_m", String(loc.accuracy));
    form.append("location_source", loc.source === "manual" ? "manual" : "gps");
    form.append("selected_x1", String(d.box.x1));
    form.append("selected_y1", String(d.box.y1));
    form.append("selected_x2", String(d.box.x2));
    form.append("selected_y2", String(d.box.y2));
    form.append("selected_species", d.species);
    form.append("selected_confidence", String(d.confidence));

    const res = await fetch("/api/sightings", { method: "POST", body: form });
    const data = await res.json();
    setUploading(false);

    if (!res.ok) {
      setPendingDetections(null);
      const msg = data.message || copy.capture.qualityErrors[data.error as string] || data.error || "上傳失敗";
      setUploadError(msg);
      return;
    }

    if (data.candidate_count > 0) {
      router.push(`/capture/${data.sighting_id}/match`);
    } else {
      router.push(`/capture/${data.sighting_id}/new`);
    }
  }

  const canUpload = !!preview && !uploading && loc.status === "ok" && !pendingDetections;

  return (
    <>
      {showPicker && (
        <LocationPickerModal
          onConfirm={handleManualConfirm}
          onClose={() => setShowPicker(false)}
          initialLat={loc.status === "ok" ? loc.lat : undefined}
          initialLng={loc.status === "ok" ? loc.lng : undefined}
        />
      )}

      {showFullscreen && preview && (
        <div style={{ position: "fixed", inset: 0, zIndex: 300, backgroundColor: "var(--overlay)", display: "flex", flexDirection: "column" }}>
          <div style={{ padding: "12px 16px", display: "flex", justifyContent: "flex-end", flexShrink: 0 }}>
            <button
              onClick={() => setShowFullscreen(false)}
              style={{ width: 44, height: 44, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer" }}
              aria-label="關閉"
            >
              <X size={24} color="var(--on-overlay)" />
            </button>
          </div>
          <div style={{ flex: 1, overflow: "auto", display: "flex", alignItems: "center", justifyContent: "center", touchAction: "pan-x pan-y pinch-zoom" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="全螢幕預覽" style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", touchAction: "pinch-zoom" }} />
          </div>
        </div>
      )}

      <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column" }}>
        {/* Header */}
        <div style={{ padding: "16px 16px 8px", display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={() => router.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }} aria-label="返回">
            <CaretLeft size={22} color="var(--ink)" />
          </button>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>拍下來</h1>
        </div>

        <div style={{ flex: 1, padding: "0 16px 24px", display: "flex", flexDirection: "column", gap: 16, maxWidth: 390, margin: "0 auto", width: "100%" }}>
          <LocBar loc={loc} onRetry={handleRetry} onManual={() => setShowPicker(true)} />

          {preview ? (
            <div style={{ position: "relative", width: "100%", aspectRatio: "4/3", borderRadius: 14, border: "2px solid var(--moss)", backgroundColor: "var(--paper-raised)", overflow: "hidden" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={preview} alt="預覽" style={{ width: "100%", height: "100%", objectFit: "cover", touchAction: "pinch-zoom", display: "block" }} />
              {/* 放大全螢幕按鈕 */}
              <button
                onClick={() => setShowFullscreen(true)}
                style={{ position: "absolute", top: 8, right: 8, width: 36, height: 36, borderRadius: 8, backgroundColor: "var(--overlay-mid)", border: "1px solid var(--on-overlay-border)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                aria-label="放大檢視"
              >
                <ArrowsOut size={18} color="var(--on-overlay)" />
              </button>
              {/* 更換照片按鈕 */}
              <button
                onClick={() => fileRef.current?.click()}
                style={{ position: "absolute", bottom: 8, right: 8, padding: "6px 12px", borderRadius: 8, backgroundColor: "var(--overlay-mid)", border: "1px solid var(--on-overlay-border)", color: "var(--on-overlay)", fontSize: 12, fontFamily: "var(--font-body)", cursor: "pointer" }}
              >
                更換照片
              </button>
            </div>
          ) : (
            <button onClick={() => fileRef.current?.click()}
              style={{ width: "100%", aspectRatio: "4/3", borderRadius: 14, border: "2px dashed var(--line)", backgroundColor: "var(--paper-raised)", cursor: "pointer", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
                <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--persimmon)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Camera size={28} color="var(--paper)" weight="bold" />
                </div>
                <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>點此拍照或選擇照片</p>
              </div>
            </button>
          )}

          <input ref={fileRef} type="file" accept="image/*"
            onChange={handleFileChange} style={{ display: "none" }} />

          {uploadError && (
            <div style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--persimmon)", backgroundColor: "var(--paper-raised)", display: "flex", alignItems: "center", gap: 8 }}>
              <Warning size={16} color="var(--persimmon)" />
              <p style={{ fontSize: 13, color: "var(--persimmon)" }}>{uploadError}</p>
            </div>
          )}

          {/* 多隻動物選擇 UI（inline，不跳頁） */}
          {pendingDetections && (
            <div>
              <div style={{ marginBottom: 10 }}>
                <p style={{ fontFamily: "var(--font-heading)", fontSize: 15, color: "var(--ink)" }}>
                  {copy.capture.multipleAnimals}
                </p>
                <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", marginTop: 2 }}>
                  {copy.capture.multipleAnimalsDetail}
                </p>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {pendingDetections.map((d, i) => (
                  <button
                    key={i}
                    onClick={() => handleAnimalSelect(d)}
                    disabled={uploading}
                    style={{
                      width: "100%", padding: "14px 16px", borderRadius: 12,
                      border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)",
                      cursor: uploading ? "not-allowed" : "pointer",
                      textAlign: "left", display: "flex", alignItems: "center", gap: 14,
                      opacity: uploading ? 0.6 : 1,
                    }}
                  >
                    <div style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: "var(--persimmon)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                      {d.species === "cat"
                        ? <Cat size={22} color="var(--paper)" weight="fill" />
                        : <Dog size={22} color="var(--paper)" weight="fill" />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: 4 }}>
                        第 {i + 1} 隻 — {d.species === "cat" ? "貓" : "狗"}
                      </p>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: "var(--line)", overflow: "hidden" }}>
                          <div style={{ width: `${Math.round(d.confidence * 100)}%`, height: "100%", borderRadius: 3, backgroundColor: "var(--moss)" }} />
                        </div>
                        <span style={{ fontSize: 11, fontFamily: "var(--font-mono)", color: "var(--ink-soft)", flexShrink: 0 }}>{Math.round(d.confidence * 100)}%</span>
                      </div>
                    </div>
                    <span style={{ fontSize: 12, fontFamily: "var(--font-heading)", color: "var(--paper)", backgroundColor: "var(--moss)", padding: "7px 12px", borderRadius: 7, flexShrink: 0 }}>選這隻</span>
                  </button>
                ))}
              </div>
              <button
                onClick={() => { setPendingDetections(null); setUploadError(""); }}
                style={{ marginTop: 10, width: "100%", padding: "12px 0", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "transparent", color: "var(--ink-soft)", fontSize: 14, fontFamily: "var(--font-body)", cursor: "pointer", minHeight: 44 }}
              >
                重新選擇照片
              </button>
            </div>
          )}

          {!pendingDetections && (
            <button onClick={handleUpload} disabled={!canUpload}
              style={{ padding: "15px 0", borderRadius: 10, border: "none", backgroundColor: canUpload ? "var(--persimmon)" : "var(--line)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: canUpload ? "pointer" : "not-allowed", minHeight: 44 }}>
              {uploading ? "AI 分析中…" : "確認上傳"}
            </button>
          )}

          <p style={{ fontSize: 11, color: "var(--ink-soft)", textAlign: "center", fontFamily: "var(--font-mono)", lineHeight: 1.6 }}>
            上傳即表示同意使用條款。<br />照片位置資訊會被記錄以供追蹤。
          </p>
        </div>
      </div>
    </>
  );
}
