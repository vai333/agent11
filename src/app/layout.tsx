import type { Metadata, Viewport } from "next";
import { Playfair, Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const display = Playfair({
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
  variable: "--font-display",
});
const sans = Inter_Tight({ subsets: ["latin"], variable: "--font-sans" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Agent11 — Your voice, in many rooms",
  description:
    "Agent11 is a private AI voice proxy for founders and executives. Speak one command; it calls your inner circle in your voice and brings back only the answers.",
};

export const viewport: Viewport = { themeColor: "#FBFAF7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
