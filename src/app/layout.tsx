import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Instrument_Sans,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

const sans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

function getSiteUrl(): string {
  const explicit = process.env.BETTER_AUTH_URL?.trim();
  if (explicit) return explicit;
  // Prefer the stable production domain for canonical/Open Graph URLs; fall
  // back to the per-deployment URL on previews before a custom domain exists.
  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (productionUrl) {
    return /^https?:\/\//.test(productionUrl)
      ? productionUrl
      : `https://${productionUrl}`;
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    return /^https?:\/\//.test(vercelUrl) ? vercelUrl : `https://${vercelUrl}`;
  }
  return "http://localhost:3000";
}

const siteDescription =
  "Relay turns messy shift changes into a clear handoff. Every open item gets acknowledged, followed up, or carried forward so the next shift starts with context, not guesswork.";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "Relay — Shift handoffs without the gaps",
    template: "%s · Relay",
  },
  description: siteDescription,
  applicationName: "Relay",
  keywords: [
    "shift handoff",
    "shift handover",
    "handoff app",
    "team operations",
    "shift log",
  ],
  openGraph: {
    type: "website",
    siteName: "Relay",
    title: "Relay — Shift handoffs without the gaps",
    description: siteDescription,
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "Relay — Shift handoffs without the gaps",
    description: siteDescription,
  },
};

export const viewport: Viewport = {
  themeColor: "#f3efe6",
  colorScheme: "light",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable}`}
    >
      <body className="min-h-dvh bg-paper font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}
