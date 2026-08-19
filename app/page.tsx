"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import AnimatedCounter from "./components/AnimatedCounter";
import { TopBar } from "./components/TopBar";
import { Footer } from "./components/Footer";
import { CurrencyProvider } from "./components/CurrencyContext";
import { BottomNav } from "./components/BottomNav";
import { getMe, getHomeStats } from "../lib/api";
import type { MeResponse, HomeStatsResponse } from "../lib/api";

const FEATURES = [
  {
    icon: (
      <>
        <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0" />
        <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    title: "Live Alerts",
    body: "Real-time deforestation and anomaly alerts powered by Sentinel-2 satellite data.",
    href: "/dashboard",
  },
  {
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <path d="M3 9h18M9 21V9" />
      </>
    ),
    title: "GIS Dashboard",
    body: "Interactive satellite map with polygon drawing, NDVI analysis, and anomaly overlays.",
    href: "/dashboard",
  },
  {
    icon: (
      <>
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </>
    ),
    title: "NDVI Analytics",
    body: "Track vegetation health over time with pixel-accurate NDVI, NDWI, and SAR metrics.",
    href: null,
    comingSoon: true,
  },
  {
    icon: (
      <>
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </>
    ),
    title: "Team Collaboration",
    body: "Invite analysts, share region alerts, and coordinate on critical deforestation findings.",
    href: null,
    comingSoon: true,
  },
  {
    icon: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <polyline points="21 15 16 10 5 21" />
      </>
    ),
    title: "Historical Evidence",
    body: "Yearly Sentinel-2 true-color snapshots showing forest degradation over time.",
    href: null,
    comingSoon: true,
  },
  {
    icon: (
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    ),
    title: "SAR Radar",
    body: "OPERA Sentinel-1 SAR backscatter analysis detects structural change invisible to optical sensors.",
    href: null,
    comingSoon: true,
  },
];

