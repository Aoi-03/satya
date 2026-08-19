"use client";

import { useEffect, useState, use as usePromise } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Settings, ArrowLeft, Calendar, Shield, Activity } from "lucide-react";
import { getMe, ApiResponseError } from "../../../../lib/api";
import type { MeResponse } from "../../../../lib/api";
import { useAuth } from "../../../../lib/useAuth";

// ─── Types ────────────────────────────────────────────────────────────────────

interface ProfileData {
  username:    string;
  displayName: string;
  avatarUrl:   string | null;
  role:        string;
  joinedAt:    string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function roleColour(role: string) {
  switch (role?.toLowerCase()) {
    case "admin":   return { bg: "rgba(239,68,68,0.15)",   text: "#f87171",  border: "rgba(239,68,68,0.3)"   };
    case "analyst": return { bg: "rgba(200,168,75,0.12)",  text: "#c8a84b",  border: "rgba(200,168,75,0.3)"  };
    default:        return { bg: "rgba(148,163,184,0.12)", text: "#94a3b8",  border: "rgba(148,163,184,0.3)" };
  }
}

function roleLabel(role: string) {
  switch (role?.toLowerCase()) {
    case "admin":   return "Admin";
    case "analyst": return "Analyst";
    case "viewer":  return "Viewer";
    default:        return role ?? "Member";
  }
}

function Avatar({ name, avatarUrl, size = 96 }: { name: string; avatarUrl: string | null; size?: number }) {
  const initials = name.slice(0, 2).toUpperCase();
  if (avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={avatarUrl} alt={name} width={size} height={size}
      className="rounded-full object-cover ring-2 ring-[rgba(200,168,75,0.3)]"
      style={{ width: size, height: size }} />;
  }
  return (
    <div className="flex items-center justify-center rounded-full ring-2 ring-[rgba(200,168,75,0.3)]"
      style={{ width: size, height: size, background: "rgba(200,168,75,0.1)" }}>
      <span className="font-bold text-[#c8a84b]" style={{ fontSize: size * 0.35 }}>{initials}</span>
    </div>
  );
}

// ─── Spinner ──────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <svg className="h-8 w-8 animate-spin text-[#c8a84b]" viewBox="0 0 24 24" fill="none">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
      </svg>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = usePromise(params);
  const router = useRouter();
  const { user: authUser } = useAuth(false);

  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading]  = useState(true);
  const [error,   setError]    = useState("");

  const isOwnProfile = authUser?.username === username;

  useEffect(() => {
    setLoading(true);
    setError("");

    if (isOwnProfile || username === authUser?.username) {
      // Fetch own profile from /me
      getMe()
        .then((me: MeResponse) => {
          setProfile({
            username:    me.username,
            displayName: me.displayName,
            avatarUrl:   me.avatarUrl ?? null,
            role:        "analyst",
            joinedAt:    null,
          });
        })
        .catch((err) => {
          if (err instanceof ApiResponseError && err.status === 401) {
            router.push("/login");
          } else {
            setError("Couldn't load profile.");
          }
        })
        .finally(() => setLoading(false));
    } else {
      // Other users — the new backend doesn't have a public profile endpoint yet
      // Show a minimal card from what we know
      setProfile({
        username,
        displayName: username,
        avatarUrl:   null,
        role:        "analyst",
        joinedAt:    null,
      });
      setLoading(false);
    }
  }, [username, isOwnProfile, authUser?.username, router]);

  if (loading) return <Spinner />;

  if (error || !profile)
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
        <p className="text-sm text-[rgba(200,168,75,0.6)]">{error || "Profile not found."}</p>
        <button onClick={() => router.back()}
          className="brush-btn w-36">Go Back</button>
      </div>
    );

  const rc = roleColour(profile.role);

  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6">

      {/* ── Back ── */}
      <button onClick={() => router.back()}
        className="mb-6 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[rgba(200,168,75,0.5)] transition-colors hover:text-[#c8a84b]">
        <ArrowLeft className="h-3.5 w-3.5" /> Back
      </button>

      {/* ── Card ── */}
      <div className="rounded-xl border border-[rgba(200,168,75,0.18)] bg-[rgba(10,10,10,0.9)] overflow-hidden shadow-2xl">

        {/* Banner strip */}
        <div className="h-24 w-full bg-gradient-to-br from-[rgba(200,168,75,0.12)] via-[rgba(200,168,75,0.06)] to-transparent" />

        {/* Avatar + name row */}
        <div className="flex flex-col gap-4 px-6 pb-6 -mt-12">
          <div className="flex items-end justify-between gap-4">
            <Avatar name={profile.displayName} avatarUrl={profile.avatarUrl} size={88} />
            {isOwnProfile && (
              <Link href="/settings"
                className="flex items-center gap-1.5 rounded-lg border border-[rgba(200,168,75,0.25)] px-3 py-2 text-xs font-bold uppercase tracking-widest text-[rgba(200,168,75,0.6)] transition-colors hover:border-[#c8a84b] hover:text-[#c8a84b]">
                <Settings className="h-3.5 w-3.5" /> Edit Profile
              </Link>
            )}
          </div>

          {/* Name + role */}
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold text-[#f0e6c8]">
                {profile.displayName}
              </h1>
              <p className="mt-0.5 text-xs text-[rgba(200,168,75,0.45)]">@{profile.username}</p>
            </div>
            <span className="rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest"
              style={{ background: rc.bg, color: rc.text, border: `1px solid ${rc.border}` }}>
              {roleLabel(profile.role)}
            </span>
          </div>

          {/* Divider */}
          <div className="h-px w-full bg-gradient-to-r from-[rgba(200,168,75,0.2)] to-transparent" />

          {/* Stats row */}
          <div className="grid grid-cols-3 gap-3">
            {[
              { icon: <Shield className="h-4 w-4" />, label: "Role",     value: roleLabel(profile.role) },
              { icon: <Activity className="h-4 w-4" />, label: "Status",  value: "Active" },
              { icon: <Calendar className="h-4 w-4" />, label: "Member",  value: profile.joinedAt
                  ? new Date(profile.joinedAt).toLocaleDateString("en-US", { month: "short", year: "numeric" })
                  : "Satya" },
            ].map(({ icon, label, value }) => (
              <div key={label}
                className="flex flex-col items-center gap-1.5 rounded-lg border border-[rgba(200,168,75,0.12)] bg-[rgba(200,168,75,0.04)] px-3 py-3 text-center">
                <span className="text-[rgba(200,168,75,0.5)]">{icon}</span>
                <span className="text-[9px] font-bold uppercase tracking-widest text-[rgba(200,168,75,0.4)]">{label}</span>
                <span className="text-xs font-semibold text-[#f0e6c8]">{value}</span>
              </div>
            ))}
          </div>

          {/* Own profile CTA */}
          {isOwnProfile && (
            <div className="rounded-lg border border-[rgba(200,168,75,0.12)] bg-[rgba(200,168,75,0.04)] px-4 py-3">
              <p className="text-xs text-[rgba(200,168,75,0.5)] leading-relaxed">
                Welcome back, <span className="text-[#c8a84b] font-semibold">{profile.displayName}</span>.
                Head to the <Link href="/dashboard" className="text-[#c8a84b] underline underline-offset-2 hover:brightness-125">Dashboard</Link> to
                monitor live alerts, or <Link href="/research-hub" className="text-[#c8a84b] underline underline-offset-2 hover:brightness-125">Research Hub</Link> for
                timeseries analysis.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Footer tag */}
      <p className="mt-6 text-center text-[10px] uppercase tracking-[0.18em] text-[rgba(200,168,75,0.25)]">
        ✦ &nbsp; Satya &nbsp; ✦
      </p>
    </div>
  );
}
