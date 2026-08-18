import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "./components/ThemeProvider";

/**
 * Font strategy: CSS custom properties pointing to system font stacks.
 *
 * Why: next/font/google caused 10+ second delays fetching Inter and
 * Kaisei Decol from Google's CDN on every cold start.
 *
 * --font-inter   → system-ui stack (Inter is pre-installed on most modern OSes;
 *                  if absent the OS falls back to its own UI font — visually
 *                  identical at this text size and with antialiasing on)
 *
 * --font-kaisei  → Georgia / serif stack (closest system equivalent for the
 *                  decorative display headings that previously used Kaisei Decol)
 *
 * All globals.css rules that reference var(--font-inter) and var(--font-kaisei)
 * continue to work without any changes — the variable names are preserved.
 */
const FONT_STYLE = `
  :root {
    --font-inter:  system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI",
                   Roboto, "Helvetica Neue", Arial, sans-serif;
    --font-kaisei: Georgia, "Palatino Linotype", Palatino, "Book Antiqua",
                   "Times New Roman", serif;
  }
`.replace(/\s+/g, " ").trim();

export const metadata: Metadata = {
  title: {
    default: "Satya",
    template: "%s | Satya",
  },
  description:
    "Satellite environmental analytics platform. Live deforestation alerts, GIS dashboards, and team collaboration.",
  keywords: [
    "satellite analytics",
    "deforestation detection",
    "GIS dashboard",
    "NDVI",
    "Earth Engine",
    "Satya",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className="h-full antialiased">
      {/* Inline <style> injects font variables before first paint — zero
          network round-trips, zero layout shift, zero FOUT. */}
      <head>
        <style dangerouslySetInnerHTML={{ __html: FONT_STYLE }} />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
