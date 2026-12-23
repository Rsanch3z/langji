"use client";

import { usePathname } from "next/navigation";
import OrgSidebar from "@/components/OrgSidebar";

export default function OrgLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <>
      {/* Mobile top nav (< 768px) */}
      <style>{`
        @media (max-width: 767px) {
          .org-sidebar { display: none !important; }
          .org-mobile-nav { display: flex !important; }
          .org-main { padding-top: 0 !important; }
        }
        @media (min-width: 768px) {
          .org-mobile-nav { display: none !important; }
        }
      `}</style>

      <div
        style={{
          display: "flex",
          minHeight: "100dvh",
          backgroundColor: "var(--paper)",
          maxWidth: 1200,
          margin: "0 auto",
        }}
      >
        {/* Sidebar — desktop */}
        <div className="org-sidebar">
          <OrgSidebar currentPath={pathname} />
        </div>

        {/* Mobile top nav */}
        <MobileNav currentPath={pathname} />

        {/* Main content */}
        <main
          className="org-main"
          style={{
            flex: 1,
            minWidth: 0,
            overflowY: "auto",
          }}
        >
          {children}
        </main>
      </div>
    </>
  );
}

function MobileNav({ currentPath }: { currentPath: string }) {
  const links = [
    { href: "/org", label: "概覽" },
    { href: "/org/animals", label: "動物" },
    { href: "/org/review", label: "裁定" },
    { href: "/org/trap", label: "誘捕" },
    { href: "/org/reports", label: "報表" },
  ];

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
