"use client";

export const dynamic = "force-dynamic";

import { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Camera, MapPin, Warning, ArrowLeft, CheckCircle } from "@phosphor-icons/react";

type LocSource = "gps" | "exif"; // exif maps to "gps" in DB (EXIF IS GPS data)
type LocState =
  | { status: "idle" }
  | { status: "requesting" }
  | { status: "ok"; lat: number; lng: number; accuracy: number; source: LocSource }
  | { status: "denied" }
  | { status: "error" };

export default function CapturePage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loc, setLoc] = useState<LocState>({ status: "idle" });
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  // 頁面載入時嘗試 GPS（背景執行，不擋 UI）
  useEffect(() => {
    tryGps();
  }, []);

  function tryGps() {
    if (!navigator.geolocation) return;
    setLoc({ status: "requesting" });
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
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setUploadError("");

    // 先嘗試從照片 EXIF 讀 GPS（iPhone 相機照片幾乎都有）
    try {
      const exifr = (await import("exifr")).default;
      const gps = await exifr.gps(file);
      if (gps?.latitude && gps?.longitude) {
        setLoc({ status: "ok", lat: gps.latitude, lng: gps.longitude, accuracy: 15, source: "exif" });
        return;
      }
    } catch {
      // exifr 失敗就繼續用 GPS
    }

    // EXIF 沒有 GPS 且目前不是 ok → 嘗試瀏覽器定位
    if (loc.status !== "ok") {
      tryGps();
    }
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
    form.append("location_source", loc.source === "exif" ? "gps" : loc.source);

    const res = await fetch("/api/sightings", { method: "POST", body: form });
    const data = await res.json();
    setUploading(false);

    if (!res.ok) {
      if (data.error === "no_animal") setUploadError("偵測不到貓或狗，請重拍");
      else if (data.error === "AI service unavailable") setUploadError("AI 服務離線，請稍後再試");
      else setUploadError(data.error || "上傳失敗");
      return;
    }

    if (data.candidate_count > 0) {
      router.push(`/capture/${data.sighting_id}/match`);
    } else {
      router.push(`/capture/${data.sighting_id}/new`);
    }
  }

  // 位置狀態列
  function LocBar() {
    if (loc.status === "ok") {
      const label = loc.source === "exif" ? "從照片取得位置" : `GPS 定位（±${Math.round(loc.accuracy)}m）`;
      return (
        <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--moss)", backgroundColor: "var(--paper-raised)" }}>
          <CheckCircle size={16} color="var(--moss)" weight="fill" />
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
            或開啟 Safari 定位：<br />
            網址列 <strong>AA</strong> → 網站設定 → 位置 → <strong>允許</strong>
          </p>
          <button onClick={tryGps}
            style={{ width: "100%", padding: "10px 0", borderRadius: 8, border: "1px solid var(--persimmon)", backgroundColor: "transparent", color: "var(--persimmon)", fontSize: 13, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
            重新取得定位
          </button>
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
    // idle or error — 點照片後會觸發
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)" }}>
        <MapPin size={16} color="var(--ink-soft)" />
        <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>選取照片後自動取得位置</span>
      </div>
    );
  }

  const canUpload = !!preview && !uploading && loc.status === "ok";

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <div style={{ padding: "16px 16px 8px", display: "flex", alignItems: "center", gap: 8 }}>
        <button onClick={() => router.back()} style={{ minWidth: 44, minHeight: 44, display: "flex", alignItems: "center", background: "none", border: "none", cursor: "pointer" }} aria-label="返回">
          <ArrowLeft size={22} color="var(--ink)" />
        </button>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)" }}>拍下來</h1>
      </div>

      <div style={{ flex: 1, padding: "0 16px 24px", display: "flex", flexDirection: "column", gap: 16, maxWidth: 390, margin: "0 auto", width: "100%" }}>
        {/* 位置狀態 */}
        <LocBar />

        {/* 照片預覽 / 選擇 */}
        <button onClick={() => fileRef.current?.click()}
          style={{ width: "100%", aspectRatio: "4/3", borderRadius: 14, border: `2px dashed ${preview ? "var(--moss)" : "var(--line)"}`, backgroundColor: "var(--paper-raised)", cursor: "pointer", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="預覽" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
              <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--persimmon)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Camera size={28} color="var(--paper)" weight="bold" />
              </div>
              <p style={{ fontSize: 14, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>點此拍照或選擇照片</p>
            </div>
          )}
        </button>

        <input ref={fileRef} type="file" accept="image/*" capture="environment"
          onChange={handleFileChange} style={{ display: "none" }} />

        {uploadError && (
          <div style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--persimmon)", backgroundColor: "var(--paper-raised)", display: "flex", alignItems: "center", gap: 8 }}>
            <Warning size={16} color="var(--persimmon)" />
            <p style={{ fontSize: 13, color: "var(--persimmon)" }}>{uploadError}</p>
          </div>
        )}

        <button onClick={handleUpload} disabled={!canUpload}
          style={{ padding: "15px 0", borderRadius: 10, border: "none", backgroundColor: canUpload ? "var(--persimmon)" : "var(--line)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: canUpload ? "pointer" : "not-allowed", minHeight: 44 }}>
          {uploading ? "AI 分析中…" : "確認上傳"}
        </button>

        <p style={{ fontSize: 11, color: "var(--ink-soft)", textAlign: "center", fontFamily: "var(--font-mono)", lineHeight: 1.6 }}>
          上傳即表示同意使用條款。<br />照片位置資訊會被記錄以供追蹤。
        </p>
      </div>
    </div>
  );
}
