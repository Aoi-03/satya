"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, FormEvent } from "react";
import { PasswordField } from "../components/PasswordField";
import {
  authRegister,
  checkUsernameAvailable,
  ApiResponseError,
} from "../../lib/api";

// ── Validation helpers ────────────────────────────────────────────────────────

const USERNAME_RE = /^[a-z0-9_]+$/;

function validateUsernameFormat(v: string): string | null {
  if (v.length < 3) return "Username must be at least 3 characters.";
  if (v.length > 20) return "Username must be at most 20 characters.";
  if (!USERNAME_RE.test(v))
    return "Only lowercase letters, numbers, and underscores allowed.";
  return null;
}

function validateEmail(v: string): string | null {
  if (!v.trim()) return "Email is required.";
  if (!v.includes("@") || !v.includes(".")) return "Enter a valid email address.";
  return null;
}

type AvailState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "available" }
  | { status: "taken"; suggestions: string[] }
  | { status: "error" };

interface FormData {
  username: string;
  email: string;
  password: string;
  confirmPassword: string;
}
const INITIAL: FormData = { username: "", email: "", password: "", confirmPassword: "" };

interface FieldErrors {
  username?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Register() {
  const router = useRouter();

  const [form, setForm] = useState<FormData>(INITIAL);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [globalError, setGlobalError] = useState("");
  const [loading, setLoading] = useState(false);
  const [avail, setAvail] = useState<AvailState>({ status: "idle" });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const set = <K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    setGlobalError("");
  };

