import "server-only";
import type { UserProfile } from "@prisma/client";

export const env = {
  gemini: () => process.env.GEMINI_API_KEY || "",
  xiKey: () => process.env.ELEVENLABS_API_KEY || "",
  agentId: (p?: UserProfile | null) => p?.agentId || process.env.ELEVENLABS_AGENT_ID || "",
  phoneId: (p?: UserProfile | null) => p?.phoneNumberId || process.env.ELEVENLABS_PHONE_NUMBER_ID || "",
  webhookSecret: () => process.env.ELEVENLABS_WEBHOOK_SECRET || "",
  voiceId: (p?: UserProfile | null) => p?.voiceId || process.env.ELEVENLABS_DEFAULT_VOICE_ID || "",
  appUrl: () => process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
};

export function isSimulation(p: UserProfile) {
  return p.simulationMode || process.env.AGENT11_SIMULATION_MODE === "true";
}

/** Which integrations are configured (never returns the secrets themselves). */
export function integrationStatus(p: UserProfile) {
  return {
    gemini: Boolean(env.gemini()),
    elevenlabs: Boolean(env.xiKey()),
    agent: Boolean(env.agentId(p)),
    phone: Boolean(env.phoneId(p)),
    webhookSecret: Boolean(env.webhookSecret()),
    simulationForcedByEnv: process.env.AGENT11_SIMULATION_MODE === "true",
    database: Boolean(process.env.DATABASE_URL),
  };
}
