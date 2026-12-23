"use client";

import { usePathname } from "next/navigation";

const links = [
  { href: "/org", label: "概覽" },
  { href: "/org/animals", label: "動物" },
  { href: "/org/review", label: "裁定" },
  { href: "/org/trap", label: "誘捕" },
  { href: "/org/reports", label: "報表" },
];

export default function OrgMobileNav() {
  const currentPath = usePathname();

  return (
    <div
      className="org-mobile-nav"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 100,
        display: "none",
        alignItems: "center",
        gap: 0,
        padding: "0 8px",
        borderBottom: "1px solid var(--line)",
        backgroundColor: "var(--paper-raised)",
        height: 48,
        overflowX: "auto",
      }}
    >
      {links.map(({ href, label }) => {
        const active =
          href === "/org" ? currentPath === "/org" : currentPath.startsWith(href);
        return (
          <a
            key={href}
            href={href}
            style={{
              padding: "0 12px",
              height: "100%",
              display: "flex",
              alignItems: "center",
              fontFamily: "var(--font-body)",
              fontSize: 13,
              color: active ? "var(--moss)" : "var(--ink-soft)",
              textDecoration: "none",
              borderBottom: active ? "2px solid var(--moss)" : "2px solid transparent",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {label}
          </a>
        );
      })}
    </div>
  );
}