  // ── Real-time username availability check ─────────────────────────────────
  useEffect(() => {
    const raw = form.username.trim().toLowerCase();
    if (!raw || validateUsernameFormat(raw) !== null) {
      setAvail({ status: "idle" });
      if (debounceRef.current) clearTimeout(debounceRef.current);
      return;
    }
    setAvail({ status: "checking" });
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await checkUsernameAvailable(raw);
        setAvail(
          res.available
            ? { status: "available" }
            : { status: "taken", suggestions: res.suggestions },
        );
      } catch {
        setAvail({ status: "error" });
      }
    }, 450);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [form.username]);

  // ── Client-side validation ────────────────────────────────────────────────
  const validate = (): FieldErrors | null => {
    const errors: FieldErrors = {};
    const usernameErr = validateUsernameFormat(form.username.trim().toLowerCase());
    if (usernameErr) errors.username = usernameErr;
    const emailErr = validateEmail(form.email);
    if (emailErr) errors.email = emailErr;
    if (form.password.length < 8)
      errors.password = "Password must be at least 8 characters.";
    else if (form.password.length > 128)
      errors.password = "Password must be at most 128 characters.";
    if (form.confirmPassword !== form.password)
      errors.confirmPassword = "Passwords do not match.";
    return Object.keys(errors).length ? errors : null;
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setGlobalError("");
    setFieldErrors({});
    const clientErrors = validate();
    if (clientErrors) {
      setFieldErrors(clientErrors);
      return;
    }
    setLoading(true);
    try {
      await authRegister({
        username: form.username.trim().toLowerCase(),
        email:    form.email.trim().toLowerCase(),
        password: form.password,
      });
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof ApiResponseError) {
        const { code, message, issues } = err.error;
        if (code === "validation_error" && issues?.length) {
          const mapped: FieldErrors = {};
          for (const issue of issues) {
            const field = issue.path[0] as keyof FieldErrors;
            if (field in INITIAL) mapped[field] = issue.message;
          }
          setFieldErrors(mapped);
          return;
        }
        if (code === "username_taken") {
          setFieldErrors({ username: "This username is already taken — try another." });
          return;
        }
        if (code === "email_taken") {
          setFieldErrors({ email: "An account with this email already exists." });
          return;
        }
        if (code === "already_registered") {
          setGlobalError("You already have an account — try logging in instead.");
          return;
        }
        setGlobalError(message ?? "Something went wrong. Please try again.");
      } else {
        setGlobalError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#0a0a0a] px-4 py-10 sm:px-6 lg:px-8">
      {/* ambient gold glow — identical to sign-in page */}
      <div className="pointer-events-none fixed left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgba(200,168,75,0.04)] blur-[120px]" />

      <section className="relative z-10 grid w-full max-w-5xl gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">

        {/* ── Left: branding ── */}
        <div className="flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <Link
            href="/"
            className="text-xs font-semibold uppercase tracking-[0.18em] text-[rgba(200,168,75,0.55)] transition-colors hover:text-[#c8a84b]"
          >
            ← Back
          </Link>

          <Image
            src="/brand/logo.png?v=transparent-1"
            alt="Ayakashi"
            width={80}
            height={80}
            className="logo-filter h-auto w-20"
            priority
            unoptimized
          />

          <div>
            <h1 className="font-display text-3xl font-bold uppercase tracking-[0.05em] text-[#f0e6c8] sm:text-4xl md:text-5xl">
              Start Your Legacy
            </h1>
            <div className="mt-2 h-px w-24 bg-gradient-to-r from-[#c8a84b] to-transparent lg:w-full lg:max-w-[200px]" />
          </div>

          <p className="max-w-sm text-sm leading-7 text-[#a89880]">
            Create your account to access the satellite analytics dashboard,
            monitor live alerts, and collaborate with your team.
          </p>

          {/* Discord community link */}
          <a
            href="https://discord.gg/mWFsPg4Jx"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 text-xs text-[rgba(200,168,75,0.5)] transition-colors hover:text-[#c8a84b]"
          >
            {/* Discord icon */}
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5" aria-hidden="true">
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
            </svg>
            Join our Discord community
          </a>

          <p className="text-xs text-[rgba(200,168,75,0.35)] uppercase tracking-[0.15em]">
            ✦ &nbsp; Ayakashi &nbsp; ✦
          </p>
        </div>

        {/* ── Right: form ── */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="form-card w-full border p-6 sm:p-8"
        >
          {/* form header */}
          <div className="mb-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[rgba(200,168,75,0.3)]" />
            <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-[#c8a84b]">
              Create Account
            </span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[rgba(200,168,75,0.3)]" />
          </div>

          <div className="grid gap-5">

            {/* Email */}
            <label className="grid gap-2">
              <span className="font-ui text-xs font-semibold uppercase tracking-[0.15em] text-[rgba(200,168,75,0.7)]">
                Email
              </span>
              <input
                type="email"
                name="email"
                value={form.email}
                onChange={(e) => set("email", e.target.value)}
                required
                autoComplete="email"
                autoFocus
                placeholder="you@example.com"
                className="form-input h-12 border px-4 outline-none transition-colors placeholder:text-[rgba(200,168,75,0.2)] focus:border-[#c8a84b]"
              />
              {fieldErrors.email && (
                <p className="text-xs text-red-400">{fieldErrors.email}</p>
              )}
            </label>

            {/* Username */}
            <div className="grid gap-2">
              <span className="font-ui text-xs font-semibold uppercase tracking-[0.15em] text-[rgba(200,168,75,0.7)]">
                Username
              </span>
              <div className="relative">
                <input
                  type="text"
                  name="username"
                  value={form.username}
                  onChange={(e) => set("username", e.target.value.toLowerCase())}
                  required
                  autoComplete="username"
                  placeholder="xenkai"
                  maxLength={20}
                  className="form-input h-12 w-full border px-4 pr-10 outline-none transition-colors placeholder:text-[rgba(200,168,75,0.2)] focus:border-[#c8a84b]"
                />
                {/* availability indicator */}
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" aria-hidden="true">
                  {avail.status === "checking" && (
                    <svg className="h-4 w-4 animate-spin text-[rgba(200,168,75,0.6)]" viewBox="0 0 24 24" fill="none">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                    </svg>
                  )}
                  {avail.status === "available" && (
                    <svg className="h-4 w-4 text-green-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  )}
                  {(avail.status === "taken" || avail.status === "error") && (
                    <svg className="h-4 w-4 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  )}
                </span>
              </div>

              {avail.status === "available" && (
                <p className="text-xs text-green-400">Username is available.</p>
              )}
              {avail.status === "taken" && (
                <p className="text-xs text-red-400">Username is taken.</p>
              )}
              {avail.status === "error" && (
                <p className="text-xs text-yellow-400">Couldn&apos;t check availability — try again.</p>
              )}
              {fieldErrors.username && (
                <p className="text-xs text-red-400">{fieldErrors.username}</p>
              )}

              {/* Suggestion pills */}
              {avail.status === "taken" && avail.suggestions.length > 0 && (
                <div className="flex flex-wrap gap-2" role="group" aria-label="Username suggestions">
                  {avail.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        set("username", s);
                        setFieldErrors((p) => ({ ...p, username: undefined }));
                      }}
                      className="border border-[rgba(200,168,75,0.35)] bg-[rgba(200,168,75,0.08)] px-2.5 py-1 text-xs font-mono text-[#c8a84b] transition-colors hover:bg-[rgba(200,168,75,0.16)]"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-xs text-[rgba(200,168,75,0.30)]">
                3–20 chars · lowercase letters, numbers, underscores only
              </p>
            </div>

            {/* Password */}
            <div className="grid gap-2">
              <PasswordField
                label="Password"
                name="password"
                value={form.password}
                onChange={(v) => set("password", v)}
                required
                showStrength
              />
              {fieldErrors.password && (
                <p className="text-xs text-red-400">{fieldErrors.password}</p>
              )}
            </div>

            {/* Confirm Password */}
            <div className="grid gap-2">
              <PasswordField
                label="Confirm Password"
                name="confirmPassword"
                value={form.confirmPassword}
                onChange={(v) => set("confirmPassword", v)}
                required
                matchValue={form.password}
              />
              {fieldErrors.confirmPassword && (
                <p className="text-xs text-red-400">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          </div>

          {/* Global error */}
          {globalError && (
            <div className="mt-5 border border-red-500/30 bg-red-500/10 px-4 py-3" role="alert">
              <p className="text-xs text-red-400">
                {globalError}{" "}
                {globalError.includes("already have an account") && (
                  <Link href="/login" className="font-semibold text-[#c8a84b] transition-colors hover:text-white">
                    Log in →
                  </Link>
                )}
              </p>
            </div>
          )}

          {/* Submit */}
          <div className="mt-6 flex justify-center">
            <button
              type="submit"
              disabled={loading}
              className="brush-btn w-56 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                  Creating Account…
                </span>
              ) : (
                "Create Account"
              )}
            </button>
          </div>

          <p className="mt-5 text-center text-xs text-[rgba(200,168,75,0.35)]">
            Already have an account?{" "}
            <Link href="/login" className="text-[rgba(200,168,75,0.60)] transition-colors hover:text-[#c8a84b]">
              Sign in →
            </Link>
          </p>
        </form>
      </section>
    </main>
  );
}
