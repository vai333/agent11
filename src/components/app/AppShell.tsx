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
  refresh: () => Promise<void>;
  save: (p: Partial<Profile>) => Promise<void>;
};
const ProfileCtx = createContext<Ctx>({ profile: null, integrations: null, webhookUrl: "", refresh: async () => {}, save: async () => {} });
export const useProfile = () => useContext(ProfileCtx);

const NAV = [
  { href: "/command", label: "Command" },
  { href: "/briefings", label: "Briefings" },
  { href: "/contacts", label: "Inner Circle" },
  { href: "/setup", label: "Setup" },
];

export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [integrations, setIntegrations] = useState<Integrations | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [dbError, setDbError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const d = await api<{ profile: Profile; integrations: Integrations; webhookUrl: string }>("/api/profile");
      setProfile(d.profile);
      setIntegrations(d.integrations);
      setWebhookUrl(d.webhookUrl);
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
  const liveMissing = profile && !sim && integrations && (!integrations.elevenlabs || !integrations.agent || !integrations.phone);

  return (
    <ProfileCtx.Provider value={{ profile, integrations, webhookUrl, refresh, save }}>
      <div className="shell">
        <header className="shell-top">
          <Link href="/" className="shell-logo">
            <span className="logo-small">Executive voice proxy</span>
            <span className="display logo-big">Agent11</span>
          </Link>
          <nav className="shell-nav">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={path?.startsWith(n.href) ? "on" : ""}>
                {n.label}
              </Link>
            ))}
          </nav>
          <Link href="/setup" className={`mode-badge ${sim ? "sim" : "live"}`}>
            <i />
            {sim ? "Simulation" : "Live calls"}
          </Link>
        </header>

        {dbError && (
          <div className="banner bad">
            Can&apos;t reach the database: {dbError}. Check <code>DATABASE_URL</code>.
          </div>
        )}
        {integrations && !integrations.gemini && (
          <div className="banner">
            Running on the built-in rule planner. Add <code>GEMINI_API_KEY</code> for voice commands, PDF briefs and realistic simulated calls.{" "}
            <Link href="/setup">Setup →</Link>
          </div>
        )}
        {liveMissing && (
          <div className="banner bad">
            Live mode is on but ElevenLabs isn&apos;t fully configured, so calls will fail. <Link href="/setup">Finish setup →</Link>
          </div>
        )}

        <main className="shell-main">{children}</main>
        {profile && !profile.onboardingCompleted && <Onboarding />}
        <Toaster position="bottom-right" toastOptions={{ className: "toast" }} />
      </div>
    </ProfileCtx.Provider>
  );
}
