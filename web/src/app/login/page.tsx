"use client";

export const dynamic = "force-dynamic";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase";
import { SealCheck, PawPrint, MapPin } from "@phosphor-icons/react";
import { warmCache, warmOrgCache } from "@/lib/page-cache";

type Mode = "login" | "register";

async function requestLocationPermission() {
  if (!navigator.geolocation) return;
  // 請求一次位置讓瀏覽器記住授權，後續開地圖不再詢問
  await new Promise<void>(resolve => {
    navigator.geolocation.getCurrentPosition(
      pos => {
        try {
          localStorage.setItem("langji_last_lnglat", JSON.stringify([pos.coords.longitude, pos.coords.latitude]));
        } catch {}
        resolve();
      },
      () => resolve(), // 拒絕也繼續登入
      { timeout: 5000 }
    );
  });
}

export default function LoginPage() {
  const [nextPath] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const p = new URLSearchParams(window.location.search).get("next");
    return (p?.startsWith("/") && !p?.startsWith("//") && !p?.startsWith("/\\")) ? p : null;
  });
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [nickname, setNickname] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    const supabase = createClient();
    e.preventDefault();
    setLoading(true);
    setError("");
    setMessage("");

    if (mode === "register") {
      const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${location.origin}/api/auth/callback` },
      });
      if (signUpError) { setError(signUpError.message); setLoading(false); return; }
      if (signUpData.session) {
        await requestLocationPermission();
        warmCache();
        if (nextPath?.startsWith("/")) { window.location.href = nextPath; return; }
        const { data: { user: newUser } } = await supabase.auth.getUser();
        if (newUser) {
          const { data: p } = await supabase.from("profiles").select("role").eq("id", newUser.id).single();
          const isOrg = p?.role === "org" || p?.role === "admin";
          if (isOrg) warmOrgCache();
          window.location.href = isOrg ? "/org" : "/dex";
        } else {
          window.location.href = "/dex";
        }
        return;
      }
      setMessage("請到信箱點擊確認連結後即可登入");
    } else {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      if (signInError) { setError("帳號或密碼不正確"); setLoading(false); return; }
      await requestLocationPermission();
      warmCache();
      if (nextPath?.startsWith("/")) { window.location.href = nextPath; return; }
      const { data: { user: signedInUser } } = await supabase.auth.getUser();
      if (signedInUser) {
        const { data: p } = await supabase.from("profiles").select("role").eq("id", signedInUser.id).single();
        const isOrg = p?.role === "org" || p?.role === "admin";
        if (isOrg) warmOrgCache();
        window.location.href = isOrg ? "/org" : "/dex";
      } else {
        window.location.href = "/dex";
      }
    }
    setLoading(false);
  }

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "var(--paper)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "0 24px" }}>
      <div style={{ width: "100%", maxWidth: 360 }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: "var(--moss)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
            <PawPrint size={32} color="var(--paper)" weight="fill" />
          </div>
          <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 28, color: "var(--ink)" }}>浪跡</h1>
          <p style={{ fontSize: 13, color: "var(--ink-soft)", marginTop: 4 }}>每一隻浪浪的長期紀錄</p>
        </div>

        {/* Tab */}
        <div style={{ display: "flex", borderRadius: 10, border: "1px solid var(--line)", overflow: "hidden", marginBottom: 24 }}>
          {(["login", "register"] as Mode[]).map(m => (
            <button key={m} onClick={() => { setMode(m); setError(""); setMessage(""); }}
              style={{ flex: 1, padding: "11px 0", fontSize: 14, fontFamily: "var(--font-heading)", border: "none", cursor: "pointer", backgroundColor: mode === m ? "var(--moss)" : "var(--paper-raised)", color: mode === m ? "var(--paper)" : "var(--ink-soft)" }}>
              {m === "login" ? "登入" : "註冊"}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {mode === "register" && (
            <div>
              <label style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", display: "block", marginBottom: 6 }}>暱稱</label>
              <input value={nickname} onChange={e => setNickname(e.target.value)}
                placeholder="你的暱稱"
                style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
            </div>
          )}
          <div>
            <label style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", display: "block", marginBottom: 6 }}>Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              placeholder="your@email.com"
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
          </div>
          <div>
            <label style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-mono)", display: "block", marginBottom: 6 }}>密碼</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
              placeholder="至少 6 個字元"
              style={{ width: "100%", padding: "12px 14px", borderRadius: 10, border: "1px solid var(--line)", backgroundColor: "var(--paper-raised)", fontSize: 15, color: "var(--ink)", outline: "none", boxSizing: "border-box" }} />
          </div>

          {error && (
            <p style={{ fontSize: 13, color: "var(--persimmon)", padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--persimmon)" }}>{error}</p>
          )}
          {message && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--moss)" }}>
              <SealCheck size={16} color="var(--moss)" weight="fill" />
              <p style={{ fontSize: 13, color: "var(--moss)" }}>{message}</p>
            </div>
          )}

          <button type="submit" disabled={loading}
            style={{ marginTop: 4, padding: "14px 0", borderRadius: 10, border: "none", backgroundColor: loading ? "var(--line)" : "var(--persimmon)", color: "var(--paper)", fontSize: 16, fontFamily: "var(--font-heading)", cursor: loading ? "not-allowed" : "pointer", minHeight: 44 }}>
            {loading ? "處理中…" : mode === "login" ? "登入" : "建立帳號"}
          </button>

          {/* 位置說明：登入後會請求位置讓地圖直接定位到附近 */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8, padding: "10px 14px", borderRadius: 10, backgroundColor: "var(--paper-raised)", border: "1px solid var(--line)" }}>
            <MapPin size={15} color="var(--ink-soft)" style={{ marginTop: 1, flexShrink: 0 }} />
            <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)", lineHeight: 1.6 }}>
              {mode === "login" ? "登入" : "註冊"}後會請求位置授權，讓地圖直接顯示附近的浪浪
            </p>
          </div>
        </form>

        {/* 機構申請入口 */}
        <div style={{ marginTop: 24, textAlign: "center" }}>
          <p style={{ fontSize: 12, color: "var(--ink-soft)", fontFamily: "var(--font-body)" }}>
            政府機構或動保團體？
          </p>
          <a href="/org/apply" style={{ fontSize: 13, color: "var(--moss)", fontFamily: "var(--font-heading)", textDecoration: "none" }}>
            申請機構帳號 →
          </a>
        </div>
      </div>
    </div>
  );
}
