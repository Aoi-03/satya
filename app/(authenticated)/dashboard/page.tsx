"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState, useCallback } from "react";

// ─── Types ────────────────────────────────────────────────────────────────────

interface GeoJsonGeometry {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  coordinates: any;
}

interface Alert {
  region_id: string;
  region_name: string;
  state: string;
  geojson: GeoJsonGeometry;
  centroid: string;
  latest_log_id: string;
  latest_alert_time: string;
  ndvi_score: number | null;
  ndvi_delta: number | null;
  ndwi_score: number | null;
  ndwi_delta: number | null;
  sar_delta_db: number | null;
  alert_severity: string;
  flags: string[] | null;
  total_anomaly_count: number;
  deforestation_detected?: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  raw_bands?: any;
}

interface SeveritySummary { critical: number; medium: number; low: number; none: number; }

interface AlertsResponse {
  success: boolean;
  severity_summary: SeveritySummary;
  alerts: Alert[];
}

interface AnalysisIndices {
  ndvi: { t1: { value: number }; t2: { value: number }; delta: number };
  ndwi: { t1: { value: number }; t2: { value: number }; delta: number };
  sar:  { t1_db: number; t2_db: number; delta_db: number };
}

interface AnalysisResult {
  anomalyDetected: boolean;
  alertSeverity: string;
  flags: string[];
  indices: AnalysisIndices;
  anomalyTilesUrl?: string;
  historicalThumbnails?: { year: number; url: string | null }[];
}

interface ProcessResponse {
  success: boolean;
  log_id: string;
  band_source: "gee" | "manual" | "fallback";
  gee_dates?: { t1Start?: string; t1End?: string; t2Start?: string; t2End?: string; gee_error?: string };
  region: { id: string; region_name: string; state: string; geojson: GeoJsonGeometry };
  analysis: AnalysisResult;
}

interface DrawnRegion {
  bbox: { minLng: number; minLat: number; maxLng: number; maxLat: number };
  geojson: GeoJsonGeometry;
}

// ─── Constants ────────────────────────────────────────────────────────────────

// Backend runs on port 4000 (set in backend/.env PORT=4000)
const API_BASE      = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
const ALERTS_URL    = `${API_BASE}/api/alerts/active`;
const REGIONS_URL   = `${API_BASE}/api/regions`;
const ANALYTICS_URL = `${API_BASE}/api/analytics/process`;

const SATELLITE_STYLE = {
  version: 8 as const,
  glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
  sources: {
    "esri-satellite": {
      type: "raster" as const,
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
      tileSize: 256,
      attribution: "Tiles © Esri",
      maxzoom: 19,
    },
    "osm-labels": {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
      maxzoom: 19,
    },
  },
  layers: [
    { id: "satellite-layer", type: "raster" as const, source: "esri-satellite", paint: { "raster-opacity": 1 as const } },
    { id: "labels-layer",    type: "raster" as const, source: "osm-labels",    paint: { "raster-opacity": 0.22 as const } },
  ],
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sevColour(sev: string): string {
  switch (sev?.toLowerCase()) {
    case "critical": return "#ff2d2d";
    case "medium":   return "#ff8800";
    case "low":      return "#4ade80";
    default:         return "#aaaaaa";
  }
}

function sevLabel(sev: string): string {
  switch (sev?.toLowerCase()) {
    case "critical": return "Critical";
    case "medium":   return "Moderate";
    case "low":      return "Healthy";
    default:         return sev ?? "Unknown";
  }
}

function fmt(n: number | null | undefined, d = 4): string {
  return n == null ? "—" : n.toFixed(d);
}

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-US", {
      month: "short", day: "numeric", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  } catch { return iso; }
}

function bboxFromGeojson(geom: GeoJsonGeometry) {
  let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
  const walk = (c: unknown) => {
    if (!Array.isArray(c)) return;
    if (c.length === 2 && typeof c[0] === "number") {
      minLng = Math.min(minLng, c[0]); maxLng = Math.max(maxLng, c[0]);
      minLat = Math.min(minLat, c[1]); maxLat = Math.max(maxLat, c[1]);
    } else c.forEach(walk);
  };
  walk(geom.coordinates);
  return { minLng, minLat, maxLng, maxLat };
}

function pct(n: number | null | undefined): string {
  if (n == null) return "—";
  return `${(Math.abs(n) * 100).toFixed(1)}%`;
}

// ─── GEE Loading Overlay ──────────────────────────────────────────────────────
// Full-screen pulse overlay shown while Earth Engine processes the polygon.

