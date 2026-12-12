"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

const VoiceOrb = dynamic(() => import("./VoiceOrb"), { ssr: false });

gsap.registerPlugin(ScrollTrigger);

const CHAPTERS = [
  { n: "01", id: "speak", title: "Speak" },
  { n: "02", id: "dispatch", title: "Dispatch" },
  { n: "03", id: "explain", title: "Explain" },
  { n: "04", id: "distill", title: "Distill" },
  { n: "05", id: "trust", title: "Trust" },
];

const COMMANDS = [
  "Mummy ko pucho khane mein kya bana hai, aur papa ka evening plan jaan lo.",
  "Explain this term sheet to Pita ji in simple Hinglish.",
  "Ask Rohan if the board deck is final and confirm Friday's flight.",
];

function Words({ text, className }: { text: string; className?: string }) {
  return (
    <span className={className}>
      {text.split(" ").map((w, i) => (
        <span className="w" key={i}>
          <span className="wi">{w}</span>
          {" "}
        </span>
      ))}
    </span>
  );
}

export default function Experience() {
  const root = useRef<HTMLDivElement>(null);
  const speaking = useRef<number>(0);
  const [loaded, setLoaded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sound, setSound] = useState(false);
  const [typed, setTyped] = useState("");
  const lenisRef = useRef<Lenis | null>(null);
  const audio = useRef<{ ctx: AudioContext; gain: GainNode } | null>(null);

  /* ---------------- Preloader ---------------- */
  useEffect(() => {
    const counter = { v: 0 };
    const el = document.querySelector<HTMLSpanElement>(".pre-count");
    const tl = gsap.timeline({ onComplete: () => setLoaded(true) });
    tl.to(counter, {
      v: 100,
      duration: 2.2,
      ease: "power2.inOut",
      onUpdate: () => {
        if (el) el.textContent = String(Math.round(counter.v)).padStart(3, "0");
      },
    })
      .to(".pre-line", { scaleX: 1, duration: 2.2, ease: "power2.inOut" }, 0)
      .to(".pre-brand .wi", { y: 0, yPercent: 0, rotate: 0, stagger: 0.08, duration: 1, ease: "expo.out" }, 0.2)
      .to(".preloader", { yPercent: -100, duration: 1.1, ease: "expo.inOut" }, "+=0.15");
    return () => {
      tl.kill();
    };
  }, []);

  /* ---------------- Smooth scroll + scroll choreography ---------------- */
  useEffect(() => {
    if (!loaded) return;
    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const raf = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);

    const ctx = gsap.context(() => {
      // Hero intro
      gsap.timeline({ delay: 0.05 })
        .to(".hero .wi", { y: 0, yPercent: 0, rotate: 0, stagger: 0.06, duration: 1.4, ease: "expo.out" })
        .to(".hero .fade", { opacity: 1, y: 0, stagger: 0.1, duration: 1.2, ease: "power3.out" }, "-=1.0")
        .to(".nav", { opacity: 1, y: 0, duration: 1, ease: "power3.out" }, "-=1.1");

      // Hero parallax out
      gsap.to(".hero-inner", {
        yPercent: -30,
        opacity: 0,
        ease: "none",
        scrollTrigger: { trigger: ".hero", start: "top top", end: "bottom top", scrub: true },
      });

      // Chapter reveals
      gsap.utils.toArray<HTMLElement>(".chapter").forEach((ch) => {
        gsap.to(ch.querySelectorAll(".wi"), {
          y: 0, yPercent: 0,
          rotate: 0,
          stagger: 0.04,
          duration: 1.2,
          ease: "expo.out",
          scrollTrigger: { trigger: ch, start: "top 70%" },
        });
        gsap.to(ch.querySelectorAll(".fade"), {
          opacity: 1,
          y: 0,
          stagger: 0.08,
          duration: 1.1,
          ease: "power3.out",
          scrollTrigger: { trigger: ch, start: "top 65%" },
        });
        gsap.fromTo(
          ch.querySelector(".ch-num"),
          { yPercent: 40 },
          { yPercent: -40, ease: "none", scrollTrigger: { trigger: ch, start: "top bottom", end: "bottom top", scrub: true } },
        );
      });

      // Dispatch: call cards go Dialing -> Answered
      const cards = gsap.utils.toArray<HTMLElement>(".call");
      ScrollTrigger.create({
        trigger: "#dispatch",
        start: "top 55%",
        onEnter: () => {
          cards.forEach((c, i) => {
            gsap.fromTo(c, { y: 60, opacity: 0 }, { y: 0, opacity: 1, duration: 1, delay: i * 0.15, ease: "expo.out" });
            setTimeout(() => c.classList.add("live"), 600 + i * 300);
            setTimeout(() => c.classList.add("done"), 2600 + i * 700);
          });
        },
      });

      // Explain: document dissolves into teaching brief
      gsap.timeline({
        scrollTrigger: { trigger: "#explain", start: "top 60%", end: "center 40%", scrub: 1 },
      })
        .to(".doc-lines span", { scaleX: 0, transformOrigin: "right", stagger: 0.05 })
        .to(".doc", { scale: 0.86, opacity: 0.25 }, "<0.2")
        .from(".brief li", { x: 40, opacity: 0, stagger: 0.12 }, "<0.1");

      // Distill: answer box glow
      gsap.from(".qa-answer", {
        clipPath: "inset(0 100% 0 0)",
        duration: 1.6,
        ease: "expo.inOut",
        scrollTrigger: { trigger: "#distill", start: "top 50%" },
      });

      // Marquee
      gsap.to(".marquee-track", { xPercent: -50, repeat: -1, duration: 40, ease: "none" });

      // Final wordmark
      gsap.from(".outro-mark .wi", {
        yPercent: 110,
        stagger: 0.05,
        duration: 1.4,
        ease: "expo.out",
        scrollTrigger: { trigger: ".outro", start: "top 70%" },
      });

      // Progress bar
      gsap.to(".progress", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { trigger: document.body, start: "top top", end: "bottom bottom", scrub: true },
      });
    }, root);

    return () => {
      ctx.revert();
      gsap.ticker.remove(raf);
      lenis.destroy();
    };
  }, [loaded]);

  /* ---------------- Typewriter command bar ---------------- */
  useEffect(() => {
    if (!loaded) return;
    let i = 0;
    let c = 0;
    let deleting = false;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const full = COMMANDS[i];
      if (!deleting) {
        c++;
        setTyped(full.slice(0, c));
        speaking.current = 0.45;
        if (c >= full.length) {
          deleting = true;
          speaking.current = 0;
          timer = setTimeout(step, 2400);
          return;
        }
        timer = setTimeout(step, 28 + Math.random() * 40);
      } else {
        c -= 3;
        setTyped(full.slice(0, Math.max(c, 0)));
        if (c <= 0) {
          deleting = false;
          i = (i + 1) % COMMANDS.length;
          timer = setTimeout(step, 500);
          return;
        }
        timer = setTimeout(step, 14);
      }
    };
    timer = setTimeout(step, 1800);
    return () => clearTimeout(timer);
  }, [loaded]);

  /* ---------------- Ambient sound (generated, no files) ---------------- */
  const toggleSound = useCallback(() => {
    if (!audio.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 520;
      filter.Q.value = 6;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.07;
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(filter.frequency);
      lfo.start();
      [55, 82.41, 110.3, 164.8].forEach((f, idx) => {
        const o = ctx.createOscillator();
        o.type = idx % 2 ? "sine" : "triangle";
        o.frequency.value = f;
        o.detune.value = (idx - 1.5) * 6;
        const g = ctx.createGain();
        g.gain.value = 0.18 / (idx + 1);
        o.connect(g).connect(filter);
        o.start();
      });
      filter.connect(gain).connect(ctx.destination);
      audio.current = { ctx, gain };
    }
    const { ctx, gain } = audio.current;
    const next = !sound;
    if (next) void ctx.resume();
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.linearRampToValueAtTime(next ? 0.35 : 0, ctx.currentTime + 1.2);
    setSound(next);
  }, [sound]);

  const go = (id: string) => {
    setMenu(false);
    const el = document.getElementById(id);
    if (el) lenisRef.current?.scrollTo(el, { offset: 0, duration: 1.8 });
  };

  const voiceOn = () => (speaking.current = 0.9);
  const voiceOff = () => (speaking.current = 0);

  return (
    <div ref={root}>
      {/* Preloader */}
      <div className="preloader">
        <div className="pre-brand">
          <Words text="Agent11" />
        </div>
        <div className="pre-meta mono">
          <span>Calibrating voice</span>
          <span className="pre-count">000</span>
        </div>
        <div className="pre-line" />
      </div>

      <VoiceOrb speaking={speaking} />
      <div className="grain" aria-hidden />
      <div className="vignette" aria-hidden />
      <div className="progress" aria-hidden />

      {/* Nav */}
      <header className="nav">
        <a className="brand" href="#top" onClick={(e) => { e.preventDefault(); lenisRef.current?.scrollTo(0, { duration: 1.6 }); }}>
          <span className="brand-mark">A</span>
          <span className="brand-word">Agent<em>11</em></span>
        </a>
        <div className="nav-right">
          <button className={`sound ${sound ? "on" : ""}`} onClick={toggleSound} aria-label={sound ? "Mute ambient sound" : "Play ambient sound"}>
            <span className="bars"><i /><i /><i /><i /></span>
            <span className="mono">{sound ? "Sound on" : "Sound off"}</span>
          </button>
          <button className="chapters-btn mono" onClick={() => setMenu(true)}>
            All chapters
          </button>
          <a className="btn btn-gold" href="#access" onClick={(e) => { e.preventDefault(); go("access"); }}>
            <span className="btn-label" data-label="Request access">Request access</span>
          </a>
        </div>
      </header>

      {/* Chapter drawer */}
      <div className={`drawer ${menu ? "open" : ""}`} aria-hidden={!menu}>
        <div className="drawer-bg" onClick={() => setMenu(false)} />
        <nav className="drawer-panel">
          <div className="drawer-head mono">
            <span>Index</span>
            <button onClick={() => setMenu(false)}>Close ✕</button>
          </div>
          <ol>
            {CHAPTERS.map((c) => (
              <li key={c.id}>
                <button onClick={() => go(c.id)}>
                  <span className="mono">{c.n}.</span>
                  <span className="serif">{c.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <p className="drawer-foot mono">Agent11 — Private Voice Proxy</p>
        </nav>
      </div>

      <main id="top">
        {/* HERO */}
        <section className="hero">
          <div className="hero-inner">
            <p className="eyebrow mono fade">Private AI Voice Proxy · For founders &amp; executives</p>
            <h1 className="display" onMouseEnter={voiceOn} onMouseLeave={voiceOff}>
              <Words text="Your voice," />
              <br />
              <Words text="in many rooms" className="italic gold" />
              <br />
              <Words text="at once." />
            </h1>
            <p className="lede fade">
              Speak one sentence in English or Hinglish. Agent11 calls your inner circle in your own voice, holds the
              conversation, and returns only what matters.
            </p>
            <div className="hero-ctas fade">
              <a className="btn btn-gold" href="#speak" onClick={(e) => { e.preventDefault(); go("speak"); }} onMouseEnter={voiceOn} onMouseLeave={voiceOff}>
                <span className="btn-label" data-label="See how it works">See how it works</span>
              </a>
              <button className="btn btn-ghost" onClick={() => setMenu(true)}>
                <span className="btn-label" data-label="See chapters">See chapters</span>
              </button>
            </div>
          </div>
          <div className="hero-foot mono fade">
            <span><i className="dot amber" /> 2 calls in flight</span>
            <span className="scroll-cue">Scroll to begin <i /></span>
            <span>EN · HI · Hinglish</span>
          </div>
        </section>

        {/* Marquee */}
        <div className="marquee" aria-hidden>
          <div className="marquee-track serif">
            {Array.from({ length: 2 }).map((_, k) => (
              <span key={k}>
                Ask Mummy <b>✦</b> Brief Pita ji <b>✦</b> Confirm with your EA <b>✦</b> Explain the term sheet <b>✦</b> Check the evening plan <b>✦</b>{" "}
              </span>
            ))}
          </div>
        </div>

        {/* 01 SPEAK */}
        <section className="chapter" id="speak">
          <span className="ch-num serif">01</span>
          <div className="ch-grid">
            <div>
              <p className="ch-label mono fade">01 — Speak</p>
              <h2 className="h2">
                <Words text="One sentence." />
                <br />
                <Words text="Any language." className="italic gold" />
              </h2>
              <p className="body fade">
                Hold to speak, or type. Agent11 understands Hindi, English and everything in between, and resolves
                “Mummy”, “Pita ji” or “my CA” to the exact person in your Inner Circle.
              </p>
            </div>
            <div className="command fade">
              <div className="command-top mono">
                <span><i className="dot gold-dot rec" /> Listening</span>
                <span>00:0{Math.min(9, Math.floor(typed.length / 8))}</span>
              </div>
              <p className="command-text">
                “{typed}
                <span className="caret" />”
              </p>
              <div className="wave">
                {Array.from({ length: 48 }).map((_, i) => (
                  <i key={i} style={{ animationDelay: `${(i % 12) * 0.07}s` }} />
                ))}
              </div>
              <div className="command-bottom mono">
                <span>⌘ Attach · PDF · TXT · MD</span>
                <span className="kbd">Hold space</span>
              </div>
            </div>
          </div>
        </section>

        {/* 02 DISPATCH */}
        <section className="chapter" id="dispatch">
          <span className="ch-num serif">02</span>
          <div className="ch-grid">
            <div>
              <p className="ch-label mono fade">02 — Dispatch</p>
              <h2 className="h2">
                <Words text="Parallel calls." />
                <br />
                <Words text="Your voice." className="italic gold" />
              </h2>
              <p className="body fade">
                Each request becomes its own call with an opening line tuned to the person: “Aap” for elders, crisp for
                your team. Every call goes out at the same moment.
              </p>
            </div>
            <div className="calls">
              {[
                { name: "Sunita Tiwari", role: "Mother", q: "What's cooking for dinner?", ph: "+91 98•• ••• 210" },
                { name: "Ramesh Tiwari", role: "Father", q: "What's the evening plan?", ph: "+91 99•• ••• 847" },
                { name: "Rohan Mehta", role: "Executive Assistant", q: "Is the board deck final?", ph: "+91 90•• ••• 133" },
              ].map((c) => (
                <article className="call" key={c.name}>
                  <div className="call-row">
                    <div>
                      <h3 className="serif">{c.name}</h3>
                      <span className="role mono">{c.role}</span>
                    </div>
                    <span className="pill mono">
                      <i className="dot" />
                      <span className="s-q">Queued</span>
                      <span className="s-d">Dialing…</span>
                      <span className="s-a">Answered</span>
                    </span>
                  </div>
                  <div className="call-row sub">
                    <span>{c.q}</span>
                    <span className="mono">{c.ph}</span>
                  </div>
                  <div className="call-bar"><i /></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 03 EXPLAIN */}
        <section className="chapter" id="explain">
          <span className="ch-num serif">03</span>
          <div className="ch-grid">
            <div>
              <p className="ch-label mono fade">03 — Explain</p>
              <h2 className="h2">
                <Words text="Twenty minutes" />
                <br />
                <Words text="of explaining," className="italic gold" />
                <br />
                <Words text="handled." />
              </h2>
              <p className="body fade">
                Attach a document. Agent11 turns it into a spoken teaching brief with a core takeaway, everyday
                analogies and likely questions, then walks the person through it and checks they've understood.
              </p>
            </div>
            <div className="explain fade">
              <div className="doc">
                <div className="doc-head mono">term_sheet_v3.pdf · 14 pages</div>
                <div className="doc-lines">
                  {Array.from({ length: 11 }).map((_, i) => (
                    <span key={i} style={{ width: `${60 + ((i * 37) % 40)}%` }} />
                  ))}
                </div>
              </div>
              <ol className="brief">
                <li><span className="mono">Core</span> We're selling a small slice of the company for growth money.</li>
                <li><span className="mono">Analogy</span> Like taking a partner into the family shop.</li>
                <li><span className="mono">Key</span> We stay in control, and the board stays at five people.</li>
                <li><span className="mono">Q&amp;A</span> “Is it risky?” Only as risky as the plan already is.</li>
              </ol>
            </div>
          </div>
        </section>

        {/* 04 DISTILL */}
        <section className="chapter" id="distill">
          <span className="ch-num serif">04</span>
          <div className="ch-grid">
            <div>
              <p className="ch-label mono fade">04 — Distill</p>
              <h2 className="h2">
                <Words text="Answers," />
                <br />
                <Words text="not transcripts." className="italic gold" />
              </h2>
              <p className="body fade">
                When the call ends, you get the answer in a sentence or two. The full transcript is there if you
                want it, folded away.
              </p>
            </div>
            <article className="qa fade">
              <div className="qa-top">
                <div>
                  <h3 className="serif">Sunita Tiwari</h3>
                  <span className="role mono">Mother · ASK</span>
                </div>
                <span className="pill mono done-pill"><i className="dot" />Answered</span>
              </div>
              <div className="qa-q">
                <span className="mono">You asked</span>
                <p>What's being cooked for dinner tonight?</p>
              </div>
              <div className="qa-answer">
                <span className="mono">Received</span>
                <p>Rajma chawal with boondi raita. Dinner is around 8:30, and she'd like you to pick up curd on the way.</p>
              </div>
              <div className="qa-foot mono">
                <span>01:14</span>
                <span>Today · 18:42</span>
                <span className="link">View transcript →</span>
              </div>
            </article>
          </div>
        </section>

        {/* 05 TRUST */}
        <section className="chapter" id="trust">
          <span className="ch-num serif">05</span>
          <div className="trust">
            <p className="ch-label mono fade">05 — Trust</p>
            <h2 className="h2 center">
              <Words text="Discreet by design." />
              <br />
              <Words text="Honest by default." className="italic gold" />
            </h2>
            <div className="principles">
              {[
                ["Transparent disclosure", "By default, Agent11 introduces itself as your AI assistant speaking in your voice."],
                ["Inner Circle only", "It calls only the people you've added, with their language and etiquette."],
                ["You approve every call", "Review each planned call, edit the opening line, then dispatch."],
              ].map(([t, d]) => (
                <div className="principle fade" key={t}>
                  <span className="serif">✦</span>
                  <h3 className="serif">{t}</h3>
                  <p>{d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* OUTRO */}
        <section className="outro" id="access">
          <p className="mono eyebrow">Private beta · By invitation</p>
          <h2 className="outro-mark serif" onMouseEnter={voiceOn} onMouseLeave={voiceOff}>
            <Words text="Agent11" />
          </h2>
          <p className="lede">Your time is the asset. Let your voice do the rounds.</p>
          <button className="btn btn-gold big" onClick={() => go("speak")}>
            <span className="btn-label" data-label="Command Center · Soon">Command Center · Soon</span>
          </button>
          <footer className="foot mono">
            <span>© 2026 Agent11</span>
            <span>Command · Briefings · Inner Circle · Setup</span>
            <span>Made in India</span>
          </footer>
        </section>
      </main>
    </div>
  );
}
