# Agent11 — Executive AI Voice Proxy

One channel to everyone who matters. Speak or type once, in English, Hindi or Hinglish, and Agent11 calls your lawyer, your CFO, your marketing head or your family **in parallel**, in your cloned voice. It holds each conversation, asks the follow-up, and lands one crisp answer per call on your dashboard. Attach a document and it explains it, simply, to whoever needs it.

- `/`: narrated story experience (Three.js, GSAP, original score)
- `/command`: Command Center (voice/text/document → call plan → parallel dispatch)
- `/briefings`: live intelligence feed (Q → A, transcripts, sync, redial)
- `/contacts`: Inner Circle (people, roles, nicknames, language, etiquette)
- `/setup`: profile, modes, integration status, ElevenLabs agent blueprint

## 1. Database (Neon Postgres)
```bash
cp .env.example .env          # paste your Neon DATABASE_URL
npm install
npx prisma db push            # creates the tables
npm run db:seed               # optional: 5 sample contacts (placeholder numbers)
```

## 2. Try it in Simulation Mode (default)
```bash
npm run dev
```
Open http://localhost:3000/command, finish the 3-step onboarding, and try:
> Call Abhinav for the case update, ask the CFO about last week's outage, and have marketing explain the sales dip.

Calls are simulated (no telephony spend). Without `GEMINI_API_KEY` a rule-based planner and scripted calls are used; add the key for voice commands, PDF teaching briefs and realistic Gemini-written calls.

## 3. Live calls with ElevenLabs + Twilio (~15 min)
1. ElevenLabs → Agents → create one agent. Paste the **first message** and **system prompt** from `/setup`.
2. Analysis → Data collection: add `answer_summary`, `task_completed`, `recipient_sentiment`, `follow_up_needed` (descriptions in `/setup`).
3. Phone Numbers → import your Twilio number, copy its `phone_number_id`.
4. Post-call webhook → `${NEXT_PUBLIC_APP_URL}/api/webhooks/elevenlabs`; copy the signing secret.
5. Set `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID`, `ELEVENLABS_PHONE_NUMBER_ID`, `ELEVENLABS_WEBHOOK_SECRET`, set `AGENT11_SIMULATION_MODE="false"`, and turn Simulation off in `/setup`.
6. On localhost without a tunnel, press **Sync status** on a briefing card to pull the result from ElevenLabs.

Optional: put your cloned `voice_id` in `/setup` (enable voice override in the agent's Security tab).

## Voice
Speak in the Command box: Whisper runs **in your browser** (background worker, nothing leaves the device for transcription) and shows live captions. English uses `whisper-base` (~77 MB), Hindi uses `whisper-small` (~250 MB) to get Devanagari; each downloads once and is cached. With an AI key set, the AI transcribes the audio if the browser model isn't ready.

## Speed
`vercel.json` pins functions to Singapore (`sin1`) next to the Neon database. Lists load only what cards need; transcripts load on demand.

## Calling services
Pick one in Setup:
- **Bolna** (recommended for India, Hindi/Hinglish): set `BOLNA_API_KEY`, `BOLNA_AGENT_ID`. On a free account, verify each phone you call in the Bolna dashboard first.
- **ElevenLabs + Twilio** (your cloned voice): see "Live calls" above and `npm run connect:twilio`.

Safety: `AGENT11_LIVE_MINUTES_BUDGET` caps real call minutes; seeded placeholder numbers are never dialled.

## Access lock
Set `AGENT11_ACCESS_CODE` (production) to put the app screens and API behind a code. The landing page and provider webhooks stay public. Unset = no lock (local development).

## Narration & score
- `public/audio/s*.mp3`, `ch-*.mp3`: narration clips with per-word timings in `src/lib/timings.json`, rendered from `src/lib/script.json`.
- `public/audio/bed|riser|braam|hit.mp3`: original 100 BPM trailer score, synthesized for this project.

API keys are read only on the server and never reach the browser.
