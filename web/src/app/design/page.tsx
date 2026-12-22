"use client";

import {
  Dog, Cat, Camera, MapTrifold, BookOpenText, UserCircle,
  UsersThree, ThumbsUp, ThumbsDown, MapPin, Path, Crosshair,
  ClockCounterClockwise, LockSimple, LockSimpleOpen, Scissors,
  SealCheck, ShieldCheck, WarningCircle, HourglassMedium,
  ImageBroken, Flag, Buildings, DownloadSimple, FunnelSimple,
  PawPrint, CaretLeft, X,
  HandHeart, Package, Warehouse, Stethoscope, QrCode, Timer,
  ArrowCounterClockwise, Trophy, Medal, Cpu, ChartBar, Receipt,
} from "@phosphor-icons/react";
import dynamic from "next/dynamic";
import CatSitting from "@/components/silhouettes/CatSitting";
import DogSitting from "@/components/silhouettes/DogSitting";
import DogStanding from "@/components/silhouettes/DogStanding";

const DesignMap = dynamic(() => import("@/components/DesignMap"), { ssr: false });

const ICONS = [
  { label: "狗", Icon: Dog },
  { label: "貓", Icon: Cat },
  { label: "拍照", Icon: Camera },
  { label: "地圖", Icon: MapTrifold },
  { label: "圖鑑", Icon: BookOpenText },
  { label: "我的", Icon: UserCircle },
  { label: "投票", Icon: UsersThree },
  { label: "同意", Icon: ThumbsUp },
  { label: "不同意", Icon: ThumbsDown },
  { label: "目擊位置", Icon: MapPin },
  { label: "軌跡", Icon: Path },
  { label: "目前定位", Icon: Crosshair },
  { label: "時間軸", Icon: ClockCounterClockwise },
  { label: "未收藏", Icon: LockSimple },
  { label: "剛解鎖", Icon: LockSimpleOpen },
  { label: "剪耳", Icon: Scissors },
  { label: "絕育已確認", Icon: SealCheck },
  { label: "受保護", Icon: ShieldCheck },
  { label: "受傷/提醒", Icon: WarningCircle },
  { label: "待確認", Icon: HourglassMedium },
  { label: "移出照片", Icon: ImageBroken },
  { label: "檢舉", Icon: Flag },
  { label: "機構", Icon: Buildings },
  { label: "匯出", Icon: DownloadSimple },
  { label: "篩選", Icon: FunnelSimple },
  { label: "新發現", Icon: PawPrint },
  { label: "返回", Icon: CaretLeft },
  { label: "關閉", Icon: X },
  { label: "行動", Icon: HandHeart },
  { label: "誘捕籠", Icon: Package },
  { label: "借籠點", Icon: Warehouse },
  { label: "獸醫院", Icon: Stethoscope },
  { label: "掃 QR Code", Icon: QrCode },
  { label: "看守計時", Icon: Timer },
  { label: "放回原地", Icon: ArrowCounterClockwise },
  { label: "排行榜", Icon: Trophy },
  { label: "徽章", Icon: Medal },
  { label: "晶片", Icon: Cpu },
  { label: "監督後台", Icon: ChartBar },
  { label: "收據證明", Icon: Receipt },
];

const COLORS: { name: string; var: string; hex: string; usage: string }[] = [
  { name: "--paper", var: "bg-paper", hex: "#F4EFE6", usage: "頁面底色" },
  { name: "--paper-raised", var: "bg-paper-raised", hex: "#FBF8F2", usage: "卡片、表單底色" },
  { name: "--ink", var: "text-ink", hex: "#1F2A24", usage: "主要文字" },
  { name: "--ink-soft", var: "text-ink-soft", hex: "#5B655E", usage: "次要文字" },
  { name: "--line", var: "border-line", hex: "#D9D1C3", usage: "分隔線、外框" },
  { name: "--moss", var: "bg-moss", hex: "#2F5D50", usage: "主色：按鈕、已收藏" },
  { name: "--moss-deep", var: "bg-moss-deep", hex: "#1E3F36", usage: "主色按下狀態" },
  { name: "--persimmon", var: "bg-persimmon", hex: "#D9693A", usage: "強調：拍照、新發現" },
  { name: "--stamp", var: "bg-stamp", hex: "#B23A2E", usage: "錯誤、移出、檢舉" },
  { name: "--ochre", var: "bg-ochre", hex: "#C9962E", usage: "待確認、提醒" },
  { name: "--silhouette", var: "bg-silhouette", hex: "#2B2B2B", usage: "未收藏剪影" },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-12">
      <h2
        className="text-xl mb-6 pb-2 border-b border-line font-mono text-ink"
        style={{ fontFamily: "var(--font-mono)" }}
      >
        {title}
      </h2>
      {children}
    </section>
  );
}

