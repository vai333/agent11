"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

export const dynamic = "force-dynamic";

function Form() {
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/unlock", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    if (r.ok) {
      const next = params.get("next") ?? "/command";
      window.location.href = next.startsWith("/") && !next.startsWith("//") ? next : "/command";
    } else {
      setErr((await r.json().catch(() => ({}))).error ?? "Something went wrong.");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={go} style={{ width: "min(420px, 92vw)", display: "grid", gap: 16 }}>
      <p style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.03em" }}>
        Agent<span style={{ color: "#8a5f12" }}>11</span>
      </p>
      <h1 style={{ fontSize: 34, fontWeight: 650, letterSpacing: "-0.03em", lineHeight: 1.1 }}>Enter your access code</h1>
      <p style={{ color: "#5f5c54" }}>This workspace can place real phone calls, so it&apos;s private.</p>
      <input
        autoFocus
        type="password"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Access code"
        aria-label="Access code"
        style={{ font: "inherit", fontSize: 18, padding: "14px 16px", borderRadius: 14, border: "1.5px solid #cfcbc1", background: "#fff" }}
      />
      {err && (
        <p role="alert" style={{ color: "#b3382f" }}>
          {err}
        </p>
      )}
      <button
        disabled={busy || !code}
        style={{ height: 52, borderRadius: 999, border: 0, background: "#14130f", color: "#fff", fontSize: 16, fontWeight: 600, cursor: "pointer", opacity: busy || !code ? 0.5 : 1 }}
      >
        {busy ? "Checking…" : "Continue"}
      </button>
    </form>
  );
}

export default function Unlock() {
  return (
    <main style={{ position: "fixed", inset: 0, display: "grid", placeItems: "center", background: "#faf9f6", color: "#14130f", fontFamily: "var(--font-ui), system-ui, sans-serif", overflow: "auto" }}>
      <Suspense>
        <Form />
      </Suspense>
    </main>
  );
}
