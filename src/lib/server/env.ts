import "server-only";
import type { UserProfile } from "@prisma/client";

export const env = {
  gemini: () => process.env.GEMINI_API_KEY || "",
  openrouter: () => process.env.OPENROUTER_API_KEY || "",
  /** Which AI backend is configured: Google's own API wins, else Gemini through OpenRouter. */
  ai: (): "google" | "openrouter" | "" => (process.env.GEMINI_API_KEY ? "google" : process.env.OPENROUTER_API_KEY ? "openrouter" : ""),
  xiKey: () => process.env.ELEVENLABS_API_KEY || "",
  agentId: (p?: UserProfile | null) => p?.agentId || process.env.ELEVENLABS_AGENT_ID || "",
  phoneId: (p?: UserProfile | null) => p?.phoneNumberId || process.env.ELEVENLABS_PHONE_NUMBER_ID || "",
  webhookSecret: () => process.env.ELEVENLABS_WEBHOOK_SECRET || "",
  voiceId: (p?: UserProfile | null) => p?.voiceId || process.env.ELEVENLABS_DEFAULT_VOICE_ID || "",
  bolnaKey: () => process.env.BOLNA_API_KEY || "",
  bolnaAgent: () => process.env.BOLNA_AGENT_ID || "",
  bolnaFrom: () => process.env.BOLNA_FROM_NUMBER || "",
  bolnaWebhookToken: () => process.env.BOLNA_WEBHOOK_TOKEN || "",
  appUrl: () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
};

export function isSimulation(p: UserProfile) {
  return p.simulationMode || process.env.AGENT11_SIMULATION_MODE === "true";
}

/** Which integrations are configured (never returns the secrets themselves). */
export function integrationStatus(p: UserProfile) {
  return {
    gemini: Boolean(env.ai()),
    elevenlabs: Boolean(env.xiKey()),
    agent: Boolean(env.agentId(p)),
    phone: Boolean(env.phoneId(p)),
    webhookSecret: Boolean(env.webhookSecret()),
    bolnaKey: Boolean(env.bolnaKey()),
    bolnaAgent: Boolean(env.bolnaAgent()),
    simulationForcedByEnv: process.env.AGENT11_SIMULATION_MODE === "true",
    database: Boolean(process.env.DATABASE_URL),
  };
}
