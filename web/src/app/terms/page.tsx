import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

export default function TermsPage() {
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

      <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 24, color: "var(--ink)", marginBottom: 6 }}>使用條款</h1>
      <p style={{ fontFamily: "var(--font-mono)", fontSize: 11, color: "var(--ink-soft)", marginBottom: 28 }}>請在使用浪跡前詳閱以下條款</p>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>一、服務說明</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          浪跡提供流浪動物個體追蹤、目擊紀錄、絕育任務管理等功能。本服務旨在促進市民協作，建立流浪動物的長期族群紀錄，供動保與研究用途參考。
        </p>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>二、使用者義務</h2>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 8 }}>只上傳您本人拍攝的照片，不得使用他人作品</li>
          <li style={{ marginBottom: 8 }}>拍攝時請與動物保持安全距離，不干擾動物的正常行為</li>
          <li style={{ marginBottom: 8 }}>不得以任何方式傷害、騷擾或引誘動物</li>
          <li>提供資料時請據實填寫，不得故意輸入錯誤資訊</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>三、誘捕絕育條款</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 8 }}>
          使用浪跡建立誘捕絕育任務的使用者，須自行承擔以下責任：
        </p>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 6 }}>誘捕、運送、手術及術後照護等所有費用由執行者自行負擔</li>
          <li style={{ marginBottom: 6 }}>操作誘籠及接觸動物時的人身安全由執行者自行負責</li>
          <li>手術應委由合格獸醫師執行，不得自行施術</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>四、禁止行為</h2>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: 20 }}>
          <li style={{ marginBottom: 8 }}>騷擾、虐待或傷害任何動物</li>
          <li style={{ marginBottom: 8 }}>在未經同意的情況下公開揭露他人的個人位置資訊</li>
          <li style={{ marginBottom: 8 }}>偽造動物紀錄、捏造位置或上傳無關照片</li>
          <li style={{ marginBottom: 8 }}>濫用投票機制，蓄意通過或否決不實紀錄</li>
          <li>將本服務用於商業或廣告目的</li>
        </ul>
      </section>

      <section style={{ marginBottom: 28 }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>五、免責聲明</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8, marginBottom: 8 }}>
          浪跡的動物辨識結果由 AI 提供，僅供參考，不保證百分之百準確。使用者依本服務資料所採取的任何行動，均由使用者自行承擔風險與責任。
        </p>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          本服務不提供任何動物福利、動物行為、獸醫或法律方面的專業建議。
        </p>
      </section>

      <section>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 17, color: "var(--ink)", marginBottom: 10 }}>六、聯絡</h2>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.8 }}>
          如對本條款有任何疑問，請聯絡：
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
