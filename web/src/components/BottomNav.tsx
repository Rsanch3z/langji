"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MapTrifold, BookOpenText, Camera, HandHeart, UserCircle } from "@phosphor-icons/react";

export default function BottomNav() {
  const path = usePathname();

  const left = [
    { label: "地圖", icon: MapTrifold, href: "/map" },
    { label: "圖鑑", icon: BookOpenText, href: "/dex" },
  ];
  const right = [
    { label: "行動", icon: HandHeart, href: "/action" },
    { label: "我的", icon: UserCircle, href: "/me" },
  ];

  const isActive = (href: string) => path === href || (href === "/action" && (path.startsWith("/leaderboard") || path.startsWith("/trap") || path.startsWith("/votes")));

  const navBtn = (href: string, label: string, icon: React.ComponentType<{ size: number; color: string; weight: "fill" | "regular" }>) => {
    const Icon = icon;
    const active = isActive(href);
    const color = active ? "var(--moss)" : "var(--ink-soft)";
    return (
      <Link key={label} href={href} prefetch style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3, minWidth: 44, minHeight: 44, textDecoration: "none", padding: "4px 8px" }} aria-label={label}>
        <Icon size={22} color={color} weight={active ? "fill" : "regular"} />
        <span style={{ fontSize: 12, fontFamily: "var(--font-body)", color }}>{label}</span>
      </Link>
    );
  };

  return (
    <div style={{
      backgroundColor: "var(--paper-raised)",
      boxShadow: "var(--shadow-nav)",
      display: "flex",
      justifyContent: "space-around",
      alignItems: "flex-end",
      padding: "10px 8px calc(10px + env(safe-area-inset-bottom))",
      flexShrink: 0,
      position: "relative",
      zIndex: 100,
    }}>
      {left.map(({ label, icon, href }) => navBtn(href, label, icon))}

      {/* 拍照 FAB */}
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <Link href="/capture" prefetch
          style={{ width: 56, height: 56, borderRadius: 999, backgroundColor: "var(--persimmon)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", textDecoration: "none", boxShadow: "0 4px 12px rgba(0,0,0,0.15)", marginTop: -28 }}
          aria-label="拍下來">
          <Camera size={26} color="var(--paper)" weight="bold" />
        </Link>
        <span style={{ fontSize: 12, color: "var(--persimmon)", fontFamily: "var(--font-body)", marginTop: 4 }}>拍照</span>
      </div>

      {right.map(({ label, icon, href }) => navBtn(href, label, icon))}
    </div>
  );
}
