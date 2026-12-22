"use client";

export const dynamic = "force-dynamic";

import { User } from "@phosphor-icons/react";
import BottomNav from "@/components/BottomNav";

export default function MePage() {
  return (
    <div style={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: "var(--paper)", maxWidth: 390, margin: "0 auto" }}>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", padding: "0 24px" }}>
        <div style={{ width: 72, height: 72, borderRadius: 999, backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
          <User size={32} color="var(--ink-soft)" weight="duotone" />
        </div>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: 8 }}>我的</h2>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7 }}>個人頁面即將推出</p>
      </div>
      <BottomNav />
    </div>
  );
}
