"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/org", label: "概覽" },
  { href: "/org/animals", label: "動物" },
  { href: "/org/review", label: "裁定" },
  { href: "/org/announce", label: "宣導" },
  { href: "/org/trap", label: "誘捕" },
  { href: "/org/partners", label: "夥伴" },
  { href: "/org/trappers", label: "誘捕員" },
  { href: "/org/reports", label: "報表" },
  { href: "/org/ai-settings", label: "AI 設定" },
];

export default function OrgMobileNav() {
  const currentPath = usePathname();

  return (
    <div
      className="org-mobile-nav"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        display: "none",
        alignItems: "center",
        gap: 0,
        padding: "0 8px",
        borderTop: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        height: 48,
        overflowX: "auto",
        boxShadow: "var(--shadow-nav)",
      }}
    >
      {links.map(({ href, label }) => {
        const active =
          href === "/org" ? currentPath === "/org" : currentPath.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            prefetch
            style={{
              padding: "0 12px",
              height: "100%",
              display: "flex",
              alignItems: "center",
              fontFamily: "var(--font-body)",
              fontSize: 14,
              color: active ? "var(--moss)" : "var(--ink-soft)",
              textDecoration: "none",
              borderTop: active ? "2px solid var(--moss)" : "2px solid transparent",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {label}
          </Link>
        );
      })}
    </div>
  );
}
