"use client";

export const dynamic = "force-dynamic";

import { useRouter } from "next/navigation";
import { MapPin, BookOpen, Camera, Wrench, User, PawPrint } from "@phosphor-icons/react";

type Tab = "map" | "dex" | "action" | "me";

export default function HomePage() {
  const router = useRouter();

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column" }}>
      {/* Main content */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px 100px", textAlign: "center" }}>
        <div style={{ width: 72, height: 72, borderRadius: 999, backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 20 }}>
          <PawPrint size={32} color="var(--ink-soft)" weight="duotone" />
        </div>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: 8 }}>圖鑑空空的</h2>
        <p style={{ fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7 }}>拍下你看到的浪浪<br />收藏後會出現在這裡</p>
      </div>

      {/* Bottom nav */}
      <div style={{
        position: "fixed", bottom: 0, left: 0, right: 0,
        padding: "10px 8px calc(10px + env(safe-area-inset-bottom))",
        borderTop: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        display: "flex", justifyContent: "space-around", alignItems: "flex-end",
        maxWidth: 390, margin: "0 auto",
      }}>
        <NavBtn icon={<MapPin size={22} />} label="地圖" onClick={() => {}} />
        <NavBtn icon={<BookOpen size={22} weight="fill" />} label="圖鑑" active onClick={() => {}} />
        {/* 拍照 FAB */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: -20 }}>
          <button onClick={() => router.push("/capture")}
            style={{ width: 56, height: 56, borderRadius: 999, backgroundColor: "var(--persimmon)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 4px 12px rgba(0,0,0,0.15)" }}
            aria-label="拍下來">
            <Camera size={26} color="var(--paper)" weight="bold" />
          </button>
          <span style={{ fontSize: 11, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginTop: 4 }}>拍照</span>
        </div>
        <NavBtn icon={<Wrench size={22} />} label="行動" onClick={() => {}} />
        <NavBtn icon={<User size={22} />} label="我的" onClick={() => {}} />
      </div>
    </div>
  );
}

function NavBtn({ icon, label, active, onClick }: { icon: React.ReactNode; label: string; active?: boolean; onClick: () => void }) {
  const color = active ? "var(--moss)" : "var(--ink-soft)";
  return (
    <button onClick={onClick}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer", color }}
      aria-label={label}>
      <span style={{ color }}>{icon}</span>
      <span style={{ fontSize: 11, fontFamily: "var(--font-body)", color }}>{label}</span>
    </button>
  );
}
