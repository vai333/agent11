import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Sample Inner Circle. Numbers are placeholders: replace them before live calls.
const contacts = [
  { name: "Abhinav Rao", role: "Legal Counsel", aliases: ["Abhinav", "my lawyer", "legal"], phoneNumber: "+919000000001", preferredLanguage: "English", toneNotes: "Precise and formal. Ask for dates, next steps and any decision needed.", contextNotes: "Handles the Mehra arbitration." },
  { name: "Meera Iyer", role: "CFO", aliases: ["Meera", "CFO", "finance"], phoneNumber: "+919000000002", preferredLanguage: "English", toneNotes: "Crisp, numbers first. Under two minutes.", contextNotes: "Owns finance and the ops post-mortems." },
  { name: "Kabir Shah", role: "Head of Marketing", aliases: ["Kabir", "marketing", "CMO"], phoneNumber: "+919000000003", preferredLanguage: "Hinglish", toneNotes: "Friendly but direct. Ask for the one main reason and the fix.", contextNotes: "Runs performance marketing and brand." },
  { name: "Sunita Tiwari", role: "Mother", aliases: ["Mummy", "Mom", "Maa"], phoneNumber: "+919000000004", preferredLanguage: "Hinglish", toneNotes: "Warm, respectful, always 'Aap'. Keep it under a minute.", contextNotes: null },
  { name: "Ramesh Tiwari", role: "Father", aliases: ["Papa", "Pita ji", "Dad"], phoneNumber: "+919000000005", preferredLanguage: "Hindi", toneNotes: "Patient and slow. Simple words, check understanding.", contextNotes: "Retired banker; likes everyday analogies." },
];

async function main() {
  await prisma.userProfile.upsert({ where: { id: "default_owner" }, update: {}, create: { id: "default_owner" } });
  for (const c of contacts) {
    const exists = await prisma.contact.findFirst({ where: { name: c.name } });
    if (!exists) await prisma.contact.create({ data: c });
  }
  console.log(`Seeded ${contacts.length} contacts`);
}

main().finally(() => prisma.$disconnect());