function FeatureGrid({ loggedIn }: { loggedIn: boolean }) {
  return (
    <section className="relative z-10 px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-5xl">
        {!loggedIn && (
          <div className="mb-12 flex flex-col items-center gap-4">
            <div className="section-header">
              <span className="section-header-text">Features</span>
            </div>
            <h2 className="font-display text-center text-2xl font-bold uppercase tracking-[0.05em] text-[#f0e6c8] sm:text-3xl">
              What We Monitor
            </h2>
          </div>
        )}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const clickable = loggedIn && Boolean(feat.href);
            const inner = (
              <>
                {loggedIn && feat.comingSoon && (
                  <span className="absolute right-3 top-3 border border-[rgba(200,168,75,0.25)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[rgba(200,168,75,0.6)]">
                    Soon
                  </span>
                )}
                <div className="mb-4 flex h-10 w-10 items-center justify-center border border-[rgba(200,168,75,0.20)] bg-[rgba(200,168,75,0.06)]">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-[#c8a84b]"
                    aria-hidden="true"
                  >
                    {feat.icon}
                  </svg>
                </div>
                <h3 className="font-display mb-2 text-sm font-bold uppercase tracking-[0.08em] text-[#f0e6c8]">
                  {feat.title}
                </h3>
                <p className="font-ui text-xs leading-6 text-[#a89880]">
                  {feat.body}
                </p>
              </>
            );
            if (clickable)
              return (
                <Link
                  key={feat.title}
                  href={feat.href as string}
                  className="form-card relative border p-6 transition-transform hover:-translate-y-0.5 hover:border-[rgba(200,168,75,0.45)]"
                >
                  {inner}
                </Link>
              );
            return (
              <div key={feat.title} className="form-card relative border p-6">
                {inner}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [statsOpacity, setStatsOpacity] = useState(1);
  const [user, setUser] = useState<MeResponse | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [homeStats, setHomeStats] = useState<HomeStatsResponse | null>(null);
  const loggedIn = Boolean(user);

  useEffect(() => {
    getMe()
      .then((res) => setUser(res))
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
    getHomeStats()
      .then(setHomeStats)
      .catch(() => null);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const scrollY = window.scrollY;
      const viewH = window.innerHeight;
      setStatsOpacity(Math.max(0, 1 - scrollY / (viewH * 0.4)));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const BOT_URL = `https://wa.me/${process.env.NEXT_PUBLIC_BOT_NUMBER ?? "919999999999"}?text=register`;

  if (!authChecked)
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-[#0a0a0a]">
        <svg
          className="h-8 w-8 animate-spin text-ayakashi-gold"
          viewBox="0 0 24 24"
          fill="none"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
          />
        </svg>
      </main>
    );

  // ── Logged-in ──
  // No footer/credits here — a signed-in user is mid-session, not
  // browsing the marketing page, so the community/credits block would
  // just be clutter between the feature grid and the bottom nav.
  if (loggedIn && user)
    return (
      <CurrencyProvider>
        <div className="min-h-dvh bg-[#0a0a0a]">
          <TopBar user={user} />
          <main className="relative z-10 pb-16">
            <section className="px-4 pt-10 sm:px-6 lg:px-8">
              <div className="mx-auto w-full max-w-5xl flex flex-col gap-2">
                <h1 className="font-display text-xl font-bold uppercase tracking-[0.05em] text-[#f0e6c8] sm:text-2xl">
                  Welcome back,{" "}
                  <span className="text-[#c8a84b]">{user.displayName}</span>
                </h1>
                <p className="font-ui text-xs uppercase tracking-[0.12em] text-[rgba(200,168,75,0.40)]">
                  Here&apos;s what&apos;s happening across Satya.
                </p>
                <div className="mt-1 h-px w-24 bg-gradient-to-r from-[#c8a84b] to-transparent" />
              </div>
            </section>
            <FeatureGrid loggedIn />
          </main>
          <BottomNav />
        </div>
      </CurrencyProvider>
    );

  // ── Logged-out ──
  return (
    <main className="relative bg-[#0a0a0a]">
      {/* ambient radial glow */}
      <div className="pointer-events-none fixed left-1/2 top-1/2 h-[min(70vw,560px)] w-[min(70vw,560px)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgba(200,168,75,0.04)] blur-[140px]" />

      <section className="relative z-10 flex min-h-dvh flex-col items-center justify-between px-4 pb-16 pt-10 sm:px-6 lg:px-8">
        <div className="flex flex-1 w-full items-center justify-center">
          <div className="flex w-full max-w-3xl flex-col items-center text-center gap-6">
            <Image
              src="/brand/logo.png?v=transparent-1"
              alt="Satya"
              width={160}
              height={160}
              className="logo-filter h-auto w-24 sm:w-32 lg:w-40"
              priority
              unoptimized
            />

            <div>
              <h1 className="font-display text-4xl font-bold uppercase tracking-[0.05em] text-[#f0e6c8] sm:text-5xl lg:text-7xl">
                Satya
              </h1>
              {/* gold underline accent */}
              <div className="mx-auto mt-3 h-px w-32 bg-gradient-to-r from-transparent via-[#c8a84b] to-transparent" />
            </div>

            <p className="font-ui max-w-xl text-sm leading-7 text-[#a89880] sm:text-base">
              The satellite analytics platform for environmental monitoring.
              Live deforestation alerts, GIS dashboards, and team collaboration.
            </p>

            <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
              <Link
                href="/register"
                className="brush-btn w-52"
              >
                Get Started
              </Link>
              <a
                href="https://discord.gg/mWFsPg4Jx"
                target="_blank"
                rel="noopener noreferrer"
                className="brush-btn w-52"
              >
                Join Discord
              </a>
            </div>

            <p className="font-ui text-xs text-[rgba(200,168,75,0.40)]">
              Already have an account?{" "}
              <Link
                href="/login"
                className="text-[rgba(200,168,75,0.70)] transition-colors hover:text-[#c8a84b]"
              >
                Log in →
              </Link>
            </p>
          </div>
        </div>

        {/* Stats bar — live from /home/stats */}
        <div
          className="w-full border-t footer-bar px-4 py-5"
          style={{ opacity: statsOpacity, transition: "opacity 0.05s linear" }}
          aria-hidden={statsOpacity === 0}
        >
          <div className="mx-auto grid max-w-xl grid-cols-3 gap-3 text-center">
            {homeStats ? (
              <>
                {[
                  { value: homeStats.totalPlayers, label: "Analysts" },
                  {
                    value: homeStats.totalCardsClaimed,
                    label: "Regions Monitored",
                  },
                  { value: homeStats.totalCardsInCatalog, label: "Alerts Logged" },
                ].map(({ value, label }) => (
                  <div key={label}>
                    <h3 className="font-display text-2xl font-bold text-[#e6c96a] sm:text-3xl">
                      {value >= 1_000_000
                        ? `${(value / 1_000_000).toFixed(1)}M`
                        : value >= 1_000
                          ? `${(value / 1_000).toFixed(1)}K`
                          : value.toLocaleString("en-US")}
                    </h3>
                    <p className="font-ui mt-0.5 text-[10px] uppercase tracking-[0.18em] text-[rgba(200,168,75,0.55)]">
                      {label}
                    </p>
                  </div>
                ))}
              </>
            ) : (
              /* Fallback animated counters while loading */
              <>
                {[
                  {
                    target: 10,
                    suffix: "K+",
                    label: "Analysts",
                    duration: 1200,
                  },
                  {
                    target: 10,
                    suffix: "M+",
                    label: "Regions Monitored",
                    duration: 1400,
                  },
                  {
                    target: 500,
                    suffix: "+",
                    label: "Alerts Logged",
                    duration: 1000,
                  },
                ].map(({ target, suffix, label, duration }) => (
                  <div key={label}>
                    <h3 className="font-display text-2xl font-bold text-[#e6c96a] sm:text-3xl">
                      <AnimatedCounter
                        target={target}
                        suffix={suffix}
                        duration={duration}
                      />
                    </h3>
                    <p className="font-ui mt-0.5 text-[10px] uppercase tracking-[0.18em] text-[rgba(200,168,75,0.55)]">
                      {label}
                    </p>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </section>

      <FeatureGrid loggedIn={false} />
      <Footer />
    </main>
  );
}
