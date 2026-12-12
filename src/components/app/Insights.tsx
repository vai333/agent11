"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import { ASSUME, byDay, fmtDur, totals, type Day, type SavingTask } from "@/lib/savings";

const W = 720;
const H = 280;
const PAD = { l: 48, r: 8, t: 12, b: 34 };

/** Round a max up to a friendly axis maximum (minutes). */
function niceMax(v: number) {
  const steps = [10, 20, 30, 60, 90, 120, 180, 240, 360, 480, 720, 960, 1440, 2400, 4800];
  return steps.find((s) => s >= v * 1.05) ?? Math.ceil(v / 600) * 600;
}
const axisLabel = (m: number) => (m === 0 ? "0" : m >= 60 ? `${m / 60 % 1 ? (m / 60).toFixed(1) : m / 60} h` : `${m} min`);
const dayName = (d: Date, long = false) => d.toLocaleDateString(undefined, long ? { weekday: "long", day: "numeric", month: "short" } : { weekday: "short" });

function Chart({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(...days.map((d) => d.without), 5));
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const slot = iw / days.length;
  const bw = Math.min(slot * 0.34, 24);
  const y = (v: number) => PAD.t + ih - (v / max) * ih;
  const ticks = [0, max / 3, (2 * max) / 3, max].map((t) => Math.round(t));
  const every = days.length > 14 ? 5 : 1;
  const h = hover != null ? days[hover] : null;

  return (
    <div className="chart-wrap">
      {h && (
        <div className="chart-tip" style={{ left: `clamp(124px, ${((PAD.l + (hover! + 0.5) * slot) / W) * 100}%, calc(100% - 124px))` }}>
          <b>{dayName(h.date, true)}</b>
          <div className="r"><span>Calls answered</span><span>{h.calls}</span></div>
          <div className="r"><span>Without Agent11</span><span>{fmtDur(h.without)}</span></div>
          <div className="r"><span>Your time with it</span><span>{fmtDur(h.with)}</span></div>
          <div className="r total"><span>Saved</span><span>{fmtDur(h.saved)}</span></div>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="Time you would have spent without Agent11 compared with the time you actually spent, per day">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#e7e4dd" strokeDasharray={t === 0 ? "0" : "3 4"} />
            <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end">{axisLabel(t)}</text>
          </g>
        ))}
        {days.map((d, i) => {
          const cx = PAD.l + (i + 0.5) * slot;
          return (
            <g key={d.key}>
              <rect
                className={`slot ${hover === i ? "on" : ""}`}
                x={PAD.l + i * slot}
                y={PAD.t}
                width={slot}
                height={ih + PAD.b}
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(hover === i ? null : i)}
              />
              <rect x={cx - bw - 1.5} y={y(d.without)} width={bw} height={Math.max(0, y(0) - y(d.without))} rx="4" fill="#d6d2c7" pointerEvents="none" />
              <rect x={cx + 1.5} y={y(d.with)} width={bw} height={Math.max(0, y(0) - y(d.with))} rx="4" fill="#14130f" pointerEvents="none" />
              {i % every === 0 && (
                <text x={cx} y={H - 12} textAnchor="middle" fontWeight={i === days.length - 1 ? 700 : 400} fill={i === days.length - 1 ? "#14130f" : undefined}>
                  {days.length > 14 ? d.date.getDate() : i === days.length - 1 ? "Today" : dayName(d.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export default function Insights() {
  const [tasks, setTasks] = useState<SavingTask[] | null>(null);
  const [range, setRange] = useState<7 | 30>(7);

  useEffect(() => {
    api<{ tasks: SavingTask[] }>("/api/stats").then((d) => setTasks(d.tasks)).catch(() => setTasks([]));
  }, []);

  const days = useMemo(() => byDay(tasks ?? [], range), [tasks, range]);
  const t = useMemo(() => totals(days), [days]);
  const empty = tasks !== null && t.calls === 0;

  return (
    <div className="page">
      <header className="page-head">
        <h1 className="h1">Time saved</h1>
        <p className="lead">What Agent11 has given back to you.</p>
      </header>

      {tasks === null ? (
        <div className="skeleton" />
      ) : (
        <>
          <div className="row between wrap" style={{ alignItems: "flex-end" }}>
            <div>
              <p className="label">In the last {range} days you saved</p>
              <p className="hero-num" aria-live="polite">
                {empty ? "0" : fmtDur(t.saved).replace(" h ", "h ").replace(" min", "m")}
              </p>
            </div>
            <div className="segment" role="tablist" aria-label="Period">
              {([7, 30] as const).map((r) => (
                <button key={r} className={range === r ? "on" : ""} onClick={() => setRange(r)} role="tab" aria-selected={range === r}>
                  {r} days
                </button>
              ))}
            </div>
          </div>

          <div className="stats">
            <div className="stat">
              <p className="label">Calls answered</p>
              <p className="v">{t.calls}</p>
            </div>
            <div className="stat">
              <p className="label">You&apos;d have spent</p>
              <p className="v">{fmtDur(t.without)}</p>
            </div>
            <div className="stat">
              <p className="label">You actually spent</p>
              <p className="v">{fmtDur(t.with)}</p>
            </div>
          </div>

          <section className="chart-card">
            <div className="row between wrap">
              <h2 className="h3">Per day</h2>
              <div className="legend">
                <span><i style={{ background: "#d6d2c7" }} /> Without Agent11</span>
                <span><i style={{ background: "#14130f" }} /> With Agent11</span>
              </div>
            </div>
            {empty ? (
              <div className="empty" style={{ marginTop: 20 }}>
                <p className="h3">Nothing to chart yet</p>
                <p className="muted">Your savings appear here after your first answered call.</p>
                <Link href="/command" className="btn primary">
                  Make a request
                </Link>
              </div>
            ) : (
              <Chart days={days} />
            )}
          </section>

          <details className="assume">
            <summary>How this is estimated</summary>
            <ul>
              <li>Each call would have taken you its real length, plus about {ASSUME.overheadMin} minutes to dial, wait, chase and write notes.</li>
              <li>Explaining a document would have taken about {ASSUME.explainPrepMin} more minutes to prepare.</li>
              <li>With Agent11, each request costs you about {ASSUME.yourMinPerRequest} minute: say it, then read the answers.</li>
              <li>Calls run at the same time, so one request can replace several in a row.</li>
              {t.simulated > 0 && <li>{t.simulated} of these {t.calls} calls were simulated, so treat this as a preview until you make real calls.</li>}
            </ul>
          </details>
        </>
      )}
    </div>
  );
}
