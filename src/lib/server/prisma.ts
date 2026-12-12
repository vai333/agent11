import "server-only";
import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") g.prisma = prisma;

export async function getProfile() {
  const p = await prisma.userProfile.findUnique({ where: { id: "default_owner" } });
  return p ?? prisma.userProfile.upsert({ where: { id: "default_owner" }, update: {}, create: { id: "default_owner" } });
}