function GeeLoadingOverlay({ stage }: { stage: string }) {
  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-5 text-center">
        {/* Pulsing satellite rings */}
        <div className="relative flex h-20 w-20 items-center justify-center">
          <span className="absolute h-20 w-20 animate-ping rounded-full bg-red-500/20" />
          <span className="absolute h-14 w-14 animate-ping rounded-full bg-red-500/30 [animation-delay:0.3s]" />
          <span className="relative flex h-10 w-10 items-center justify-center rounded-full border border-red-500/60 bg-red-500/15">
            {/* Satellite icon */}
            <svg viewBox="0 0 24 24" fill="none" stroke="#ff4444" strokeWidth="1.5" className="h-5 w-5">
              <circle cx="12" cy="12" r="3" />
              <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0" />
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
            </svg>
          </span>
        </div>
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-white">
            Earth Engine Processing
          </p>
          <p className="mt-1.5 text-xs text-white/50">{stage}</p>
        </div>
        {/* Progress dots */}
        <div className="flex gap-1.5">
          {[0, 1, 2].map(i => (
            <span
              key={i}
              className="h-1.5 w-1.5 animate-bounce rounded-full bg-red-400"
              style={{ animationDelay: `${i * 0.15}s` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ─── Analyze Button ───────────────────────────────────────────────────────────
// Floating pill that appears after the user draws a polygon.
// No form — click once to immediately trigger analysis.

interface AnalyzeButtonProps {
  drawn: DrawnRegion;
  onAnalyze: () => void;
  onCancel: () => void;
}

function AnalyzeButton({ drawn, onAnalyze, onCancel }: AnalyzeButtonProps) {
  const { bbox } = drawn;
  return (
    <div className="absolute left-1/2 top-24 z-30 -translate-x-1/2">
      <div className="flex flex-col items-center gap-2">
        {/* Coords pill */}
        <div className="rounded-full border border-white/15 bg-[rgba(8,8,8,0.90)] px-4 py-1.5 backdrop-blur-md">
          <p className="font-mono text-[10px] text-white/40">
            ({bbox.minLng.toFixed(3)}°,{bbox.minLat.toFixed(3)}°) → ({bbox.maxLng.toFixed(3)}°,{bbox.maxLat.toFixed(3)}°)
          </p>
        </div>
        {/* Action row */}
        <div className="flex items-center gap-2">
          {/* Primary — Analyze */}
          <button
            onClick={onAnalyze}
            className="flex items-center gap-2.5 rounded-full border border-red-500/50 bg-red-500/15 px-5 py-2.5 text-[11px] font-bold uppercase tracking-[0.18em] text-red-400 shadow-lg shadow-red-900/30 backdrop-blur-md transition hover:border-red-400/70 hover:bg-red-500/25 hover:text-red-300 hover:shadow-red-700/40"
          >
            {/* satellite icon */}
            <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <circle cx="12" cy="12" r="3" />
              <path d="M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0" />
              <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
            </svg>
            Analyze Selected Area
          </button>
          {/* Cancel */}
          <button
            onClick={onCancel}
            className="rounded-full border border-white/15 bg-[rgba(8,8,8,0.85)] px-3.5 py-2.5 text-[11px] font-semibold text-white/40 backdrop-blur-md transition hover:border-white/25 hover:text-white/65"
          >
            ✕
          </button>
        </div>
        <p className="text-[9px] text-white/25">
          GEE fetches real Sentinel-2 + OPERA SAR data for this polygon
        </p>
      </div>
    </div>
  );
}

// ─── Metrics Card ─────────────────────────────────────────────────────────────
// Floating card shown after analysis completes.
// Displays NDVI drop %, NDWI moisture %, SAR Δ dB with colour-coded values.

interface MetricsCardProps {
  result: ProcessResponse;
  onClose: () => void;
}

function MetricsCard({ result, onClose }: MetricsCardProps) {
  const { analysis, region, gee_dates, band_source } = result;
  const col   = sevColour(analysis.alertSeverity);
  const ndvi  = analysis.indices.ndvi;
  const ndwi  = analysis.indices.ndwi;
  const sar   = analysis.indices.sar;

  // NDVI drop as positive % (delta is negative when vegetation lost)
  const ndviDropPct  = ndvi.delta < 0 ? pct(Math.abs(ndvi.delta)) : pct(ndvi.delta);
  // NDWI moisture % — T2 value normalised to 0-100 range (-1..1 → 0..100)
  const ndwiMoisturePct = ndwi.t2.value != null
    ? `${(((ndwi.t2.value + 1) / 2) * 100).toFixed(1)}%`
    : "—";

  return (
    <div
      className="absolute bottom-20 right-4 z-30 w-80 overflow-hidden rounded-xl border shadow-2xl backdrop-blur-md"
      style={{ borderColor: `${col}55`, background: "rgba(6,6,6,0.96)" }}
    >
      {/* ── Title bar ── */}
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{ background: `linear-gradient(90deg, ${col}18 0%, transparent 100%)`, borderBottom: "1px solid rgba(255,255,255,0.07)" }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2 w-2 shrink-0 rounded-full"
              style={{ background: col, boxShadow: `0 0 8px 2px ${col}66` }}
            />
            <p className="truncate text-sm font-bold text-white">{region.region_name}</p>
          </div>
          <p className="mt-0.5 text-[10px] text-white/40">{region.state}</p>
        </div>
        <div className="ml-3 flex shrink-0 items-center gap-2">
          <span
            className="rounded-full px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-widest"
            style={{ background: `${col}22`, color: col, border: `1px solid ${col}44` }}
          >
            {sevLabel(analysis.alertSeverity)}
          </span>
          <button
            onClick={onClose}
            className="text-base leading-none text-white/30 transition hover:text-white/70"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      </div>

      {/* ── Three big metrics ── */}
      <div className="grid grid-cols-3 divide-x divide-white/8 border-b border-white/8">
        {[
          {
            label: "NDVI Drop",
            value: ndviDropPct,
            sub: `T1 ${fmt(ndvi.t1.value, 3)} → T2 ${fmt(ndvi.t2.value, 3)}`,
            accent: ndvi.delta < -0.15 ? "#ff2d2d" : ndvi.delta < -0.05 ? "#ff8800" : "#4ade80",
          },
          {
            label: "NDWI Moisture",
            value: ndwiMoisturePct,
            sub: `delta ${fmt(ndwi.delta, 3)}`,
            accent: ndwi.delta < -0.20 ? "#ff2d2d" : ndwi.delta < -0.08 ? "#ff8800" : "#60a5fa",
          },
          {
            label: "SAR Δ dB",
            value: fmt(sar.delta_db, 2),
            sub: `T1 ${fmt(sar.t1_db, 1)} dB`,
            accent: sar.delta_db < -3 ? "#ff2d2d" : sar.delta_db < -1 ? "#ff8800" : "#4ade80",
          },
        ].map(({ label, value, sub, accent }) => (
          <div key={label} className="flex flex-col items-center gap-0.5 px-2 py-3 text-center">
            <p className="text-[8px] font-semibold uppercase tracking-widest text-white/35">{label}</p>
            <p className="text-lg font-bold tabular-nums leading-none" style={{ color: accent }}>{value}</p>
            <p className="text-[8px] text-white/25">{sub}</p>
          </div>
        ))}
      </div>

      {/* ── Flags ── */}
      {analysis.flags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-4 py-2.5 border-b border-white/8">
          {analysis.flags.map(f => (
            <span
              key={f}
              className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[9px] font-semibold text-red-400"
            >
              {f}
            </span>
          ))}
        </div>
      )}

      {/* ── Historical Thumbnails ── */}
      {analysis.historicalThumbnails && analysis.historicalThumbnails.length > 0 && (
        <div className="flex gap-2 overflow-x-auto px-4 py-2 border-b border-white/8 snap-x">
          {analysis.historicalThumbnails.map((thumb) => (
            <div key={thumb.year} className="flex flex-col gap-1 shrink-0 snap-center w-16">
              <div className="relative aspect-square w-full overflow-hidden rounded border border-white/10 bg-white/5">
                {thumb.url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={thumb.url} alt={`${thumb.year}`} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[8px] text-white/30">N/A</div>
                )}
              </div>
              <p className="text-center text-[8px] font-bold text-white/50">{thumb.year}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Footer ── */}
      <div className="flex flex-col gap-1 px-4 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {band_source === "gee" && (
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-400">
                GEE ✓
              </span>
            )}
            {band_source === "fallback" && (
              <span className="rounded bg-yellow-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-yellow-400">
                ⚠ GEE unavailable — baseline estimate
              </span>
            )}
            {analysis.anomalyDetected && (
              <span className="text-[9px] font-bold text-red-400">⚠ Anomaly Detected</span>
            )}
          </div>
          {gee_dates && !gee_dates.gee_error && gee_dates.t2Start && (
            <p className="text-[8px] text-white/20">
              {gee_dates.t2Start} → {gee_dates.t2End}
            </p>
          )}
        </div>
        {band_source === "fallback" && gee_dates?.gee_error && (
          <p className="text-[8px] text-yellow-400/50 leading-relaxed">
            Fix: grant <code className="text-yellow-400/70">roles/serviceusage.serviceUsageConsumer</code> to the GEE service account in Google Cloud IAM.
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Evidence Panel ───────────────────────────────────────────────────────────

function EvidencePanel({ alert, onClose }: { alert: Alert; onClose: () => void }) {
  const [tab, setTab] = useState<"compare" | "history" | "metrics">("compare");
  const col = sevColour(alert.alert_severity);

  return (
    <div
      className="absolute bottom-20 right-4 z-30 flex w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border bg-[rgba(6,6,6,0.96)] shadow-2xl backdrop-blur-md"
      style={{ borderColor: `${col}44` }}
    >
      <div className="flex items-center justify-between border-b border-white/8 bg-white/2 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-white">{alert.region_name}</p>
          <p className="text-[10px] text-white/40">{alert.state} · Historical Evidence</p>
        </div>
        <div className="ml-2 flex shrink-0 items-center gap-2">
          <span className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest"
                style={{ background: `${col}20`, color: col, border: `1px solid ${col}44` }}>
            {alert.alert_severity}
          </span>
          <button onClick={onClose} className="text-lg leading-none text-white/30 transition hover:text-white/70">✕</button>
        </div>
      </div>

      <div className="flex border-b border-white/8">
        {(["compare", "history", "metrics"] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={["flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest transition",
              tab === t ? "border-b-2 text-white" : "text-white/35 hover:text-white/60"].join(" ")}
            style={tab === t ? { borderColor: col } : {}}>
            {t === "compare" ? "Before / After" : t === "history" ? "History" : "Metrics"}
          </button>
        ))}
      </div>

      <div className="p-4">
        {tab === "history" && (
          <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
            {Array.isArray(alert.raw_bands?.gee_extras?.historicalThumbnails) ? (
              alert.raw_bands.gee_extras.historicalThumbnails.map((thumb: { year: number; url: string | null }) => (
                <div key={thumb.year} className="flex flex-col gap-1.5 shrink-0 snap-center w-48">
                  <div className="relative aspect-square w-full overflow-hidden rounded border border-white/10 bg-white/5">
                    {thumb.url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={thumb.url} alt={`Satellite ${thumb.year}`} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[10px] text-white/30">
                        No Data
                      </div>
                    )}
                  </div>
                  <p className="text-center text-[10px] font-bold tracking-widest text-white/60">{thumb.year}</p>
                </div>
              ))
            ) : (
              <div className="w-full py-6 text-center text-xs text-white/40">
                No historical thumbnails available.
              </div>
            )}
          </div>
        )}
        {tab === "compare" && (
          <div className="grid grid-cols-2 gap-3">
            {(["T1 · Past Year", "T2 · Current"] as const).map((label, i) => {
              const thumbs = alert.raw_bands?.gee_extras?.historicalThumbnails;
              let thumbUrl = null;
              if (Array.isArray(thumbs) && thumbs.length >= 2) {
                // thumbs are sorted by year descending. [0] is current, [1] is 1 year ago
                thumbUrl = i === 0 ? thumbs[1]?.url : thumbs[0]?.url;
              }

              return (
              <div key={label} className="flex flex-col gap-2">
                <p className="text-center text-[9px] font-bold uppercase tracking-widest text-white/40">{label}</p>
                <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded border border-white/10 bg-white/3"
                     style={i === 1 && alert.alert_severity === "critical" ? { borderColor: `${col}55` } : {}}>
                  
                  {thumbUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={thumbUrl} alt={label} className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full opacity-10" xmlns="http://www.w3.org/2000/svg">
                      <rect width="100" height="100" fill="#1a3a1a" />
                      {Array.from({ length: 8 }).map((_, r) =>
                        Array.from({ length: 8 }).map((_, c) => (
                          <rect key={`${r}-${c}`} x={c * 12.5} y={r * 12.5} width={12} height={12}
                            fill={`hsl(${120 - (i === 1 ? 60 : 0)},${30 + ((r + c) % 3) * 15}%,${15 + ((r * c) % 4) * 5}%)`}
                            opacity={0.6 + ((r + c) % 4) * 0.1} />
                        ))
                      )}
                    </svg>
                  )}
                  {i === 1 && <div className="absolute inset-0 opacity-20"
                    style={{ background: `radial-gradient(circle, ${col}88 0%, transparent 70%)` }} />}
                  <div className="relative z-10 flex flex-col items-center gap-1 text-center">
                    <p className="text-[9px] text-white/50 bg-black/40 px-1.5 py-0.5 rounded backdrop-blur-sm">Sentinel-2</p>
                    <p className="text-[8px] text-white/40 bg-black/40 px-1.5 py-0.5 rounded backdrop-blur-sm">
                      {i === 0
                        ? new Date(new Date(alert.latest_alert_time).getTime() - 365 * 86400e3)
                            .toLocaleDateString("en-US", { month: "short", year: "numeric" })
                        : new Date(alert.latest_alert_time)
                            .toLocaleDateString("en-US", { month: "short", year: "numeric" })}
                    </p>
                  </div>
                </div>
                <div className="rounded border border-white/8 bg-white/3 px-2 py-1.5 text-center">
                  <p className="text-[8px] uppercase tracking-widest text-white/35">NDVI</p>
                  <p className="text-sm font-bold tabular-nums" style={{ color: i === 0 ? "#4ade80" : col }}>
                    {i === 0 ? fmt((alert.ndvi_score ?? 0) - (alert.ndvi_delta ?? 0), 4) : fmt(alert.ndvi_score, 4)}
                  </p>
                </div>
              </div>
              );
            })}
            <div className="col-span-2 flex items-center justify-center gap-4 rounded border border-white/8 bg-white/3 px-3 py-2.5">
              {[
                { label: "NDVI Drop", value: fmt(alert.ndvi_delta, 4) },
                { label: "SAR Δ dB",  value: fmt(alert.sar_delta_db, 2) },
                { label: "Events",    value: String(alert.total_anomaly_count) },
              ].map(({ label, value }, idx) => (
                <div key={label} className="flex items-center gap-4">
                  {idx > 0 && <div className="h-8 w-px bg-white/10" />}
                  <div className="text-center">
                    <p className="text-[8px] uppercase tracking-widest text-white/35">{label}</p>
                    <p className="text-base font-bold tabular-nums" style={{ color: idx < 2 ? col : "rgba(255,255,255,0.65)" }}>{value}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === "metrics" && (
          <div className="grid grid-cols-2 gap-2.5">
            {[
              { label: "NDVI Score (T2)", value: fmt(alert.ndvi_score, 4),   accent: col },
              { label: "NDVI Drop",       value: fmt(alert.ndvi_delta, 4),   accent: col },
              { label: "NDWI Score",      value: fmt(alert.ndwi_score, 4) },
              { label: "NDWI Δ",          value: fmt(alert.ndwi_delta, 4) },
              { label: "SAR Δ (dB)",      value: fmt(alert.sar_delta_db, 2), accent: col },
              { label: "Anomaly Events",  value: String(alert.total_anomaly_count ?? "—"), accent: "#ff8800" },
            ].map(({ label, value, accent }) => (
              <div key={label} className="rounded border border-white/8 bg-white/3 px-3 py-2">
                <p className="text-[8px] uppercase tracking-widest text-white/35">{label}</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums"
                   style={{ color: accent ?? "rgba(255,255,255,0.75)" }}>{value}</p>
              </div>
            ))}
            {Array.isArray(alert.flags) && alert.flags.length > 0 && (
              <div className="col-span-2 rounded border border-white/8 bg-white/3 px-3 py-2">
                <p className="mb-1.5 text-[8px] uppercase tracking-widest text-white/35">Detection Flags</p>
                <div className="flex flex-wrap gap-1.5">
                  {alert.flags.map(f => (
                    <span key={f} className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[9px] font-semibold text-red-400">{f}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="col-span-2 border-t border-white/8 pt-2 text-[10px] text-white/30">
              Last detected: {fmtTime(alert.latest_alert_time)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────

export default function Dashboard() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef     = useRef<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const drawRef    = useRef<any>(null);
  const mapInitRef = useRef(false);

  const [alerts,   setAlerts]   = useState<Alert[]>([]);
  const [summary,  setSummary]  = useState<SeveritySummary | null>(null);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState("");
  const [mapReady, setMapReady] = useState(false);

  // Draw state
  const [drawnRegion,   setDrawnRegion]   = useState<DrawnRegion | null>(null);
  const [drawMode,      setDrawMode]      = useState(false);

  // Analysis state
  const [analyzing,     setAnalyzing]     = useState(false);
  const [analyzeStage,  setAnalyzeStage]  = useState("");
  const [analyzeError,  setAnalyzeError]  = useState("");

  // Result polygon — drawn ONLY after analysis returns
  const [resultPolygon, setResultPolygon] = useState<{ geojson: GeoJsonGeometry; severity: string; tileUrl?: string } | null>(null);
  const [metricsResult, setMetricsResult] = useState<ProcessResponse | null>(null);

  // Evidence panel (existing alerts)
  const [evidenceAlert, setEvidenceAlert] = useState<Alert | null>(null);

  // ── Fetch existing alerts ──────────────────────────────────────────────────
  const fetchAlerts = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const res  = await fetch(ALERTS_URL, { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: AlertsResponse = await res.json();
      if (!json.success) throw new Error("API returned success:false");
      setAlerts(json.alerts.map(a => ({
        ...a,
        deforestation_detected:
          a.alert_severity?.toLowerCase() === "critical" ||
          (Array.isArray(a.flags) && a.flags.some(f => f.toLowerCase().includes("deforest"))),
      })));
      setSummary(json.severity_summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to fetch alerts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAlerts(); }, [fetchAlerts]);

  // ── Initialise MapLibre + native polygon draw ────────────────────────────
  // We implement drawing directly via MapLibre mouse events instead of using
  // @mapbox/mapbox-gl-draw, which is incompatible with MapLibre GL v6
  // (the plugin intercepts Mapbox-internal events that no longer exist).
  //
  // Draw flow:
  //   Click       → add vertex to ring, draw preview line + vertex dots
  //   Mousemove   → update rubber-band line from last vertex to cursor
  //   Double-click → close the polygon, emit draw.create equivalent
  //   Escape/Cancel → discard all vertices
  useEffect(() => {
    if (!mapContainerRef.current || mapInitRef.current) return;
    mapInitRef.current = true;
    let cancelled = false;

    import("maplibre-gl").then((maplibre) => {
      if (cancelled || !mapContainerRef.current) return;

      const map = new maplibre.Map({
        container: mapContainerRef.current,
        style: SATELLITE_STYLE,
        center: [78.9629, 20.5937],
        zoom: 4.5, minZoom: 2, maxZoom: 18,
        attributionControl: false,
        trackResize: true,
      });

      map.addControl(new maplibre.NavigationControl({ showCompass: true }), "top-right");
      map.addControl(new maplibre.ScaleControl({ unit: "metric" }), "bottom-left");

      // ── Draw state (lives inside this closure, not React state) ──────────
      let isDrawing   = false;
      let ring: [number, number][] = [];   // collected vertices [[lng,lat],...]

      function _buildDrawRef() {
        // Only called from inside map.on("load") — map + preview layers are ready
        drawRef.current = {
          start: () => {
            isDrawing = true;
            ring      = [];
            map.dragPan.disable();
            map.getCanvas().style.cursor = "crosshair";
            setDrawMode(true);
            _syncPreview();
          },
          cancel: () => {
            isDrawing = false;
            ring      = [];
            map.dragPan.enable();
            map.getCanvas().style.cursor = "";
            setDrawMode(false);
            _syncPreview();
          },
        };
      }

      // ── Preview sources/layers (added once after map loads) ──────────────
      function _initPreviewLayers() {
        map.addSource("draw-preview", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        // Dashed rubber-band line + closed fill
        map.addLayer({
          id: "draw-line", type: "line", source: "draw-preview",
          filter: ["==", "$type", "LineString"],
          paint: { "line-color": "#ff2d2d", "line-width": 2, "line-dasharray": [3, 2] },
        });
        map.addLayer({
          id: "draw-fill", type: "fill", source: "draw-preview",
          filter: ["==", "$type", "Polygon"],
          paint: { "fill-color": "#ff2d2d", "fill-opacity": 0.08 },
        });
        map.addLayer({
          id: "draw-outline", type: "line", source: "draw-preview",
          filter: ["==", "$type", "Polygon"],
          paint: { "line-color": "#ff2d2d", "line-width": 2 },
        });
        // Vertex dots
        map.addSource("draw-vertices", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map.addLayer({
          id: "draw-dots", type: "circle", source: "draw-vertices",
          paint: { "circle-radius": 5, "circle-color": "#ff2d2d", "circle-stroke-width": 1.5, "circle-stroke-color": "#fff" },
        });
      }

      // Update preview sources with current ring + cursor position
      let _cursor: [number, number] | null = null;
      function _syncPreview(cursor?: [number, number]) {
        if (cursor) _cursor = cursor;
        const src  = map.getSource("draw-preview") as { setData: (d: unknown) => void } | undefined;
        const vsrc = map.getSource("draw-vertices") as { setData: (d: unknown) => void } | undefined;
        if (!src || !vsrc) return;

        const features: GeoJSON.Feature[] = [];

        if (!isDrawing || ring.length === 0) {
          src.setData({ type: "FeatureCollection", features: [] });
          vsrc.setData({ type: "FeatureCollection", features: [] });
          return;
        }

        const cur = _cursor ?? ring[ring.length - 1];

        if (ring.length === 1) {
          // Single vertex — just show a line to cursor
          features.push({
            type: "Feature", properties: {},
            geometry: { type: "LineString", coordinates: [ring[0], cur] },
          });
        } else {
          // Show closed polygon preview
          features.push({
            type: "Feature", properties: {},
            geometry: { type: "Polygon", coordinates: [[...ring, cur, ring[0]]] },
          });
        }

        src.setData({ type: "FeatureCollection", features });
        vsrc.setData({
          type: "FeatureCollection",
          features: ring.map(pt => ({
            type: "Feature", properties: {},
            geometry: { type: "Point", coordinates: pt },
          })),
        });
      }

      // ── Map event handlers ───────────────────────────────────────────────
      // We attach to the canvas DOM element directly for click/dblclick so
      // that MapLibre's internal event pipeline (which can suppress events
      // when dragPan is disabled) does not swallow them.
      const canvas = map.getCanvas();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      function _onCanvasClick(e: MouseEvent) {
        if (!isDrawing) return;
        // Convert pixel coords → geographic coords using MapLibre's unproject
        const rect = canvas.getBoundingClientRect();
        const x    = e.clientX - rect.left;
        const y    = e.clientY - rect.top;
        const lngLat = map.unproject([x, y]);
        ring.push([lngLat.lng, lngLat.lat]);
        _syncPreview([lngLat.lng, lngLat.lat]);
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      function _onCanvasMouseMove(e: MouseEvent) {
        if (!isDrawing || ring.length === 0) return;
        const rect = canvas.getBoundingClientRect();
        const lngLat = map.unproject([e.clientX - rect.left, e.clientY - rect.top]);
        _syncPreview([lngLat.lng, lngLat.lat]);
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      function _onCanvasDblClick(e: MouseEvent) {
        if (!isDrawing) return;
        e.preventDefault();
        e.stopPropagation();

        // Remove the last 2 points added by the 2 single-click events that
        // fire before dblclick, so we don't get phantom duplicate vertices.
        if (ring.length > 2) ring.splice(-2, 2);

        if (ring.length < 3) return; // need at least 3 to form a polygon

        const closedRing = [...ring, ring[0]];
        const geom: GeoJsonGeometry = {
          type: "Polygon",
          coordinates: [closedRing],
        };

        isDrawing = false;
        ring      = [];
        _cursor   = null;
        map.dragPan.enable();
        canvas.style.cursor = "";
        setDrawMode(false);
        _syncPreview();

        setDrawnRegion({ bbox: bboxFromGeojson(geom), geojson: geom });
        setAnalyzeError("");
      }

      function _onKeyDown(e: KeyboardEvent) {
        if (e.key === "Escape" && isDrawing) {
          drawRef.current?.cancel();
        }
      }

      // Attach to canvas DOM directly — bypasses MapLibre's event filter
      canvas.addEventListener("click",     _onCanvasClick);
      canvas.addEventListener("mousemove", _onCanvasMouseMove);
      canvas.addEventListener("dblclick",  _onCanvasDblClick);
      window.addEventListener("keydown",   _onKeyDown);

      map.on("load", () => {
        if (cancelled) return;
        _initPreviewLayers();
        _buildDrawRef();       // ← draw ref set here, after map + layers are ready
        mapRef.current = map;
        setMapReady(true);
      });
      map.on("error", (e: unknown) => { console.warn("[MapLibre]", e); });
    });

    return () => {
      cancelled = true;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      drawRef.current = null;
      mapInitRef.current = false;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Render existing alert layers ──────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    ["alert-glow", "alert-fill", "alert-stroke"].forEach(id => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    if (map.getSource("alerts")) map.removeSource("alerts");

    const features = alerts
      .filter(a => a.geojson?.type && a.geojson?.coordinates)
      .map(a => {
        // MapLibre requires properties to be flat. Nested objects like raw_bands/geojson cause crashes.
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { geojson, raw_bands, flags, ...flatProps } = a;
        return {
          type: "Feature" as const,
          properties: { ...flatProps, colour: sevColour(a.alert_severity) },
          geometry: a.geojson,
        };
      });

    if (!features.length) return;

    map.addSource("alerts", { type: "geojson", data: { type: "FeatureCollection", features } });
    map.addLayer({ id: "alert-glow",   type: "line", source: "alerts",
      paint: { "line-color": ["get", "colour"], "line-width": 14, "line-opacity": 0.12, "line-blur": 10 } });
    map.addLayer({ id: "alert-fill",   type: "fill", source: "alerts",
      paint: { "fill-color": ["get", "colour"], "fill-opacity": 0.08 } });
    map.addLayer({ id: "alert-stroke", type: "line", source: "alerts",
      paint: { "line-color": ["get", "colour"], "line-width": 3, "line-opacity": 1 } });

    map.on("click", "alert-fill", (e: { features?: { properties: unknown }[]; stopPropagation?: () => void }) => {
      e.stopPropagation?.();
      if (!e.features?.length) return;
      const props = e.features[0].properties as { region_id: string };
      const originalAlert = alerts.find(a => a.region_id === props.region_id);
      setEvidenceAlert((originalAlert || e.features[0].properties) as Alert);
    });
    map.on("mouseenter", "alert-fill", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "alert-fill", () => { map.getCanvas().style.cursor = ""; });

    import("maplibre-gl").then(({ LngLatBounds }) => {
      if (!mapRef.current) return;
      const bounds = new LngLatBounds();
      features.forEach(f => {
        const walk = (c: unknown) => {
          if (!Array.isArray(c)) return;
          if (c.length === 2 && typeof c[0] === "number") bounds.extend(c as [number, number]);
          else c.forEach(walk);
        };
        walk(f.geometry.coordinates);
      });
      if (!bounds.isEmpty()) {
        mapRef.current.fitBounds(bounds, { padding: 100, duration: 1200, maxZoom: 10 });
      }
    });
  }, [mapReady, alerts]);

  // ── Render result polygon after analysis ──────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    ["result-glow", "result-fill", "result-stroke", "anomaly-raster"].forEach(id => {
      if (map.getLayer(id)) map.removeLayer(id);
    });
    ["result", "anomaly-tiles"].forEach(id => {
      if (map.getSource(id)) map.removeSource(id);
    });
    if (!resultPolygon) return;

    // ── Blue boundary for the selected/drawn area ─────────────────────────
    // Distinct from red anomaly overlays — blue = "this is your selection"
    const boundaryCol = "#3b82f6"; // blue
    map.addSource("result", {
      type: "geojson",
      data: { type: "Feature", properties: {}, geometry: resultPolygon.geojson },
    });
    // Glow
    map.addLayer({ id: "result-glow",   type: "line", source: "result",
      paint: { "line-color": boundaryCol, "line-width": 14, "line-opacity": 0.15, "line-blur": 10 } });
    // Transparent fill so satellite is visible
    map.addLayer({ id: "result-fill",   type: "fill", source: "result",
      paint: { "fill-color": boundaryCol, "fill-opacity": 0.06 } });
    // Crisp 2px blue border
    map.addLayer({ id: "result-stroke", type: "line", source: "result",
      paint: { "line-color": boundaryCol, "line-width": 2.5, "line-opacity": 0.9, "line-dasharray": [4, 2] } });

    // ── GEE anomaly raster overlay (irregular red pixel mask from GEE) ────
    // Rendered ON TOP of the blue boundary. This is the real per-pixel
    // deforestation mask returned by _generateAnomalyMapId() in geeService.js.
    // It shows the exact irregular shapes of forest loss — not a square box.
    if (resultPolygon.tileUrl) {
      map.addSource("anomaly-tiles", {
        type: "raster",
        tiles: [resultPolygon.tileUrl],
        tileSize: 256,
        attribution: "GEE Anomaly Mask",
      });
      map.addLayer({
        id: "anomaly-raster",
        type: "raster",
        source: "anomaly-tiles",
        paint: {
          "raster-opacity": 0.85,
          // Blend mode — multiply makes black=transparent so only red pixels show
          "raster-resampling": "nearest",
        },
      });
    }

    import("maplibre-gl").then(({ LngLatBounds }) => {
      if (!mapRef.current) return;
      const bounds = new LngLatBounds();
      const walk = (c: unknown) => {
        if (!Array.isArray(c)) return;
        if (c.length === 2 && typeof c[0] === "number") bounds.extend(c as [number, number]);
        else c.forEach(walk);
      };
      walk(resultPolygon.geojson.coordinates);
      if (!bounds.isEmpty()) {
        mapRef.current.fitBounds(bounds, { padding: 140, duration: 1400, maxZoom: 14 });
      }
    });
  }, [mapReady, resultPolygon]);

  // ── flyToAlert ─────────────────────────────────────────────────────────────
  const flyToAlert = useCallback((alert: Alert) => {
    const map = mapRef.current;
    if (!map || !alert.geojson) return;
    import("maplibre-gl").then(({ LngLatBounds }) => {
      const bounds = new LngLatBounds();
      const walk = (c: unknown) => {
        if (!Array.isArray(c)) return;
        if (c.length === 2 && typeof c[0] === "number") bounds.extend(c as [number, number]);
        else c.forEach(walk);
      };
      walk(alert.geojson.coordinates);
      if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 120, duration: 1500, maxZoom: 14 });
    });
  }, []);

  // ── Draw controls ──────────────────────────────────────────────────────────
  const startDraw = useCallback(() => {
    drawRef.current?.start();
    setDrawnRegion(null);
    setAnalyzeError("");
  }, []);

  const cancelDraw = useCallback(() => {
    drawRef.current?.cancel();
    setDrawnRegion(null);
    setAnalyzeError("");
  }, []);

  // ── Analyze Selected Area ──────────────────────────────────────────────────
  // Called when user clicks the "Analyze Selected Area" button.
  // Steps: create region → call GEE analytics → render result polygon + metrics card.
  const handleAnalyze = useCallback(async () => {
    if (!drawnRegion) return;
    const { geojson, bbox } = drawnRegion;

    setAnalyzing(true);
    setAnalyzeError("");
    setMetricsResult(null);
    setResultPolygon(null);

    try {
      // Step 1 — register region in DB
      setAnalyzeStage("Registering region…");
      const regionRes = await fetch(REGIONS_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          region_name: `Region ${new Date().toISOString().slice(0, 10)}`,
          state:       "User Selection",
          coordinates: geojson,
        }),
      });
      const regionJson = await regionRes.json();
      if (!regionRes.ok || !regionJson.success) {
        throw new Error(regionJson.message ?? "Failed to create region");
      }

      // Step 2 — fetch real GEE bands + run geoEngine
      setAnalyzeStage("Querying Sentinel-2 & OPERA SAR via Earth Engine…");
      const now = new Date();
      const t1  = new Date(now);
      t1.setFullYear(t1.getFullYear() - 1);

      const analyticsRes = await fetch(ANALYTICS_URL, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          region_id:       regionJson.region.id,
          t1:              t1.toISOString(),
          t2:              now.toISOString(),
          // Pass the drawn polygon so GEE clips strictly to it
          geojson_polygon: geojson,
          bounding_box:    bbox,
        }),
      });
      const analyticsJson: ProcessResponse = await analyticsRes.json();
      if (!analyticsRes.ok || !analyticsJson.success) {
        throw new Error((analyticsJson as { message?: string }).message ?? "Analytics failed");
      }

      // Step 3 — render results
      setAnalyzeStage("Rendering…");
      // Use the drawn geojson as the result boundary (region.geojson may differ)
      setResultPolygon({ geojson, severity: analyticsJson.analysis.alertSeverity, tileUrl: analyticsJson.analysis.anomalyTilesUrl });
      setMetricsResult(analyticsJson);
      setDrawnRegion(null);
      fetchAlerts();

    } catch (err) {
      setAnalyzeError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setAnalyzing(false);
      setAnalyzeStage("");
    }
  }, [drawnRegion, fetchAlerts]);

  // ─── Render ──────────────────────────────────────────────────────────────
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 0 }}>

      {/* Map canvas */}
      <div
        ref={mapContainerRef}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        aria-label="Satellite alert map"
      />

      {/* GEE processing overlay — full screen, shown while analyzing */}
      {analyzing && <GeeLoadingOverlay stage={analyzeStage} />}

      {/* Live feed badge */}
      <div className="pointer-events-none absolute left-1/2 top-[68px] z-20 -translate-x-1/2">
        <div className="rounded-full border border-[rgba(255,45,45,0.30)] bg-[rgba(10,10,10,0.82)] px-5 py-1.5 backdrop-blur-md">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[rgba(255,100,100,0.90)]">
            ⬤ &nbsp;Live Deforestation Alert Feed
          </p>
        </div>
      </div>

      {/* ── Left sidebar ─────────────────────────────────────────────────── */}
      <div className="pointer-events-none absolute left-4 top-20 z-20 flex w-60 flex-col gap-2">

        {/* Summary + action buttons */}
        <div className="rounded-lg border border-[rgba(255,45,45,0.22)] bg-[rgba(8,8,8,0.88)] shadow-xl backdrop-blur-md">
          <div className="border-b border-white/8 px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/40">Active Anomalies</p>
            {summary ? (
              <div className="mt-2 flex flex-col gap-1.5">
                {([
                  { label: "Critical", key: "critical" as const, colour: "#ff2d2d" },
                  { label: "Medium",   key: "medium"   as const, colour: "#ff8800" },
                  { label: "Low",      key: "low"       as const, colour: "#4ade80" },
                ] as const).map(({ label, key, colour }) => (
                  <div key={key} className="flex items-center gap-2">
                    <span className="h-2 w-2 shrink-0 rounded-full"
                          style={{ background: colour, boxShadow: `0 0 5px ${colour}88` }} />
                    <span className="flex-1 text-xs text-white/60">{label}</span>
                    <span className="text-xs font-bold text-white">{summary[key]}</span>
                  </div>
                ))}
                <div className="flex items-center gap-2 border-t border-white/8 pt-1.5">
                  <span className="flex-1 text-[10px] uppercase tracking-widest text-white/30">Total</span>
                  <span className="text-xs font-bold text-white/55">{alerts.length}</span>
                </div>
              </div>
            ) : loading ? (
              <p className="mt-2 text-xs text-white/30">Loading…</p>
            ) : (
              <p className="mt-2 text-xs text-red-400">{error || "No data"}</p>
            )}
          </div>

          <div className="pointer-events-auto flex gap-1.5 px-3 py-2.5">
            <button onClick={fetchAlerts}
              className="flex flex-1 items-center justify-center gap-1.5 rounded border border-white/10 bg-white/5 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/50 transition hover:border-white/20 hover:text-white">
              {loading
                ? <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"/></svg>
                : <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4v5h.582M20 20v-5h-.581M5.077 9a8 8 0 0113.846 0M18.923 15A8 8 0 015.077 15"/></svg>}
              Refresh
            </button>
            {!drawMode && !drawnRegion ? (
              <button onClick={startDraw}
                className="flex flex-1 items-center justify-center gap-1.5 rounded border border-red-500/35 bg-red-500/10 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-red-400 transition hover:bg-red-500/20">
                <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polygon points="3 11 22 2 13 21 11 13 3 11"/>
                </svg>
                Draw
              </button>
            ) : (
              <button onClick={cancelDraw}
                className="flex flex-1 items-center justify-center gap-1.5 rounded border border-yellow-500/35 bg-yellow-500/10 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-yellow-400 transition hover:bg-yellow-500/20">
                ✕ Cancel
              </button>
            )}
          </div>
        </div>

        {/* Draw hint */}
        {drawMode && (
          <div className="rounded-lg border border-yellow-500/30 bg-[rgba(8,8,8,0.88)] px-3 py-2.5 backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">Drawing Mode</p>
            <p className="mt-1 text-[10px] leading-relaxed text-white/40">
              Click to place vertices. Double-click to close the polygon.
            </p>
          </div>
        )}

        {/* Analyze error */}
        {analyzeError && (
          <div className="pointer-events-auto rounded-lg border border-red-500/30 bg-[rgba(8,8,8,0.92)] px-3 py-2.5 backdrop-blur-md">
            <p className="text-[10px] font-bold uppercase tracking-widest text-red-400">Analysis Failed</p>
            <p className="mt-1 text-[10px] leading-relaxed text-white/50">{analyzeError}</p>
            <button onClick={() => setAnalyzeError("")}
              className="mt-2 text-[9px] text-white/30 underline hover:text-white/60">Dismiss</button>
          </div>
        )}

        {/* Alert list */}
        {alerts.length > 0 && (
          <div className="pointer-events-auto flex max-h-[calc(100dvh-340px)] flex-col gap-1 overflow-y-auto rounded-lg border border-white/8 bg-[rgba(8,8,8,0.88)] p-1.5 backdrop-blur-md">
            <p className="sticky top-0 bg-[rgba(8,8,8,0.95)] px-2 py-1 text-[9px] font-bold uppercase tracking-widest text-white/30">
              Click to navigate
            </p>
            {alerts.map(a => {
              const col = sevColour(a.alert_severity);
              return (
                <button key={a.region_id} onClick={() => { flyToAlert(a); setEvidenceAlert(a); }}
                  className="flex items-start gap-2.5 rounded px-2.5 py-2 text-left transition hover:bg-white/5">
                  <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full"
                        style={{ background: col, boxShadow: `0 0 5px ${col}88` }} />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-white/80">{a.region_name}</p>
                    <p className="text-[9px] text-white/35">{a.state}</p>
                  </div>
                  <span className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[8px] font-bold uppercase"
                        style={{ background: `${col}18`, color: col }}>
                    {a.alert_severity}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Analyze button — floats over map after polygon is drawn */}
      {drawnRegion && !analyzing && (
        <AnalyzeButton
          drawn={drawnRegion}
          onAnalyze={handleAnalyze}
          onCancel={cancelDraw}
        />
      )}

      {/* Floating metrics card — appears after analysis */}
      {metricsResult && (
        <MetricsCard
          result={metricsResult}
          onClose={() => { setMetricsResult(null); setResultPolygon(null); }}
        />
      )}

      {/* Evidence panel — clicking existing alert polygon */}
      {evidenceAlert && (
        <EvidencePanel alert={evidenceAlert} onClose={() => setEvidenceAlert(null)} />
      )}

      {/* Error toast */}
      {error && !loading && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-lg border border-red-500/40 bg-[rgba(8,8,8,0.94)] px-5 py-3 text-sm text-red-400 shadow-xl backdrop-blur-md">
          ⚠ {error}
        </div>
      )}

    </div>
  );
}
