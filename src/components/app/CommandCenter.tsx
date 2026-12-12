"use client";

import { useCallback, useEffect, useState } from "react";
import { useCached } from "@/lib/cache";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { api, type Contact } from "@/lib/client";
import { byDay, fmtDur, totals, type SavingTask } from "@/lib/savings";
import CommandBar, { type PlanResult } from "./CommandBar";
import PlanReview from "./PlanReview";
import Feed from "./Feed";
import { useProfile } from "./AppShell";

export default function CommandCenter() {
  const params = useSearchParams();
  const { profile } = useProfile();
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const { data: cdata } = useCached("contacts", () => api<{ contacts: Contact[] }>("/api/contacts"), 60_000);
  const contacts = cdata?.contacts ?? [];
  const { data: sdata, reload: reloadStats } = useCached("stats", () => api<{ tasks: SavingTask[] }>("/api/stats"), 30_000);
  const saved = sdata ? totals(byDay(sdata.tasks, 7)).saved : 0;

  useEffect(() => {
    if (refreshKey) void reloadStats();
  }, [refreshKey, reloadStats]);

  const onPlanned = useCallback(async (r: PlanResult) => {
    if (r.requireConfirm) {
      setPlan(r);
      return;
    }
    try {
      await api("/api/dispatch", { method: "POST", body: JSON.stringify({ batchId: r.batch.id }) });
      toast.success(`Calling ${r.batch.tasks.length} ${r.batch.tasks.length === 1 ? "person" : "people"} now`);
      setRefreshKey((k) => k + 1);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);

  const replan = async (text: string, ids: string[]) => {
    const fd = new FormData();
    fd.append("textCommand", text);
    fd.append("selectedContactIds", JSON.stringify(ids));
    try {
      setPlan(await api<PlanResult>("/api/plan", { method: "POST", body: fd }));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const first = profile?.fullName && profile.fullName !== "Executive User" ? profile.fullName.split(" ")[0] : "";

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="h1">{first ? `${first}, what do you need today?` : "What do you need today?"}</h1>
        <p className="lead">Say who to call and what to ask. Agent11 calls everyone at once, in your voice, and brings back the answers.</p>
      </header>

      <CommandBar contacts={contacts} preselect={params.get("to")} onPlanned={onPlanned} />

      {plan && (
        <PlanReview
          key={plan.batch.id}
          batch={plan.batch}
          unmatched={plan.unmatchedPeople}
          planner={plan.planner}
          contacts={contacts}
          onCancel={() => setPlan(null)}
          onReplan={replan}
          onDispatched={() => {
            setPlan(null);
            setRefreshKey((k) => k + 1);
          }}
        />
      )}

      {saved > 0.5 && !plan && (
        <Link href="/insights" className="teaser">
          <span aria-hidden>⏱</span>
          <span>
            You&apos;ve saved <strong>{fmtDur(saved)}</strong> in the last 7 days
          </span>
          <em>See how →</em>
        </Link>
      )}

      <Feed compact refreshKey={refreshKey} />
    </div>
  );
}
