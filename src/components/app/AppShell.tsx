"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Toaster } from "sonner";
import { api, type Integrations, type Profile } from "@/lib/client";
import Onboarding from "./Onboarding";

type Ctx = {
  profile: Profile | null;
  integrations: Integrations | null;
  webhookUrl: string;
  live: { budgetMin: number; usedMin: number } | null;
  refresh: () => Promise<void>;
  save: (p: Partial<Profile>) => Promise<void>;
};
const ProfileCtx = createContext<Ctx>({ profile: null, integrations: null, webhookUrl: "", live: null, refresh: async () => {}, save: async () => {} });
export const useProfile = () => useContext(ProfileCtx);

const NAV = [
  { href: "/command", label: "Command" },
  { href: "/briefings", label: "Briefings" },
  { href: "/insights", label: "Time saved" },
  { href: "/contacts", label: "Inner Circle" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [integrations, setIntegrations] = useState<Integrations | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [live, setLive] = useState<{ budgetMin: number; usedMin: number } | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const d = await api<{ profile: Profile; integrations: Integrations; webhookUrl: string; live: { budgetMin: number; usedMin: number } | null }>("/api/profile");
      setProfile(d.profile);
      setIntegrations(d.integrations);
      setWebhookUrl(d.webhookUrl);
      setLive(d.live);
      setDbError(null);
    } catch (e) {
      setDbError((e as Error).message);
    }
  }, []);

  const save = useCallback(async (p: Partial<Profile>) => {
    const d = await api<{ profile: Profile; integrations: Integrations; webhookUrl: string }>("/api/profile", { method: "PUT", body: JSON.stringify(p) });
    setProfile(d.profile);
    setIntegrations(d.integrations);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const sim = profile ? profile.simulationMode || integrations?.simulationForcedByEnv : true;
  const liveMissing =
    profile &&
    !sim &&
    integrations &&
    (profile.voiceProvider === "BOLNA" ? !integrations.bolnaKey || !integrations.bolnaAgent : !integrations.elevenlabs || !integrations.agent || !integrations.phone);

  return (
    <ProfileCtx.Provider value={{ profile, integrations, webhookUrl, live, refresh, save }}>
      <div className="shell">
        <header className="top">
          <div className="top-in">
            <Link href="/" className="wordmark" aria-label="Agent11 home">
              Agent<span>11</span>
            </Link>
            <nav className="tabs-nav" aria-label="Main">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className={path?.startsWith(n.href) ? "on" : ""} aria-current={path?.startsWith(n.href) ? "page" : undefined}>
                  {n.label}
                </Link>
              ))}
            </nav>
            <Link href="/setup" className={`setup-link ${path?.startsWith("/setup") ? "on" : ""}`}>
              <span className={`dot ${sim ? "sim" : "live"}`} />
              {sim ? "Simulation" : "Live"} · Setup
            </Link>
          </div>
        </header>

        {dbError && (
          <div className="notice bad">
            Can&apos;t reach the database. Check <code>DATABASE_URL</code>.
          </div>
        )}
        {liveMissing && (
          <div className="notice bad">
            Live calls are on, but {profile?.voiceProvider === "BOLNA" ? "Bolna" : "ElevenLabs"} isn&apos;t fully connected yet. <Link href="/setup">Finish setup</Link>
          </div>
        )}

        <main className="main">{children}</main>
        {profile && !profile.onboardingCompleted && <Onboarding />}
        <Toaster position="bottom-center" toastOptions={{ className: "toast" }} />
      </div>
    </ProfileCtx.Provider>
  );
}
