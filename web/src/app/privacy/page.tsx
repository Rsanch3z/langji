import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

export default function PrivacyPage() {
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

      <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", marginBottom: 6 }}>隱私權政策</h1>
      <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginBottom: 28 }}>依據中華民國個人資料保護法</p>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>一、收集的個人資料</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 8 }}>
          我們在您使用浪跡時，可能收集以下資料：
        </p>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 6 }}>帳號資訊：Email 地址、使用者暱稱</li>
          <li style={{ marginBottom: 6 }}>照片：您上傳的動物照片</li>
          <li>拍照時的 GPS 位置（經緯度）</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>二、資料用途</h2>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 6 }}>提供流浪動物個體追蹤服務</li>
          <li style={{ marginBottom: 6 }}>族群數量研究與動保政策參考</li>
          <li>AI 模型訓練與效能評估（照片資料）</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>三、保存期間</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 8 }}>
          個人識別資料（帳號資訊）保存至帳號刪除為止。
        </p>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          刪除帳號後，您上傳的目擊紀錄及照片將匿名化保留，以維持動物個體紀錄的完整性，但所有與您身分相關的資訊將被移除。
        </p>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>四、您的權利</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 8 }}>
          依據個人資料保護法，您有以下權利：
        </p>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 6 }}>查詢或請求閱覽您的個人資料</li>
          <li style={{ marginBottom: 6 }}>請求更正不正確的個人資料</li>
          <li style={{ marginBottom: 6 }}>請求刪除您的帳號及個人識別資料</li>
          <li>請求停止蒐集、處理或利用您的個人資料</li>
        </ul>
      </section>

      <section>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>五、聯絡方式</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          如需行使上述權利，或有任何隱私相關問題，請聯絡：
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
