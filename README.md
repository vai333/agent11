# Agent11 — Personal Executive AI Voice Proxy

One channel to everyone who matters. Speak once, in English, Hindi or Hinglish, and Agent11 calls your lawyer, your CFO, your marketing head or your family in parallel, in your cloned voice. It holds the conversation, asks the follow-up, and returns one crisp answer per call to your dashboard. Built for CEOs, CFOs, surgeons and HNIs, and just as useful at home.

This is the **v0 story experience** (Next.js 15 · Three.js · GSAP): a narrated, scored introduction and chapter tour. The full app (Gemini planner, ElevenLabs + Twilio calling, Prisma/Neon) is being built next.

## Run locally
```bash
npm install
npm run dev
```

See `.env.example` for the environment variables the full app will use.

## Narration & score
- `public/audio/s*.mp3`, `ch-*.mp3`: narration clips, rendered from `src/lib/script.json`. Replace them with ElevenLabs renders (same file names) to use a cloned voice.
- `public/audio/score.mp3`, `hit.mp3`: original score and title hit, synthesized for this project.
