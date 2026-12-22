"use client";

export const dynamic = "force-dynamic";

import { MapPin } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

export default function MapPage() {
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 24px" }}>
        <div style={{ width: 72, height: 72, borderRadius: 999, backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
          <MapPin size={32} color="var(--ink-soft)" weight="duotone" />
        </div>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: 8 }}>地圖</h2>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7 }}>即將推出<br />浪浪活動範圍地圖</p>
      </div>
      <BottomNav />
    </div>
  );
}
