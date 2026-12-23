"use client";

export const dynamic = "force-dynamic";

import { Stethoscope } from "@phosphor-icons/react";

export default function OrgPartnersPage() {
  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 760 }}>
      {/* Header */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)" }}>
          夥伴管理
        </h1>
      </div>

      {/* Placeholder */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 16,
          padding: "64px 24px",
          borderRadius: 16,
          border: "1px dashed var(--line)",
          backgroundColor: "var(--paper-raised)",
          textAlign: "center",
        }}
      >
        <Stethoscope size={48} color="var(--ink-soft)" weight="duotone" />
        <p
          style={{
            fontFamily: "var(--font-body)",
            fontSize: 15,
            color: "var(--ink)",
            lineHeight: 1.5,
          }}
        >
          夥伴管理（獸醫院、借籠點）功能尚在開發中
        </p>
        <p
          style={{
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            color: "var(--ink-soft)",
          }}
        >
          預計於 M6 完成
        </p>
      </div>
    </div>
  );
}
