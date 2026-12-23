"use client";

export const dynamic = "force-dynamic";

import { ChartBar, DownloadSimple } from "@phosphor-icons/react";

interface ExportCard {
  title: string;
  description: string;
  url: string;
}

const EXPORT_CARDS: ExportCard[] = [
  {
    title: "動物清單 CSV",
    description: "所有動物的基本資料",
    url: "/api/org/export?type=animals&format=csv",
  },
  {
    title: "目擊紀錄 CSV",
    description: "所有已確認目擊的記錄",
    url: "/api/org/export?type=sightings&format=csv",
  },
];

export default function OrgReportsPage() {
  return (
    <div style={{ padding: "28px 28px 48px", maxWidth: 760 }}>
      {/* Header */}
      <div style={{ marginBottom: 28, display: "flex", alignItems: "center", gap: 10 }}>
        <ChartBar size={22} color="var(--ochre)" weight="fill" />
        <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 22, color: "var(--ink)" }}>
          報表匯出
        </h1>
      </div>

      {/* Export cards */}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {EXPORT_CARDS.map((card) => (
          <div
            key={card.url}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "20px 20px",
              borderRadius: 12,
              border: "1px solid var(--line)",
              backgroundColor: "var(--paper-raised)",
            }}
          >
            <div>
              <p
                style={{
                  fontFamily: "var(--font-heading)",
                  fontSize: 15,
                  color: "var(--ink)",
                  marginBottom: 4,
                }}
              >
                {card.title}
              </p>
              <p
                style={{
                  fontFamily: "var(--font-body)",
                  fontSize: 13,
                  color: "var(--ink-soft)",
                }}
              >
                {card.description}
              </p>
            </div>
            <button
              onClick={() => window.open(card.url)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 7,
                padding: "9px 18px",
                borderRadius: 10,
                border: "1px solid var(--line)",
                backgroundColor: "var(--paper)",
                color: "var(--ink)",
                fontFamily: "var(--font-body)",
                fontSize: 13,
                cursor: "pointer",
                flexShrink: 0,
                marginLeft: 16,
              }}
            >
              <DownloadSimple size={15} />
              下載
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
