"use client";

import { useRouter, usePathname } from "next/navigation";
import { MapTrifold, BookOpenText, Camera, HandHeart, UserCircle } from "@phosphor-icons/react";

export default function BottomNav() {
  const router = useRouter();
  const path = usePathname();

  const left = [
    { label: "地圖", icon: MapTrifold, href: "/map" },
    { label: "圖鑑", icon: BookOpenText, href: "/dex" },
  ];
  const right = [
    { label: "行動", icon: HandHeart, href: "/action" },
    { label: "我的", icon: UserCircle, href: "/me" },
  ];

  const isActive = (href: string) => path === href || (href === "/action" && path.startsWith("/leaderboard"));

  return (
    <div style={{
      borderTop: "1px solid var(--line)",
      backgroundColor: "var(--paper-raised)",
      display: "flex",
      justifyContent: "space-around",
      alignItems: "flex-end",
      padding: "10px 8px calc(10px + env(safe-area-inset-bottom))",
      flexShrink: 0,
    }}>
      {left.map(({ label, icon: Icon, href }) => {
        const active = isActive(href);
        const color = active ? "var(--moss)" : "var(--ink-soft)";
        return (
          <button key={label} onClick={() => router.push(href)}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer", padding: "4px 8px" }}
            aria-label={label}>
            <Icon size={22} color={color} weight={active ? "fill" : "regular"} />
            <span style={{ fontSize: 11, fontFamily: "var(--font-body)", color }}>{label}</span>
          </button>
        );
      })}

      {/* 拍照 FAB */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <button onClick={() => router.push("/capture")}
          style={{ width: 56, height: 56, borderRadius: 999, backgroundColor: "var(--persimmon)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", boxShadow: "0 4px 12px rgba(0,0,0,0.15)", marginTop: -28 }}
          aria-label="拍下來">
          <Camera size={26} color="var(--paper)" weight="bold" />
        </button>
        <span style={{ fontSize: 11, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginTop: 4 }}>拍照</span>
      </div>

      {right.map(({ label, icon: Icon, href }) => {
        const active = isActive(href);
        const color = active ? "var(--moss)" : "var(--ink-soft)";
        return (
          <button key={label} onClick={() => router.push(href)}
            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, background: "none", border: "none", cursor: "pointer", padding: "4px 8px" }}
            aria-label={label}>
            <Icon size={22} color={color} weight={active ? "fill" : "regular"} />
            <span style={{ fontSize: 11, fontFamily: "var(--font-body)", color }}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
