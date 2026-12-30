"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Buildings,
  PawPrint,
  ChartBar,
  FunnelSimple,
  Package,
  Stethoscope,
  UsersThree,
  CaretLeft,
  WarningCircle,
  SlidersHorizontal,
} from "@phosphor-icons/react";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

function NavLink({ href, label, icon, active }: NavItem & { active: boolean }) {
  return (
    <Link
      href={href}
      prefetch
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 14px",
        borderRadius: 10,
        textDecoration: "none",
        fontFamily: "var(--font-body)",
        fontSize: 14,
        color: active ? "var(--moss)" : "var(--ink-soft)",
        backgroundColor: active ? "var(--moss-tint)" : "transparent",
        fontWeight: active ? 600 : 400,
        transition: "background-color 0.15s",
      }}
    >
      <span style={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
        {icon}
      </span>
      {label}
    </Link>
  );
}

export default function OrgSidebar() {
  const currentPath = usePathname();

  const navItems: NavItem[] = [
    {
      href: "/org",
      label: "概覽",
      icon: <Buildings size={18} weight={currentPath === "/org" ? "fill" : "regular"} color={currentPath === "/org" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/animals",
      label: "動物管理",
      icon: <PawPrint size={18} weight={currentPath.startsWith("/org/animals") ? "fill" : "regular"} color={currentPath.startsWith("/org/animals") ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/review",
      label: "待裁定",
      icon: <FunnelSimple size={18} weight={currentPath === "/org/review" ? "fill" : "regular"} color={currentPath === "/org/review" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/announce",
      label: "宣導管理",
      icon: <WarningCircle size={18} weight={currentPath === "/org/announce" ? "fill" : "regular"} color={currentPath === "/org/announce" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/trap",
      label: "誘捕任務",
      icon: <Package size={18} weight={currentPath === "/org/trap" ? "fill" : "regular"} color={currentPath === "/org/trap" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/partners",
      label: "夥伴管理",
      icon: <Stethoscope size={18} weight={currentPath === "/org/partners" ? "fill" : "regular"} color={currentPath === "/org/partners" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/trappers",
      label: "誘捕員",
      icon: <UsersThree size={18} weight={currentPath === "/org/trappers" ? "fill" : "regular"} color={currentPath === "/org/trappers" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/reports",
      label: "報表",
      icon: <ChartBar size={18} weight={currentPath === "/org/reports" ? "fill" : "regular"} color={currentPath === "/org/reports" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
    {
      href: "/org/ai-settings",
      label: "AI 設定",
      icon: <SlidersHorizontal size={18} weight={currentPath === "/org/ai-settings" ? "fill" : "regular"} color={currentPath === "/org/ai-settings" ? "var(--moss)" : "var(--ink-soft)"} />,
    },
  ];

  return (
    <aside
      style={{
        width: 220,
        flexShrink: 0,
        height: "100dvh",
        position: "sticky",
        top: 0,
        display: "flex",
        flexDirection: "column",
        borderRight: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        overflowY: "auto",
      }}
    >
      {/* Brand */}
      <div
        style={{
          padding: "24px 16px 20px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderBottom: "1px solid var(--line)",
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            backgroundColor: "var(--moss)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Buildings size={18} color="var(--paper)" weight="fill" />
        </div>
        <div>
          <p
            style={{
              fontFamily: "var(--font-heading)",
              fontSize: 14,
              color: "var(--ink)",
              lineHeight: 1.2,
            }}
          >
            機構後台
          </p>
          <p
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 12,
              color: "var(--ink-soft)",
              marginTop: 2,
            }}
          >
            浪跡
          </p>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: "12px 10px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {navItems.map((item) => (
            <NavLink
              key={item.href}
              href={item.href}
              label={item.label}
              icon={item.icon}
              active={
                item.href === "/org"
                  ? currentPath === "/org"
                  : currentPath.startsWith(item.href)
              }
            />
          ))}
        </div>
      </nav>

      {/* Footer: back to player UI */}
      <div style={{ padding: "12px 10px 20px", borderTop: "1px solid var(--line)" }}>
        <Link
          href="/map"
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "9px 14px",
            borderRadius: 10,
            textDecoration: "none",
            fontFamily: "var(--font-body)",
            fontSize: 12,
            color: "var(--ink-soft)",
          }}
        >
          <CaretLeft size={16} color="var(--ink-soft)" />
          玩家介面
        </Link>
      </div>
    </aside>
  );
}
