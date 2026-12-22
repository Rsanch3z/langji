"use client";

export const dynamic = "force-dynamic";

import { useRef, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Camera, MapPin, Warning, ArrowLeft } from "@phosphor-icons/react";

type LocState =
  | { status: "requesting" }
  | { status: "ok"; lat: number; lng: number; accuracy: number; source: "gps" }
  | { status: "denied" }   // 曾拒絕，需要去設定改
  | { status: "error"; message: string };

export default function CapturePage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loc, setLoc] = useState<LocState>({ status: "requesting" });
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  function requestLocation() {
    if (!navigator.geolocation) {
      setLoc({ status: "error", message: "此裝置不支援定位" });
      return;
    }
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
        // PERMISSION_DENIED = 1
        if (err.code === 1) {
          setLoc({ status: "denied" });
        } else {
          setLoc({ status: "error", message: "無法取得位置，請稍後再試" });
        }
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  }

  useEffect(() => { requestLocation(); }, []);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPreview(URL.createObjectURL(file));
    setError("");
  }

  async function handleUpload() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setError("請先選擇照片"); return; }
    if (loc.status !== "ok") { setError("等待定位中…"); return; }

    setUploading(true);
    setError("");

    const form = new FormData();
    form.append("photo", file);
    form.append("lat", String(loc.lat));
    form.append("lng", String(loc.lng));
    form.append("accuracy_m", String(loc.accuracy));
    form.append("location_source", loc.source);

    const res = await fetch("/api/sightings", { method: "POST", body: form });
    const data = await res.json();
    setUploading(false);

    if (!res.ok) {
      if (data.error === "no_animal") setError("偵測不到貓或狗，請重拍");
      else if (data.error === "AI service unavailable") setError("AI 服務離線，請稍後再試");
      else setError(data.error || "上傳失敗");
      return;
    }

    if (data.candidate_count > 0) {
      router.push(`/capture/${data.sighting_id}/match`);
    } else {
      router.push(`/capture/${data.sighting_id}/new`);
    }
  }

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
        {/* 定位狀態 */}
        {loc.status === "denied" ? (
          <div style={{ padding: "16px", borderRadius: 12, border: "1px solid var(--persimmon)", backgroundColor: "var(--paper-raised)", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
            <Warning size={28} color="var(--persimmon)" />
            <p style={{ fontSize: 14, color: "var(--ink)", fontFamily: "var(--font-heading)" }}>位置權限被封鎖</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.8, textAlign: "left" }}>
              <strong>iPhone Safari 開啟方式：</strong><br />
              1. 點網址列左邊的「AA」<br />
              2. 選「網站設定」<br />
              3. 位置 → 允許<br />
              4. 回到此頁點下方按鈕
            </p>
            <button onClick={requestLocation}
              style={{ padding: "11px 28px", borderRadius: 10, border: "none", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 14, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
              重新取得定位
            </button>
          </div>
        ) : loc.status === "error" ? (
          <div style={{ padding: "16px", borderRadius: 12, border: "1px solid var(--persimmon)", backgroundColor: "var(--paper-raised)", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, textAlign: "center" }}>
            <Warning size={28} color="var(--persimmon)" />
            <p style={{ fontSize: 14, color: "var(--ink)", fontFamily: "var(--font-heading)" }}>無法取得位置</p>
            <p style={{ fontSize: 13, color: "var(--ink-soft)", lineHeight: 1.6 }}>{loc.message}</p>
            <button onClick={requestLocation}
              style={{ padding: "11px 28px", borderRadius: 10, border: "none", backgroundColor: "var(--persimmon)", color: "var(--paper)", fontSize: 14, fontFamily: "var(--font-heading)", cursor: "pointer", minHeight: 44 }}>
              重新取得定位
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: `1px solid ${loc.status === "ok" ? "var(--moss)" : "var(--line)"}`, backgroundColor: "var(--paper-raised)" }}>
            <MapPin size={16} color={loc.status === "ok" ? "var(--moss)" : "var(--ink-soft)"} weight={loc.status === "ok" ? "fill" : "regular"} />
            <span style={{ fontSize: 13, fontFamily: "var(--font-mono)", color: loc.status === "ok" ? "var(--moss)" : "var(--ink-soft)" }}>
              {loc.status === "requesting" ? "取得定位中…" : `定位完成（±${Math.round(loc.accuracy)}m）`}
            </span>
          </div>
        )}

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

        {error && (
          <div style={{ padding: "12px 14px", borderRadius: 10, border: "1px solid var(--persimmon)", backgroundColor: "var(--paper-raised)", display: "flex", alignItems: "center", gap: 8 }}>
            <Warning size={16} color="var(--persimmon)" />
            <p style={{ fontSize: 13, color: "var(--persimmon)" }}>{error}</p>
          </div>
        )}

        <button onClick={handleUpload} disabled={!preview || uploading || loc.status !== "ok"}
          style={{ padding: "15px 0", borderRadius: 10, border: "none", backgroundColor: (!preview || uploading || loc.status !== "ok") ? "var(--line)" : "var(--persimmon)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: (!preview || uploading) ? "not-allowed" : "pointer", minHeight: 44 }}>
          {uploading ? "AI 分析中…" : "確認上傳"}
        </button>

        <p style={{ fontSize: 11, color: "var(--ink-soft)", textAlign: "center", fontFamily: "var(--font-mono)", lineHeight: 1.6 }}>
          上傳即表示同意使用條款。<br />照片位置資訊會被記錄以供追蹤。
        </p>
      </div>
    </div>
  );
}
