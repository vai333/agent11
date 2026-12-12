"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import gsap from "gsap";
import { CHAPTERS, STORY, TONES, chapterAudio, plain, storyAudio, tokens } from "@/lib/story";
import { Narrator } from "@/lib/narrator";
import Avatar from "./Avatar";
import ChapterDemo from "./ChapterDemo";
import type { RingPhase } from "./RingsScene";

const RingsScene = dynamic(() => import("./RingsScene"), { ssr: false });

type Stage = "intro" | "story" | "home";
const PAPER = "#FBFAF7";
const INK = "#16140F";

function Line({ text, className }: { text: string; className?: string }) {
  return (
    <p className={className}>
      {tokens(text).map((t, i) => (
        <span className="tw" key={i}>
          <span className={`twi${t.b ? " b" : ""}`}>{t.w}</span>{" "}
        </span>
      ))}
    </p>
  );
}

function SoundButton({ muted, onClick }: { muted: boolean; onClick: () => void }) {
  return (
    <button className={`sound-btn ${muted ? "muted" : ""}`} onClick={onClick} aria-label={muted ? "Turn sound on" : "Mute sound"}>
      <span className="eq"><i /><i /><i /><i /><i /></span>
    </button>
  );
}

export default function Experience() {
  const [stage, setStage] = useState<Stage>("intro");
  const [ringPhase, setRingPhase] = useState<RingPhase>("intro");
  const [scene, setScene] = useState(-1);
  const [chapter, setChapter] = useState(0);
  const [menu, setMenu] = useState(false);
  const [detail, setDetail] = useState(false);
  const [muted, setMuted] = useState(false);

  const narrator = useRef<Narrator | null>(null);
  const level = useRef(0);
  const run = useRef(0);
  const bg = useRef<HTMLDivElement>(null);
  const wheelLock = useRef(false);

  const ink =
    stage === "home"
      ? TONES[CHAPTERS[chapter].tone].ink
      : stage === "story" && scene >= 0
        ? TONES[STORY[scene].tone].ink
        : INK;

  const paint = useCallback((color: string, dur = 1.1) => {
    if (bg.current) gsap.to(bg.current, { backgroundColor: color, duration: dur, ease: "power2.inOut" });
  }, []);

  /* ---------- narrator ---------- */
  useEffect(() => {
    const n = new Narrator();
    n.onLevel = (v) => {
      level.current = v;
      document.documentElement.classList.toggle("is-talking", v > 0.08);
    };
    narrator.current = n;
    return () => n.dispose();
  }, []);

  /* ---------- intro text appears once the bowl settles ---------- */
  useEffect(() => {
    if (stage !== "intro") return;
    const tl = gsap.timeline({ delay: 3.1 });
    tl.fromTo(".intro .twi", { yPercent: 110, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.035, duration: 1, ease: "expo.out" })
      .fromTo(".intro .pill", { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 1, ease: "expo.out" }, "-=0.6")
      .fromTo(".intro-bar > *", { opacity: 0 }, { opacity: 1, stagger: 0.1, duration: 0.8 }, "-=0.6");
    return () => {
      tl.kill();
    };
  }, [stage]);

  const goHome = useCallback(
    (to = 0) => {
      run.current++;
      narrator.current?.stop();
      setStage("home");
      setScene(-1);
      setChapter(to);
      setRingPhase("home");
      paint(TONES[CHAPTERS[to].tone].bg, 0.9);
    },
    [paint],
  );

  /* ---------- story runner ---------- */
  const playStory = useCallback(async () => {
    const id = ++run.current;
    const n = narrator.current!;
    await new Promise((r) => setTimeout(r, 3300)); // rings flatten + dive
    for (let i = 0; i < STORY.length; i++) {
      if (id !== run.current) return;
      const s = STORY[i];
      setScene(i);
      paint(TONES[s.tone].bg, i === 0 ? 0.6 : 1.0);
      await new Promise((r) => setTimeout(r, 60));
      gsap.fromTo(
        `.scene-${i} .twi, .scene-${i} .tl`,
        { yPercent: 105, opacity: 0, filter: "blur(6px)" },
        { yPercent: 0, opacity: 1, filter: "blur(0px)", stagger: s.kind === "title" ? 0.12 : s.kind === "quote" ? 0.045 : 0.07, duration: s.kind === "title" ? 1.6 : 1.1, ease: "expo.out" },
      );
      const ok = await n.speak(storyAudio(s), s.say ?? plain(s.text ?? ""));
      if (!ok || id !== run.current) return;
      await new Promise<void>((r) =>
        gsap.to(`.scene-${i} .twi, .scene-${i} .tl`, {
          yPercent: -60,
          opacity: 0,
          filter: "blur(6px)",
          stagger: 0.02,
          duration: 0.5,
          ease: "power2.in",
          onComplete: () => r(),
        }),
      );
    }
    if (id === run.current) goHome(0);
  }, [paint, goHome]);

  const preload = () => [...STORY.map(storyAudio), ...CHAPTERS.map(chapterAudio), "/audio/hit.mp3"];

  const start = () => {
    const n = narrator.current!;
    n.init(preload());
    n.startScore();
    setTimeout(() => n.hit(), 1700); // the boom lands as the title appears
    gsap.to(".intro, .intro-bar", { opacity: 0, duration: 0.5 });
    setStage("story");
    setRingPhase("story");
    void playStory();
  };

  const skip = () => {
    narrator.current?.init(preload());
    narrator.current?.startScore();
    goHome(0);
  };

  /* ---------- home: chapter enter animation ---------- */
  useEffect(() => {
    if (stage !== "home") return;
    const tl = gsap.timeline();
    tl.fromTo(".portrait", { xPercent: 0, scale: 0.6, opacity: 0, rotate: -8 }, { scale: 1, opacity: 1, rotate: 0, duration: 1.4, ease: "expo.out" })
      .fromTo(".carousel .ch-title .ci", { yPercent: 110 }, { yPercent: 0, stagger: 0.03, duration: 1.1, ease: "expo.out" }, 0.15)
      .fromTo(".carousel .ch-meta, .ch-cta, .peek", { opacity: 0, y: 14 }, { opacity: 1, y: 0, stagger: 0.08, duration: 0.9, ease: "expo.out" }, 0.3)
      .fromTo(".home-chrome", { opacity: 0 }, { opacity: 1, duration: 0.8 }, 0.2);
    return () => {
      tl.kill();
    };
  }, [stage, chapter]);

  const goChapter = useCallback(
    (next: number) => {
      if (next < 0 || next >= CHAPTERS.length || next === chapter) return;
      const dir = next > chapter ? 1 : -1;
      gsap
        .timeline({ onComplete: () => setChapter(next) })
        .to(".portrait", { xPercent: -60 * dir, scale: 0.7, opacity: 0, duration: 0.6, ease: "power3.in" }, 0)
        .to(".carousel .ch-title .ci", { yPercent: -110, stagger: 0.015, duration: 0.5, ease: "power3.in" }, 0)
        .to(".carousel .ch-meta, .ch-cta, .peek", { opacity: 0, duration: 0.3 }, 0);
      paint(TONES[CHAPTERS[next].tone].bg, 1.0);
    },
    [chapter, paint],
  );

  /* wheel / keys / swipe */
  useEffect(() => {
    if (stage !== "home" || menu || detail) return;
    const lock = () => {
      wheelLock.current = true;
      setTimeout(() => (wheelLock.current = false), 1300);
    };
    const onWheel = (e: WheelEvent) => {
      if (wheelLock.current || Math.abs(e.deltaY) < 18) return;
      lock();
      goChapter(chapter + (e.deltaY > 0 ? 1 : -1));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") goChapter(chapter + 1);
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") goChapter(chapter - 1);
    };
    let sx = 0;
    const onTs = (e: TouchEvent) => (sx = e.touches[0].clientX);
    const onTe = (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 50) goChapter(chapter + (dx < 0 ? 1 : -1));
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTs, { passive: true });
    window.addEventListener("touchend", onTe);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTs);
      window.removeEventListener("touchend", onTe);
    };
  }, [stage, chapter, menu, detail, goChapter]);

  /* ---------- menu (circular wipe) ---------- */
  const firstMenu = useRef(true);
  useEffect(() => {
    if (firstMenu.current) {
      firstMenu.current = false;
      return;
    }
    if (menu) {
      gsap.fromTo(".menu", { clipPath: "circle(0% at 4% 96%)" }, { clipPath: "circle(150% at 4% 96%)", duration: 1.1, ease: "expo.inOut" });
      gsap.fromTo(".menu .mi", { yPercent: 110 }, { yPercent: 0, stagger: 0.07, duration: 1.1, ease: "expo.out", delay: 0.35 });
    } else {
      gsap.to(".menu", { clipPath: "circle(0% at 4% 96%)", duration: 0.8, ease: "expo.inOut" });
    }
  }, [menu]);

  const pickFromMenu = (i: number) => {
    setMenu(false);
    if (stage !== "home") goHome(i);
    else if (i !== chapter) goChapter(i);
  };

  /* ---------- detail ---------- */
  useEffect(() => {
    if (!detail) return;
    const c = CHAPTERS[chapter];
    gsap.fromTo(".detail", { yPercent: 100 }, { yPercent: 0, duration: 1.0, ease: "expo.inOut" });
    gsap.fromTo(".detail .ci", { yPercent: 110 }, { yPercent: 0, stagger: 0.03, duration: 1.1, ease: "expo.out", delay: 0.4 });
    gsap.fromTo(".detail .fade", { opacity: 0, y: 24 }, { opacity: 1, y: 0, stagger: 0.1, duration: 1, ease: "expo.out", delay: 0.55 });
    const t = setTimeout(() => void narrator.current?.speak(chapterAudio(c), c.say), 700);
    return () => {
      clearTimeout(t);
      narrator.current?.stop();
    };
    // re-run when the chapter changes inside the detail view
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail, chapter]);

  const closeDetail = () => {
    gsap.to(".detail", { yPercent: 100, duration: 0.8, ease: "expo.inOut", onComplete: () => setDetail(false) });
  };

  const toggleMute = () => {
    const n = narrator.current!;
    const m = !muted;
    n.setMuted(m);
    setMuted(m);
  };

  const ch = CHAPTERS[chapter];
  const next = CHAPTERS[chapter + 1];
  const prev = CHAPTERS[chapter - 1];

  const Title = ({ text, className }: { text: string; className: string }) => (
    <h2 className={`display ${className}`}>
      {text.split("").map((c, i) => (
        <span className="cw" key={i}>
          <span className="ci">{c === " " ? " " : c}</span>
        </span>
      ))}
    </h2>
  );

  return (
    <div className={`app stage-${stage}`} style={{ "--ink": ink } as React.CSSProperties}>
      <div ref={bg} className="paper" style={{ backgroundColor: PAPER }} />
      <RingsScene phase={ringPhase} tint="#ffffff" level={level} />

      {/* ---------------- INTRO ---------------- */}
      {stage === "intro" && (
        <>
          <section className="intro">
            <Line text="Your time is the **asset.** Let your voice do the rounds." />
            <Line text="Welcome to Agent11. Let's begin." />
            <button className="pill" onClick={start}>
              <span className="pill-in" data-t="Start experience">Start experience</span>
            </button>
          </section>
          <div className="bottom-bar intro-bar">
            <button className="link" onClick={() => setMenu(true)}>See chapters</button>
            <span className="note">This is an experience served with audio and visuals.</span>
            <SoundButton muted={muted} onClick={toggleMute} />
          </div>
        </>
      )}

      {/* ---------------- STORY ---------------- */}
      {stage === "story" && (
        <>
          <section className="story">
            {scene >= 0 && (
              <div className={`scene scene-${scene}`} key={scene}>
                {STORY[scene].kind === "title" ? (
                  <div className="title-wrap">
                    <h1 className="display title">
                      {(STORY[scene].lines ?? []).map((l) => (
                        <span className="tw block" key={l}>
                          <span className="tl">{l}</span>
                        </span>
                      ))}
                    </h1>
                    {STORY[scene].sub && (
                      <span className="tw block">
                        <span className="tl title-sub">{STORY[scene].sub}</span>
                      </span>
                    )}
                  </div>
                ) : STORY[scene].kind === "quote" ? (
                  <div className="quote-wrap">
                    <span className="tw block">
                      <span className="tl memo">
                        <i className="memo-dot" /> Voice command · You
                        <span className="memo-eq"><i /><i /><i /><i /><i /><i /><i /></span>
                      </span>
                    </span>
                    <Line text={STORY[scene].text ?? ""} className="quote-line" />
                  </div>
                ) : (
                  <Line text={STORY[scene].text ?? ""} className="story-line" />
                )}
              </div>
            )}
          </section>
          <div className="bottom-bar">
            <button className="link" onClick={skip}>Skip</button>
            <span />
            <SoundButton muted={muted} onClick={toggleMute} />
          </div>
        </>
      )}

      {/* ---------------- HOME ---------------- */}
      {stage === "home" && (
        <>
          <header className="top-bar home-chrome">
            <button className="logo" onClick={() => goChapter(0)}>
              <span className="logo-small">Executive voice proxy</span>
              <span className="display logo-big">Agent11</span>
            </button>
            <Link className="pill solid" href="/command">
              <span className="pill-in" data-t="Command center">Command center</span>
            </Link>
          </header>

          <section className="carousel">
            {prev && (
              <button className="peek left" onClick={() => goChapter(chapter - 1)} aria-label={`Previous: ${prev.title}`}>
                <Avatar kind={prev.avatar} bg={TONES[prev.tone].ink} />
              </button>
            )}
            <div className="portrait">
              <div className="portrait-ring" />
              <div className="portrait-img">
                <Avatar kind={ch.avatar} bg={TONES[ch.tone].ink} />
              </div>
            </div>
            <p className="ch-meta">Chapter • {ch.n}</p>
            <Title text={ch.title} className="ch-title" />
            <button className="pill ch-cta" onClick={() => setDetail(true)}>
              <span className="pill-in" data-t="See chapter">See chapter</span>
            </button>
            {next && (
              <button className="peek right" onClick={() => goChapter(chapter + 1)} aria-label={`Next: ${next.title}`}>
                <Avatar kind={next.avatar} bg={TONES[next.tone].ink} />
              </button>
            )}
          </section>

          <div className="bottom-bar home-chrome">
            <button className="link with-icon" onClick={() => setMenu(true)}>
              <span className="grid-ico"><i /><i /><i /><i /></span>
              All chapters
            </button>
            <span className="dots">
              {CHAPTERS.map((c, i) => (
                <i key={c.id} className={i === chapter ? "on" : ""} onClick={() => goChapter(i)} />
              ))}
            </span>
            <SoundButton muted={muted} onClick={toggleMute} />
          </div>
        </>
      )}

      {/* ---------------- DETAIL ---------------- */}
      {detail && (
        <section className="detail" style={{ backgroundColor: TONES[ch.tone].bg }}>
          <div className="detail-grid">
            <div className="detail-copy">
              <p className="ch-meta fade">
                Chapter • {ch.n} · {ch.person}
              </p>
              <Title text={ch.title} className="detail-title" />
              <p className="detail-lede fade">{ch.lede}</p>
              <div className="detail-actions fade">
                <button className="pill" onClick={closeDetail}>
                  <span className="pill-in" data-t="Back to chapters">Back to chapters</span>
                </button>
                {next && (
                  <button
                    className="link"
                    onClick={() => {
                      setChapter(chapter + 1);
                      paint(TONES[next.tone].bg, 0.01);
                    }}
                  >
                    Next: {next.title} →
                  </button>
                )}
              </div>
            </div>
            <div className="detail-demo fade" key={ch.id}>
              <ChapterDemo id={ch.id} />
            </div>
          </div>
        </section>
      )}

      {/* ---------------- MENU ---------------- */}
      <nav className="menu" aria-hidden={!menu} style={{ clipPath: "circle(0% at 4% 96%)", pointerEvents: menu ? "auto" : "none" }}>
        <header className="top-bar menu-top">
          <span className="logo">
            <span className="logo-small">Executive voice proxy</span>
            <span className="display logo-big">Agent11</span>
          </span>
          <Link className="pill solid" href="/command">
            <span className="pill-in" data-t="Command center">Command center</span>
          </Link>
        </header>
        <ol>
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <button onClick={() => pickFromMenu(i)} style={{ color: TONES[c.tone].ink }}>
                <span className="menu-n">Chapter: {c.n}.</span>
                <span className="cw">
                  <span className="mi display">{c.title}</span>
                </span>
              </button>
            </li>
          ))}
        </ol>
        <div className="bottom-bar menu-bar">
          <button className="link with-icon" onClick={() => setMenu(false)}>
            <span className="x-ico">✕</span> Close
          </button>
          <span />
          <SoundButton muted={muted} onClick={toggleMute} />
        </div>
      </nav>
    </div>
  );
}
