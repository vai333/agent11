import type { Metadata, Viewport } from "next";
import { Playfair, Inter, Inter_Tight, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const display = Playfair({
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
  variable: "--font-display",
});
const sans = Inter_Tight({ subsets: ["latin"], variable: "--font-sans" });
const ui = Inter({ subsets: ["latin"], variable: "--font-ui" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "Agent11 — One voice. Every room.",
  description:
    "Agent11 is an executive AI voice proxy. Speak once and it calls your lawyer, your CFO, your team or your family in parallel, in your voice, and brings back only the answers.",
};

export const viewport: Viewport = { themeColor: "#FBFAF7" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${ui.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