function SkeletonBlock({ className = "" }: { className?: string }) {
  return (
    <div
      className={`rounded-sm animate-pulse ${className}`}
      style={{ backgroundColor: "var(--line)", opacity: 0.5 }}
    />
  );
}

export default function DesignPage() {
  return (
    <div className="max-w-[480px] mx-auto px-4 py-8" style={{ backgroundColor: "var(--paper)" }}>
      <header className="mb-10">
        <p
          className="text-xs mb-1"
          style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}
        >
          設計系統 · 浪跡 v0.7
        </p>
        <h1
          className="text-3xl"
          style={{ fontFamily: "var(--font-heading)", color: "var(--ink)" }}
        >
          野外觀察筆記設計系統
        </h1>
        <p className="text-sm mt-2" style={{ color: "var(--ink-soft)" }}>
          本頁展示所有色彩、字體、圖示與元件，確認後才開始 M2 的畫面實作。
        </p>
        <div
          className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs"
          style={{
            backgroundColor: "var(--ochre)",
            color: "var(--paper)",
            fontFamily: "var(--font-mono)",
          }}
        >
          <HourglassMedium size={12} />
          示意資料 · is_demo = true
        </div>
      </header>

      {/* 色彩 */}
      <Section title="01 · 色彩">
        <div className="space-y-2">
          {COLORS.map((c) => (
            <div
              key={c.name}
              className="flex items-center gap-3 p-3 rounded-[14px] border"
              style={{
                backgroundColor: "var(--paper-raised)",
                borderColor: "var(--line)",
              }}
            >
              <div
                className="w-10 h-10 rounded-[10px] shrink-0 border"
                style={{ backgroundColor: `var(${c.name})`, borderColor: "var(--line)" }}
              />
              <div className="flex-1 min-w-0">
                <p
                  className="text-xs font-medium"
                  style={{ fontFamily: "var(--font-mono)", color: "var(--ink)" }}
                >
                  {c.name}
                </p>
                <p className="text-xs" style={{ color: "var(--ink-soft)" }}>
                  {c.hex} · {c.usage}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* 字體 */}
      <Section title="02 · 字體">
        <div className="space-y-8">
          {/* 標題字體 */}
          <div
            className="p-5 rounded-[14px] border"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
          >
            <p className="text-xs mb-4" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
              jf open 粉圓 — 動物名字、頁面標題
            </p>
            <p
              style={{ fontSize: "32px", fontFamily: "var(--font-heading)", color: "var(--ink)", lineHeight: 1.3 }}
            >
              橘柚
            </p>
            <p
              style={{ fontSize: "24px", fontFamily: "var(--font-heading)", color: "var(--ink)", lineHeight: 1.4 }}
            >
              浪跡觀察手冊
            </p>
            <p
              style={{ fontSize: "20px", fontFamily: "var(--font-heading)", color: "var(--ink)", lineHeight: 1.4 }}
            >
              目擊紀錄 · 第 42 號個體
            </p>
          </div>

          {/* 內文字體 */}
          <div
            className="p-5 rounded-[14px] border"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
          >
            <p className="text-xs mb-4" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
              Noto Sans TC — 說明文字、表單、按鈕
            </p>
            <p style={{ fontSize: "16px", fontFamily: "var(--font-body)", color: "var(--ink)", lineHeight: 1.6 }}>
              這隻橘貓上週在東興路附近出沒，剪右耳，可能已絕育。個性溫馴，不追人。若再次目擊請拍照記錄。
            </p>
            <p className="mt-3" style={{ fontSize: "14px", fontFamily: "var(--font-body)", color: "var(--ink-soft)", lineHeight: 1.6 }}>
              拍照時請保持距離，不要追逐或觸摸。受傷或有攻擊性的動物請聯絡當地動保單位。
            </p>
          </div>

          {/* 等寬字體 */}
          <div
            className="p-5 rounded-[14px] border"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
          >
            <p className="text-xs mb-4" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
              IBM Plex Mono — 編號、座標、日期、分數
            </p>
            <div className="space-y-2">
              <p style={{ fontSize: "20px", fontFamily: "var(--font-mono)", color: "var(--ink)", letterSpacing: "0.02em" }}>
                No.0042
              </p>
              <p style={{ fontSize: "14px", fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                2026.12.22 · 25.0329°N, 121.5654°E
              </p>
              <p style={{ fontSize: "12px", fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                已觀察 12 / 38 &nbsp;·&nbsp; +10 pts
              </p>
            </div>
          </div>
        </div>
      </Section>

      {/* 圖示 */}
      <Section title="03 · 圖示（Phosphor Icons）">
        <div className="grid grid-cols-4 gap-3">
          {ICONS.map(({ label, Icon }) => (
            <div
              key={label}
              className="flex flex-col items-center gap-1 p-3 rounded-[14px] border"
              style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
            >
              <Icon size={24} color="var(--ink)" weight="regular" />
              <span className="text-xs text-center" style={{ color: "var(--ink-soft)", fontSize: "11px", fontFamily: "var(--font-mono)" }}>
                {label}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs mt-3" style={{ color: "var(--ink-soft)" }}>
          fill 狀態範例（選中/已收藏時）：
        </p>
        <div className="flex gap-3 mt-2">
          <BookOpenText size={24} color="var(--moss)" weight="fill" />
          <LockSimpleOpen size={24} color="var(--moss)" weight="fill" />
          <SealCheck size={24} color="var(--moss)" weight="fill" />
          <ShieldCheck size={24} color="var(--ochre)" weight="fill" />
        </div>
      </Section>

      {/* 剪影 */}
      <Section title="04 · 剪影 SVG（Openclipart CC0）">
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "貓·坐姿", src: "/silhouettes/cat-sitting-opt.svg" },
            { label: "貓·站姿", src: "/silhouettes/cat-standing-opt.svg" },
            { label: "貓·趴臥", src: "/silhouettes/cat-lying-opt.svg" },
            { label: "狗·坐姿", src: "/silhouettes/dog-sitting-opt.svg" },
            { label: "狗·站姿", src: "/silhouettes/dog-standing-opt.svg" },
          ].map(({ label, src }) => (
            <div
              key={label}
              className="flex flex-col items-center gap-2 p-3 rounded-[14px] border"
              style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={label}
                className="w-14 h-14 object-contain"
                style={{ opacity: 0.85 }}
              />
              <span className="text-xs text-center" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
                {label}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs mt-3" style={{ color: "var(--ink-soft)" }}>
          來源：Openclipart（CC0 公有領域）· 以 CSS filter 套用 --silhouette 色
        </p>
      </Section>

      {/* 按鈕 */}
      <Section title="05 · 按鈕">
        <div className="space-y-3">
          <button
            className="w-full py-3 px-4 rounded-[10px] text-base font-medium flex items-center justify-center gap-2"
            style={{ backgroundColor: "var(--moss)", color: "var(--paper)" }}
          >
            <Camera size={20} />
            拍下來
          </button>
          <button
            className="w-full py-3 px-4 rounded-[10px] text-base font-medium flex items-center justify-center gap-2"
            style={{
              backgroundColor: "var(--persimmon)",
              color: "var(--paper)",
            }}
          >
            <PawPrint size={20} />
            這是新的
          </button>
          <button
            className="w-full py-3 px-4 rounded-[10px] text-base font-medium border"
            style={{
              backgroundColor: "transparent",
              color: "var(--moss)",
              borderColor: "var(--moss)",
            }}
          >
            都不是，這是新的
          </button>
          <button
            className="w-full py-3 px-4 rounded-[10px] text-base font-medium border"
            style={{
              backgroundColor: "var(--paper-raised)",
              color: "var(--stamp)",
              borderColor: "var(--stamp)",
            }}
          >
            <span className="flex items-center justify-center gap-2">
              <Flag size={20} />
              移出這張照片
            </span>
          </button>
          <div className="flex gap-3">
            <button
              className="flex-1 min-h-[44px] py-2 rounded-[10px] flex items-center justify-center gap-1"
              style={{ backgroundColor: "var(--moss)", color: "var(--paper)" }}
              aria-label="同意"
            >
              <ThumbsUp size={20} />
              <span className="text-sm">同意</span>
            </button>
            <button
              className="flex-1 min-h-[44px] py-2 rounded-[10px] flex items-center justify-center gap-1"
              style={{ backgroundColor: "var(--paper-raised)", color: "var(--stamp)", border: "1px solid var(--stamp)" }}
              aria-label="不同意"
            >
              <ThumbsDown size={20} />
              <span className="text-sm">不同意</span>
            </button>
          </div>
        </div>
      </Section>

      {/* 標籤 */}
      <Section title="06 · 標籤">
        <div className="flex flex-wrap gap-2">
          <span
            className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
            style={{ backgroundColor: "var(--moss)", color: "var(--paper)" }}
          >
            <SealCheck size={14} weight="fill" /> 已確認絕育
          </span>
          <span
            className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
            style={{ backgroundColor: "var(--ochre)", color: "var(--paper)" }}
          >
            <HourglassMedium size={14} /> 待確認
          </span>
          <span
            className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
            style={{ backgroundColor: "var(--stamp)", color: "var(--paper)" }}
          >
            <WarningCircle size={14} /> 受傷
          </span>
          <span
            className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
            style={{ backgroundColor: "var(--paper-raised)", color: "var(--ink)", border: "1px solid var(--line)" }}
          >
            <Scissors size={14} /> 剪左耳
          </span>
          <span
            className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
            style={{ backgroundColor: "var(--paper-raised)", color: "var(--moss)", border: "1px solid var(--moss)" }}
          >
            <ShieldCheck size={14} /> 受保護
          </span>
          <span
            className="px-3 py-1 rounded-full text-sm flex items-center gap-1"
            style={{ backgroundColor: "var(--paper-raised)", color: "var(--ink-soft)", border: "1px solid var(--line)" }}
          >
            <Dog size={14} /> 狗
          </span>
        </div>
      </Section>

      {/* 卡片 */}
      <Section title="07 · 觀察卡（圖鑑格）">
        <div className="grid grid-cols-3 gap-3">
          {/* 未收藏 */}
          <div
            className="rounded-[14px] border overflow-hidden"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
          >
            <div
              className="aspect-square flex items-center justify-center relative"
              style={{ backgroundColor: "var(--paper)" }}
            >
              <DogSitting className="w-12 h-14" style={{ color: "var(--silhouette)" }} />
              <div className="absolute bottom-1 right-1">
                <LockSimple size={14} color="var(--ink-soft)" />
              </div>
            </div>
            <div className="p-2">
              <p className="text-xs" style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                No.0038
              </p>
              <p className="text-sm font-medium" style={{ color: "var(--ink-soft)" }}>
                ？？？
              </p>
            </div>
          </div>
          {/* 已收藏 */}
          <div
            className="rounded-[14px] border overflow-hidden relative"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
          >
            <div
              className="aspect-square flex items-center justify-center relative"
              style={{ backgroundColor: "var(--paper)" }}
            >
              <CatSitting className="w-10 h-14" style={{ color: "var(--moss)" }} />
              <div
                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "var(--moss)" }}
              >
                <Cat size={12} color="var(--paper)" weight="fill" />
              </div>
            </div>
            <div className="p-2">
              <p className="text-xs" style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                No.0042
              </p>
              <p
                className="text-sm font-medium"
                style={{ fontFamily: "var(--font-heading)", color: "var(--ink)" }}
              >
                橘柚
              </p>
            </div>
          </div>
          {/* 示意 */}
          <div
            className="rounded-[14px] border overflow-hidden"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--ochre)" }}
          >
            <div
              className="aspect-square flex items-center justify-center relative"
              style={{ backgroundColor: "var(--paper)" }}
            >
              <DogStanding className="w-14 h-10" style={{ color: "var(--silhouette)" }} />
            </div>
            <div className="p-2">
              <p className="text-xs" style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}>
                No.0051
              </p>
              <p className="text-xs" style={{ color: "var(--ochre)" }}>
                待確認
              </p>
            </div>
          </div>
        </div>
        <p className="text-xs mt-3" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
          收藏進度：已觀察 12 / 38
        </p>
      </Section>

      {/* 相似度顯示 */}
      <Section title="08 · 相似度（比對頁）">
        <div className="space-y-2">
          {[
            { label: "很像", bars: 3, color: "var(--moss)" },
            { label: "有點像", bars: 2, color: "var(--ochre)" },
            { label: "不太像", bars: 1, color: "var(--ink-soft)" },
          ].map(({ label, bars, color }) => (
            <div
              key={label}
              className="flex items-center gap-3 p-3 rounded-[10px]"
              style={{ backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)" }}
            >
              <div className="flex gap-1">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="w-2 h-4 rounded-sm"
                    style={{
                      backgroundColor: i <= bars ? color : "var(--line)",
                    }}
                  />
                ))}
              </div>
              <span className="text-sm" style={{ color: "var(--ink)" }}>
                {label}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs mt-2" style={{ color: "var(--ink-soft)" }}>
          不顯示百分比，只顯示文字與刻度
        </p>
      </Section>

      {/* 四種狀態 */}
      <Section title="09 · 四種狀態畫面">
        {/* 載入中 */}
        <div className="mb-6">
          <p className="text-xs mb-3" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
            載入中 — 骨架畫面
          </p>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-[14px] border overflow-hidden"
                  style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
                >
                  <SkeletonBlock className="aspect-square w-full" />
                  <div className="p-2 space-y-1">
                    <SkeletonBlock className="h-3 w-10" />
                    <SkeletonBlock className="h-4 w-16" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 沒有資料 */}
        <div className="mb-6">
          <p className="text-xs mb-3" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
            沒有資料
          </p>
          <div
            className="flex flex-col items-center gap-4 py-10 rounded-[14px] border"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
          >
            <BookOpenText size={48} color="var(--line)" weight="regular" />
            <p className="text-sm text-center px-4" style={{ color: "var(--ink-soft)" }}>
              還沒有觀察紀錄，出門拍第一隻吧
            </p>
            <button
              className="px-4 py-2 rounded-[10px] text-sm font-medium"
              style={{ backgroundColor: "var(--moss)", color: "var(--paper)" }}
            >
              拍下來
            </button>
          </div>
        </div>

        {/* 錯誤 */}
        <div className="mb-6">
          <p className="text-xs mb-3" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
            發生錯誤
          </p>
          <div
            className="flex flex-col items-center gap-4 py-8 rounded-[14px] border"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--stamp)", borderWidth: 1 }}
          >
            <WarningCircle size={40} color="var(--stamp)" weight="regular" />
            <div className="text-center px-4">
              <p className="text-sm font-medium" style={{ color: "var(--stamp)" }}>
                連線失敗
              </p>
              <p className="text-sm mt-1" style={{ color: "var(--ink-soft)" }}>
                請確認網路後再試一次
              </p>
            </div>
            <button
              className="px-4 py-2 rounded-[10px] text-sm border"
              style={{ borderColor: "var(--stamp)", color: "var(--stamp)", backgroundColor: "transparent" }}
            >
              再試一次
            </button>
          </div>
        </div>

        {/* AI 暫停 */}
        <div>
          <p className="text-xs mb-3" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
            AI 服務暫停中
          </p>
          <div
            className="flex flex-col items-center gap-3 py-8 rounded-[14px] border"
            style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--ochre)" }}
          >
            <HourglassMedium size={40} color="var(--ochre)" weight="regular" />
            <div className="text-center px-4">
              <p className="text-sm font-medium" style={{ color: "var(--ochre)" }}>
                辨識服務暫停中
              </p>
              <p className="text-sm mt-1" style={{ color: "var(--ink-soft)" }}>
                照片已保存，恢復後會自動比對
              </p>
            </div>
          </div>
        </div>
      </Section>

      {/* 底部導覽列範例 */}
      <Section title="10 · 底部導覽列">
        <div
          className="rounded-[14px] border overflow-hidden"
          style={{ backgroundColor: "var(--paper-raised)", borderColor: "var(--line)" }}
        >
          <div className="flex items-end justify-around px-2 pt-2 pb-3">
            {[
              { label: "地圖", Icon: MapTrifold, active: false },
              { label: "圖鑑", Icon: BookOpenText, active: true },
            ].map(({ label, Icon, active }) => (
              <button
                key={label}
                className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center"
                aria-label={label}
              >
                <Icon
                  size={24}
                  weight={active ? "fill" : "regular"}
                  color={active ? "var(--moss)" : "var(--ink-soft)"}
                />
                <span
                  className="text-xs"
                  style={{ color: active ? "var(--moss)" : "var(--ink-soft)", fontFamily: "var(--font-body)" }}
                >
                  {label}
                </span>
              </button>
            ))}

            {/* 拍照中間大按鈕 */}
            <div className="flex flex-col items-center -mt-4">
              <button
                className="w-14 h-14 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "var(--persimmon)" }}
                aria-label="拍下來"
              >
                <Camera size={28} color="var(--paper)" weight="bold" />
              </button>
              <span className="text-xs mt-1" style={{ color: "var(--persimmon)", fontFamily: "var(--font-body)" }}>
                拍照
              </span>
            </div>

            {[
              { label: "行動", Icon: HandHeart, active: false },
              { label: "我的", Icon: UserCircle, active: false },
            ].map(({ label, Icon, active }) => (
              <button
                key={label}
                className="flex flex-col items-center gap-1 min-w-[44px] min-h-[44px] justify-center"
                aria-label={label}
              >
                <Icon
                  size={24}
                  weight={active ? "fill" : "regular"}
                  color={active ? "var(--moss)" : "var(--ink-soft)"}
                />
                <span
                  className="text-xs"
                  style={{ color: active ? "var(--moss)" : "var(--ink-soft)", fontFamily: "var(--font-body)" }}
                >
                  {label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </Section>

      {/* 地圖 */}
      <Section title="11 · 地圖（MapLibre GL）">
        <div
          className="rounded-[14px] border overflow-hidden"
          style={{ borderColor: "var(--line)" }}
        >
          <DesignMap />
        </div>
        <div className="mt-3 space-y-2">
          <div className="flex flex-wrap gap-3">
            <div className="flex items-center gap-1.5">
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "var(--persimmon)" }}
              >
                <Cat size={11} color="var(--paper)" weight="fill" />
              </div>
              <span className="text-xs" style={{ color: "var(--ink-soft)" }}>已收藏動物（模糊至 500m 網格）</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "var(--silhouette)" }}
              >
                <Dog size={11} color="var(--paper)" weight="fill" />
              </div>
              <span className="text-xs" style={{ color: "var(--ink-soft)" }}>未收藏（剪影，無精確位置）</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center"
                style={{ backgroundColor: "var(--moss)" }}
              >
                <Stethoscope size={11} color="var(--paper)" weight="fill" />
              </div>
              <span className="text-xs" style={{ color: "var(--ink-soft)" }}>寵物醫院（政府公開資料）</span>
            </div>
          </div>
          <p className="text-xs" style={{ color: "var(--ink-soft)", fontFamily: "var(--font-mono)" }}>
            底圖：OpenStreetMap · 動物精確座標只在後端運算，不傳前端
          </p>
        </div>
      </Section>

      <footer className="mt-8 pt-6 border-t" style={{ borderColor: "var(--line)" }}>
        <p
          className="text-xs text-center"
          style={{ fontFamily: "var(--font-mono)", color: "var(--ink-soft)" }}
        >
          浪跡 · 設計系統 M0 · 2026.12.22
        </p>
      </footer>
    </div>
  );
}
