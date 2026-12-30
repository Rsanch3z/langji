"use client";

import { copy } from "@/lib/copy";
import { WarningCircle } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

function AcceptContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next") || "/map";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\") ? rawNext : "/map";

  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedLocation, setAgreedLocation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canSubmit = agreedTerms && agreedLocation && !loading;

  async function handleAccept() {
    if (!canSubmit) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/me/accept-terms", { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || copy.terms.errorDefault);
        return;
      }
      router.replace(next);
    } catch {
      setError(copy.terms.errorNetwork);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      minHeight: "100dvh",
      backgroundColor: "var(--paper)",
      padding: "var(--space-6) var(--space-4) var(--space-12)",
      maxWidth: 480,
      margin: "0 auto",
      display: "flex",
      flexDirection: "column",
    }}>
      <h1 style={{ fontFamily: "var(--font-heading)", fontSize: 20, color: "var(--ink)", marginBottom: "var(--space-2)" }}>
        {copy.terms.pageTitle}
      </h1>
      <p style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink-soft)", lineHeight: 1.7, marginBottom: "var(--space-6)" }}>
        {copy.terms.pageSubtitle}
      </p>

      <div style={{
        backgroundColor: "var(--paper-raised)",
        borderRadius: "var(--radius-card)",
        padding: "var(--space-4)",
        border: "1px solid var(--line)",
        marginBottom: "var(--space-4)",
        maxHeight: 240,
        overflowY: "auto",
      }}>
        <h2 style={{ fontFamily: "var(--font-heading)", fontSize: 14, color: "var(--ink)", marginBottom: "var(--space-2)" }}>
          {copy.terms.summaryTitle}
        </h2>
        <ul style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", lineHeight: 1.8, paddingLeft: "var(--space-4)", margin: 0 }}>
          {copy.terms.rules.map((rule, i) => (
            <li key={i} style={{ marginBottom: i < copy.terms.rules.length - 1 ? "var(--space-2)" : 0 }}>{rule}</li>
          ))}
        </ul>
        <p style={{ fontFamily: "var(--font-body)", fontSize: 12, color: "var(--ink-soft)", marginTop: "var(--space-2)", lineHeight: 1.6 }}>
          {copy.terms.summaryFooterSee}{" "}
          <Link href="/terms" target="_blank" style={{ color: "var(--moss)", textDecoration: "underline" }}>{copy.terms.agreeTermsBold1}</Link>
          {copy.terms.agreeTermsAnd}
          <Link href="/privacy" target="_blank" style={{ color: "var(--moss)", textDecoration: "underline" }}>{copy.terms.agreeTermsBold2}</Link>
        </p>
      </div>

      <label style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "var(--space-3)",
        padding: "var(--space-3) var(--space-4)",
        borderRadius: "var(--radius-card)",
        border: `1.5px solid ${agreedTerms ? "var(--moss)" : "var(--line)"}`,
        backgroundColor: agreedTerms ? "var(--moss-tint)" : "var(--paper-raised)",
        marginBottom: "var(--space-3)",
        cursor: "pointer",
      }}>
        <input
          type="checkbox"
          checked={agreedTerms}
          onChange={e => setAgreedTerms(e.target.checked)}
          style={{ width: 20, height: 20, marginTop: 0, accentColor: "var(--moss)", flexShrink: 0, cursor: "pointer" }}
        />
        <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)", lineHeight: 1.6 }}>
          {copy.terms.agreeTermsPrefix}<strong>{copy.terms.agreeTermsBold1}</strong>{copy.terms.agreeTermsAnd}<strong>{copy.terms.agreeTermsBold2}</strong>
        </span>
      </label>

      <label style={{
        display: "flex",
        alignItems: "flex-start",
        gap: "var(--space-3)",
        padding: "var(--space-3) var(--space-4)",
        borderRadius: "var(--radius-card)",
        border: `1.5px solid ${agreedLocation ? "var(--moss)" : "var(--line)"}`,
        backgroundColor: agreedLocation ? "var(--moss-tint)" : "var(--paper-raised)",
        marginBottom: "var(--space-6)",
        cursor: "pointer",
      }}>
        <input
          type="checkbox"
          checked={agreedLocation}
          onChange={e => setAgreedLocation(e.target.checked)}
          style={{ width: 20, height: 20, marginTop: 0, accentColor: "var(--moss)", flexShrink: 0, cursor: "pointer" }}
        />
        <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--ink)", lineHeight: 1.6 }}>
          {copy.terms.agreeLocationPrefix}<strong>{copy.terms.agreeLocationBold}</strong>{copy.terms.agreeLocationSuffix}
        </span>
      </label>

      {error && (
        <div style={{
          padding: "var(--space-3) var(--space-4)",
          borderRadius: "var(--radius-btn)",
          marginBottom: "var(--space-4)",
          backgroundColor: "var(--paper-raised)",
          border: "1px solid var(--persimmon)",
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", marginBottom: "var(--space-2)" }}>
            <WarningCircle size={20} color="var(--persimmon)" />
            <span style={{ fontFamily: "var(--font-body)", fontSize: 14, color: "var(--persimmon)" }}>{error}</span>
          </div>
          <button
            onClick={handleAccept}
            style={{
              background: "none", border: "none", padding: 0,
              fontFamily: "var(--font-body)", fontSize: 14,
              color: "var(--persimmon)", cursor: "pointer", textDecoration: "underline",
            }}
          >
            {copy.errors.tryAgain}
          </button>
        </div>
      )}

      <button
        onClick={handleAccept}
        disabled={!canSubmit}
        style={{
          padding: "var(--space-4) 0",
          borderRadius: "var(--radius-btn)",
          border: "none",
          backgroundColor: canSubmit ? "var(--persimmon)" : "var(--line)",
          color: "var(--paper)",
          fontSize: 16,
          fontFamily: "var(--font-heading)",
          cursor: canSubmit ? "pointer" : "not-allowed",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "var(--space-2)",
          minHeight: "var(--space-12)",
          width: "100%",
        }}
      >
        {loading ? copy.terms.submitting : copy.terms.submit}
      </button>
    </div>
  );
}

function AcceptTermsSkeleton() {
  return (
    <div style={{
      minHeight: "100dvh", backgroundColor: "var(--paper)",
      padding: "var(--space-6) var(--space-4) var(--space-12)", maxWidth: 480, margin: "0 auto",
    }}>
      {[{ w: "60%", h: 24 }, { w: "80%", h: 16 }, { w: "100%", h: 180 },
        { w: "100%", h: 56 }, { w: "100%", h: 56 }, { w: "100%", h: 48 }]
        .map((s, i) => (
          <div key={i} style={{
            width: s.w, height: s.h, borderRadius: "var(--radius-btn)",
            backgroundColor: "var(--line)", marginBottom: "var(--space-4)", opacity: 0.5,
          }} />
        ))}
    </div>
  );
}

export default function AcceptTermsPage() {
  return (
    <Suspense fallback={<AcceptTermsSkeleton />}>
      <AcceptContent />
    </Suspense>
  );
}
