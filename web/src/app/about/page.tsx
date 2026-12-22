import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

export default function AboutPage() {
  return (
    <div style={{
      minHeight: "100dvh",
      backgroundColor: "var(--paper)",
      padding: "0 16px 48px",
      maxWidth: 480,
      margin: "0 auto",
    }}>
      {/* 返回 */}
      <div style={{ padding: "16px 0 8px" }}>
        <Link href="/" style={{ display: "inline-flex", alignItems: "center", gap: 4, minHeight: 44, textDecoration: "none", color: "var(--ink-soft)" }}>
          <CaretLeft size={18} />
          <span style={{ fontFamily: "var(--font-body)", fontSize: 14 }}>返回</span>
        </Link>
      </div>

      <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", marginBottom: 8 }}>關於浪跡</h1>

      <p style={{ fontFamily: "var(--font-body)", fontSize: 16, color: "var(--ink)", lineHeight: 1.8, marginBottom: 32 }}>
        把路人零散的照片，接成每一隻浪浪的長期紀錄。
      </p>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 18, color: "var(--ink)", marginBottom: 12 }}>功能說明</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 10 }}>
          浪跡是一款流浪動物追蹤 App。任何人都可以拍下路上遇到的貓狗，AI 會自動辨識個體、建立長期紀錄。
        </p>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 10 }}>
          已收藏某隻動物的使用者，可以幫忙審核新照片是否為同一隻，讓紀錄更準確。有意誘捕絕育的使用者，也能在 App 內建立任務、記錄手術結果。
        </p>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          所有資料都是開放的族群觀察紀錄，幫助研究者和動保組織了解都市流浪動物的生存狀況。
        </p>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 18, color: "var(--ink)", marginBottom: 12 }}>資料集致謝</h2>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 8 }}>
            <strong style={{ color: "var(--ink)" }}>Sibetan dataset</strong>（CC BY 4.0）：用於 AI 模型回測與效能評估
          </li>
          <li style={{ marginBottom: 8 }}>
            <strong style={{ color: "var(--ink)" }}>Cat Individual Images</strong>（Kaggle）：用於 AI 模型回測與效能評估
          </li>
        </ul>
      </section>

      <section style={{ marginBottom: 32 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 18, color: "var(--ink)", marginBottom: 12 }}>比賽</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          本專案參加 <strong style={{ color: "var(--ink)" }}>AI for Pets 2027</strong> 競賽。
        </p>
      </section>

      <section>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 18, color: "var(--ink)", marginBottom: 12 }}>聯絡</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          有任何問題或建議，歡迎來信：
          <a
            href="mailto:hsuellen888@gmail.com"
            style={{ color: "var(--moss)", textDecoration: "none", fontFamily: "var(--font-mono)", marginLeft: 6 }}
          >
            hsuellen888@gmail.com
          </a>
        </p>
      </section>
    </div>
  );
}
