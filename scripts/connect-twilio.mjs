// Connects a Twilio number to the Agent11 ElevenLabs agent.
// Usage: npm run connect:twilio            (uses the first number on the Twilio account)
//        npm run connect:twilio -- --number=+14155550123
// Reads TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, ELEVENLABS_API_KEY, ELEVENLABS_AGENT_ID from .env. Secrets are never printed.
import fs from "node:fs";

const env = process.env;
const need = ["TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "ELEVENLABS_API_KEY", "ELEVENLABS_AGENT_ID"].filter((k) => !env[k]);
if (need.length) {
  console.error(`Missing in .env: ${need.join(", ")}`);
  process.exit(1);
}
const sid = env.TWILIO_ACCOUNT_SID;
const mask = (n) => (n && n.length > 6 ? `${n.slice(0, 3)} ••••• ${n.slice(-3)}` : n);
const want = process.argv.find((a) => a.startsWith("--number="))?.split("=")[1];

const tw = async (path) => {
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/${path}`, {
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${env.TWILIO_AUTH_TOKEN}`).toString("base64") },
  });
  if (!r.ok) throw new Error(`Twilio ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
};
const xi = async (path, init = {}) => {
  const r = await fetch(`https://api.elevenlabs.io${path}`, {
    ...init,
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY, "Content-Type": "application/json" },
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : {};
};

const acct = await tw(".json").catch(() => null);
const { incoming_phone_numbers: numbers } = await tw("IncomingPhoneNumbers.json");
const { outgoing_caller_ids: verified } = await tw("OutgoingCallerIds.json");
console.log(`Twilio account type: ${acct?.type ?? "unknown"}`);
if (!numbers.length) {
  console.error("No phone number on this Twilio account yet. In the Twilio console, get your free trial number first (Phone Numbers → Get a trial number), then run this again.");
  process.exit(1);
}
const pick = want ? numbers.find((n) => n.phone_number === want) : numbers[0];
if (!pick) {
  console.error(`That number isn't on the account. Available: ${numbers.map((n) => mask(n.phone_number)).join(", ")}`);
  process.exit(1);
}
console.log(`Using ${mask(pick.phone_number)}`);

const existing = (await xi("/v1/convai/phone-numbers")).find?.((p) => p.phone_number === pick.phone_number);
let id = existing?.phone_number_id;
if (id) console.log("Already imported into ElevenLabs.");
else {
  const r = await xi("/v1/convai/phone-numbers", {
    method: "POST",
    body: JSON.stringify({ provider: "twilio", phone_number: pick.phone_number, label: "Agent11", sid, token: env.TWILIO_AUTH_TOKEN }),
  });
  id = r.phone_number_id;
  console.log("Imported into ElevenLabs.");
}
await xi(`/v1/convai/phone-numbers/${id}`, { method: "PATCH", body: JSON.stringify({ agent_id: env.ELEVENLABS_AGENT_ID }) });
console.log("Assigned to the Agent11 agent.");

let dotenv = fs.readFileSync(".env", "utf8");
dotenv = /^ELEVENLABS_PHONE_NUMBER_ID=/m.test(dotenv)
  ? dotenv.replace(/^ELEVENLABS_PHONE_NUMBER_ID=.*$/m, `ELEVENLABS_PHONE_NUMBER_ID="${id}"`)
  : dotenv.trimEnd() + `\nELEVENLABS_PHONE_NUMBER_ID="${id}"\n`;
fs.writeFileSync(".env", dotenv);
console.log("Saved ELEVENLABS_PHONE_NUMBER_ID to .env.");

if (acct?.type === "Trial") {
  console.log("\nTrial account: Twilio can only call numbers you have verified.");
  console.log(`Verified phones: ${verified.length ? verified.map((v) => mask(v.phone_number)).join(", ") : "none yet (add one under Phone Numbers → Verified Caller IDs)"}`);
  console.log("Calls also start with a short Twilio trial message. Upgrade the account to remove both limits.");
}
