"use client";

import { useEffect, useState } from "react";

const COMMANDS = [
  "Call Abhinav for the case update, ask the CFO about last week's outage, and have marketing explain the sales dip.",
  "Between surgeries: check if OT 3 is free at four, and tell my wife I'll be late for dinner.",
  "Mummy ko pucho khane mein kya bana hai, aur papa ko yeh term sheet simple Hindi mein samjhao.",
];

function Typewriter() {
  const [text, setText] = useState("");
  useEffect(() => {
    let i = 0;
    let c = 0;
    let del = false;
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      const full = COMMANDS[i];
      if (!del) {
        c++;
        setText(full.slice(0, c));
        if (c >= full.length) {
          del = true;
          t = setTimeout(step, 2200);
          return;
        }
        t = setTimeout(step, 30 + Math.random() * 40);
      } else {
        c -= 3;
        setText(full.slice(0, Math.max(0, c)));
        if (c <= 0) {
          del = false;
          i = (i + 1) % COMMANDS.length;
        }
        t = setTimeout(step, del ? 14 : 400);
      }
    };
    t = setTimeout(step, 600);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="demo-card">
      <div className="demo-top">
        <span><i className="rec" /> Listening</span>
        <span className="mono">EN · HI</span>
      </div>
      <p className="demo-command">
        “{text}
        <span className="caret" />”
      </p>
      <div className="wave">
        {Array.from({ length: 40 }).map((_, k) => (
          <i key={k} style={{ animationDelay: `${(k % 10) * 0.08}s` }} />
        ))}
      </div>
      <div className="demo-top">
        <span>Attach · PDF · TXT · MD</span>
        <span className="kbd">Hold space to speak</span>
      </div>
    </div>
  );
}

function Counsel() {
  return (
    <div className="demo-card qa">
      <div className="row-between">
        <div>
          <h4 className="display-sm">Abhinav Rao</h4>
          <span className="mono muted">Legal Counsel · ASK · 02:41</span>
        </div>
        <span className="status done"><i />Answered</span>
      </div>
      <div className="qa-block">
        <span className="mono muted">You asked</span>
        <p>Any update on the Mehra arbitration?</p>
      </div>
      <div className="qa-block">
        <span className="mono muted">Agent11 followed up</span>
        <p>“Does the new date change our settlement window?”</p>
      </div>
      <div className="qa-block answer">
        <span className="mono">Received</span>
        <p className="display-sm">Hearing moved to 14 January. Abhinav recommends opening settlement talks before then, and needs your sign-off by Friday.</p>
      </div>
    </div>
  );
}

function Dispatch() {
  const calls = [
    { n: "Abhinav Rao", r: "Legal Counsel", q: "Latest on the arbitration?" },
    { n: "Meera Iyer", r: "CFO", q: "What did last week's outage cost us?" },
    { n: "Kabir Shah", r: "Head of Marketing", q: "Why did sales drop this month?" },
  ];
  const [state, setState] = useState<number[]>([0, 0, 0]);
  useEffect(() => {
    const ts: ReturnType<typeof setTimeout>[] = [];
    calls.forEach((_, i) => {
      ts.push(setTimeout(() => setState((s) => s.map((v, k) => (k === i ? 1 : v))), 500 + i * 250));
      ts.push(setTimeout(() => setState((s) => s.map((v, k) => (k === i ? 2 : v))), 2600 + i * 900));
    });
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const label = ["Queued", "Dialing…", "Answered"];
  return (
    <div className="demo-list">
      {calls.map((c, i) => (
        <div className={`demo-card call s${state[i]}`} key={c.n}>
          <div className="row-between">
            <div>
              <h4 className="display-sm">{c.n}</h4>
              <span className="mono muted">{c.r} · ASK · parallel</span>
            </div>
            <span className="status"><i />{label[state[i]]}</span>
          </div>
          <p className="muted small q">{c.q}</p>
          <div className="bar"><i /></div>
        </div>
      ))}
    </div>
  );
}

function Explain() {
  return (
    <div className="demo-list">
      <div className="demo-card doc">
        <span className="mono muted">term_sheet_v3.pdf · 14 pages</span>
        <div className="doc-lines">
          {Array.from({ length: 6 }).map((_, i) => (
            <span key={i} style={{ width: `${62 + ((i * 29) % 36)}%` }} />
          ))}
        </div>
      </div>
      {[
        ["Core", "We're selling a small part of the company to raise money for growth."],
        ["Analogy", "Like taking a trusted partner into the family shop."],
        ["Key", "We keep control. The board stays at five people."],
        ["Q&A", "“Is it risky?” Only as risky as the plan already is."],
      ].map(([k, v], i) => (
        <div className="demo-card brief" key={k} style={{ animationDelay: `${0.3 + i * 0.15}s` }}>
          <span className="mono">{k}</span>
          <p>{v}</p>
        </div>
      ))}
    </div>
  );
}

function Brief() {
  const rows = [
    ["Abhinav Rao", "Legal Counsel", "Hearing moved to 14 Jan. Settlement talks advised; sign-off needed by Friday."],
    ["Meera Iyer", "CFO", "Outage cost ₹38L in delayed orders. Root cause: vendor failover; fix ships Monday."],
    ["Kabir Shah", "Head of Marketing", "Sales fell 12% after the ad account pause. Restarting campaigns today."],
    ["Mummy", "Family", "Rajma chawal tonight. Dinner at 8:30, please bring curd."],
  ];
  return (
    <div className="demo-list">
      {rows.map(([n, r, a], i) => (
        <div className="demo-card brief-row" key={n} style={{ animationDelay: `${0.2 + i * 0.15}s` }}>
          <div className="row-between">
            <h4 className="display-sm">{n}</h4>
            <span className="status done"><i />{r}</span>
          </div>
          <p className="brief-answer">{a}</p>
        </div>
      ))}
    </div>
  );
}

export default function ChapterDemo({ id }: { id: string }) {
  if (id === "command") return <Typewriter />;
  if (id === "counsel") return <Counsel />;
  if (id === "dispatch") return <Dispatch />;
  if (id === "explain") return <Explain />;
  return <Brief />;
}
