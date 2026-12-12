"use client";

import { useEffect, useState } from "react";

const COMMANDS = [
  "Mummy ko pucho khane mein kya bana hai, aur papa ka evening plan jaan lo.",
  "Explain this term sheet to Pita ji in simple Hinglish.",
  "Ask Rohan if the board deck is final, and confirm Friday's flight.",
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

function Circle() {
  const people = [
    { n: "Sunita Tiwari", r: "Mother", a: ["Mummy", "Maa", "Mom"], l: "Hinglish", t: "Warm, always “Aap”" },
    { n: "Ramesh Tiwari", r: "Father", a: ["Papa", "Pita ji", "Dad"], l: "Hindi", t: "Patient, slow, simple" },
    { n: "Rohan Mehta", r: "Executive Assistant", a: ["Rohan", "EA"], l: "English", t: "Crisp, under a minute" },
  ];
  return (
    <div className="demo-list">
      {people.map((p) => (
        <div className="demo-card row" key={p.n}>
          <div>
            <h4 className="display-sm">{p.n}</h4>
            <span className="mono muted">{p.r} · {p.l}</span>
          </div>
          <div className="aliases">
            {p.a.map((x) => (
              <span className="chip" key={x}>{x}</span>
            ))}
          </div>
          <span className="muted small">{p.t}</span>
        </div>
      ))}
    </div>
  );
}

function Dispatch() {
  const calls = [
    { n: "Sunita Tiwari", r: "Mother", q: "What's cooking for dinner?" },
    { n: "Ramesh Tiwari", r: "Father", q: "What's the evening plan?" },
    { n: "Rohan Mehta", r: "Executive Assistant", q: "Is the board deck final?" },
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
              <span className="mono muted">{c.r} · ASK</span>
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

function Distill() {
  return (
    <div className="demo-card qa">
      <div className="row-between">
        <div>
          <h4 className="display-sm">Sunita Tiwari</h4>
          <span className="mono muted">Mother · ASK</span>
        </div>
        <span className="status done"><i />Answered</span>
      </div>
      <div className="qa-block">
        <span className="mono muted">You asked</span>
        <p>What's being cooked for dinner tonight?</p>
      </div>
      <div className="qa-block answer">
        <span className="mono">Received</span>
        <p className="display-sm">Rajma chawal with boondi raita. Dinner around 8:30. Please pick up curd on the way.</p>
      </div>
      <div className="row-between mono muted">
        <span>01:14 · Today 18:42</span>
        <span>View transcript →</span>
      </div>
    </div>
  );
}

export default function ChapterDemo({ id }: { id: string }) {
  if (id === "speak") return <Typewriter />;
  if (id === "inner-circle") return <Circle />;
  if (id === "dispatch") return <Dispatch />;
  if (id === "explain") return <Explain />;
  return <Distill />;
}
