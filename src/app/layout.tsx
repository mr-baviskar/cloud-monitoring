import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import { TopBar } from "@/components/shell/top-bar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { MonitorProvider } from "@/providers/monitor-provider";
import { ThemeProvider } from "@/providers/theme-provider";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");

const TITLE = "Sentinel - Monitor your production URLs";
const DESCRIPTION =
  "A focused command center for your production endpoints: paste a URL and watch its status, latency and outages live - entirely in your browser.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: TITLE,
    template: "%s · Sentinel",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Sentinel",
    title: TITLE,
    description: DESCRIPTION,
    url: "/",
    images: [
      {
        url: "/og.jpg",
        width: 1200,
        height: 630,
        type: "image/jpeg",
        alt: "Sentinel - know the moment your product goes down.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.jpg"],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0e0f16" },
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
  ],
};

// Applied before first paint so the stored theme never flashes.
const THEME_BOOT = `(function(){try{var t=localStorage.getItem("sentinel-theme");var d=t==="light"?"light":"dark";var r=document.documentElement;r.classList.toggle("dark",d==="dark");r.style.colorScheme=d;}catch(e){}})();`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <MonitorProvider>
            <TooltipProvider delayDuration={180}>
              <div className="flex min-h-dvh flex-col">
                <TopBar />
                <main className="flex-1">{children}</main>
                <footer className="border-t border-border px-4 py-6 sm:px-6">
                  <p className="mx-auto max-w-6xl font-mono text-[0.62rem] text-muted-foreground">
                    Sentinel probes URLs from the edge and stores every check in your browser -
                    nothing is sent to a third party.
                  </p>
                </footer>
              </div>
            </TooltipProvider>
          </MonitorProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
