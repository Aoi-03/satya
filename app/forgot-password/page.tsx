"use client";

/**
 * Forgot Password — 3-step flow, single page, no navigation between steps.
 *
 * Step 1 — Enter email  → POST /auth/forgot-password
 * Step 2 — Enter 6-digit OTP sent to that email  → POST /auth/verify-reset-code
 * Step 3 — Enter new password + confirm  → POST /auth/reset-password
 * Done   — Success screen → "Back to Sign In"
 */

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useRef, useEffect, FormEvent } from "react";
import { PasswordField } from "../components/PasswordField";
import {
  authForgotPassword,
  authVerifyResetCode,
  authResetPassword,
  ApiResponseError,
} from "../../lib/api";

// ── Types ─────────────────────────────────────────────────────────────────────

type Step = "email" | "code" | "password" | "done";

// ── Resend cooldown (seconds) ─────────────────────────────────────────────────
const RESEND_COOLDOWN = 60;

// ── Step indicator ────────────────────────────────────────────────────────────

function StepDots({ step }: { step: Step }) {
  const steps: Step[] = ["email", "code", "password"];
  const idx = steps.indexOf(step);
  return (
    <div className="flex items-center justify-center gap-2 mb-6" aria-hidden="true">
      {steps.map((s, i) => (
        <span
          key={s}
          className="transition-all duration-300"
          style={{
            display: "inline-block",
            width:  i === idx ? "24px" : "8px",
            height: "8px",
            borderRadius: "999px",
            background: i <= idx ? "#c8a84b" : "rgba(200,168,75,0.18)",
          }}
        />
      ))}
    </div>
  );
}

// ── OTP input (6 individual boxes) ───────────────────────────────────────────

function OtpInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const digits = value.padEnd(6, "").split("").slice(0, 6);

  const handleKey = (i: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      const next = digits.map((d, j) => (j === i ? "" : d)).join("").trimEnd();
      onChange(next);
      if (i > 0) inputs.current[i - 1]?.focus();
    }
  };

  const handleChange = (i: number, raw: string) => {
    const digit = raw.replace(/\D/g, "").slice(-1);
    const next = digits.map((d, j) => (j === i ? digit : d)).join("").trimEnd();
    onChange(next);
    if (digit && i < 5) inputs.current[i + 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    onChange(pasted);
    const focusIdx = Math.min(pasted.length, 5);
    inputs.current[focusIdx]?.focus();
  };

  return (
    <div className="flex justify-center gap-2.5" onPaste={handlePaste}>
      {Array.from({ length: 6 }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { inputs.current[i] = el; }}
          type="text"
          inputMode="numeric"
          maxLength={1}
          value={digits[i] ?? ""}
          onChange={(e) => handleChange(i, e.target.value)}
          onKeyDown={(e) => handleKey(i, e)}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          className={[
            "w-11 h-14 text-center text-xl font-bold font-mono border outline-none transition-all",
            "bg-[rgba(200,168,75,0.04)] text-[#f0e6c8]",
            "placeholder:text-[rgba(200,168,75,0.15)]",
            digits[i]
              ? "border-[#c8a84b] shadow-[0_0_10px_rgba(200,168,75,0.2)]"
              : "border-[rgba(200,168,75,0.18)] focus:border-[rgba(200,168,75,0.6)]",
            disabled ? "opacity-50 cursor-not-allowed" : "",
          ].join(" ")}
        />
      ))}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function ForgotPassword() {
  const router = useRouter();

  const [step, setStep]           = useState<Step>("email");
  const [email, setEmail]         = useState("");
  const [otp, setOtp]             = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError]   = useState("");
  const [loading, setLoading] = useState(false);

  // Resend cooldown timer
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // ── Step 1: submit email ─────────────────────────────────────────
  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !trimmed.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }
    setLoading(true);
    try {
      await authForgotPassword(trimmed);
      setEmail(trimmed);
      setStep("code");
      setCooldown(RESEND_COOLDOWN);
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Resend OTP ───────────────────────────────────────────────────
  const handleResend = async () => {
    if (cooldown > 0) return;
    setError("");
    setOtp("");
    setLoading(true);
    try {
      await authForgotPassword(email);
      setCooldown(RESEND_COOLDOWN);
    } catch {
      setError("Couldn't resend — please try again.");
    } finally {
      setLoading(false);
    }
  };

  // ── Step 2: verify OTP ───────────────────────────────────────────
  const handleCodeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (otp.length < 6) {
      setError("Enter all 6 digits.");
      return;
    }
    setLoading(true);
    try {
      const res = await authVerifyResetCode(email, otp);
      setResetToken(res.resetToken);
      setStep("password");
    } catch (err) {
      if (err instanceof ApiResponseError && err.error.code === "invalid_code") {
        setError("Incorrect or expired code. Check your email and try again.");
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Step 3: set new password ─────────────────────────────────────
  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    try {
      await authResetPassword(resetToken, newPassword);
      setStep("done");
    } catch (err) {
      if (err instanceof ApiResponseError) {
        if (err.error.code === "invalid_token") {
          setError("Reset session expired. Please start again.");
          setStep("email");
          return;
        }
        setError(err.error.message ?? "Something went wrong.");
      } else {
        setError("Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  // ── Shared card wrapper ──────────────────────────────────────────
  const headingMap: Record<Step, { title: string; sub: string }> = {
    email:    { title: "Forgot Password?",   sub: "We'll send a 6-digit code to your email." },
    code:     { title: "Check Your Email",   sub: `Enter the code we sent to ${email}.` },
    password: { title: "Set New Password",   sub: "Choose a strong password for your account." },
    done:     { title: "Password Updated",   sub: "You can now sign in with your new password." },
  };
  const { title, sub } = headingMap[step];

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#0a0a0a] px-4 py-10 sm:px-6 lg:px-8">
      {/* ambient glow */}
      <div className="pointer-events-none fixed left-1/2 top-1/2 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[rgba(200,168,75,0.04)] blur-[120px]" />

      <section className="relative z-10 grid w-full max-w-5xl gap-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">

        {/* ── Left: branding ── */}
        <div className="flex flex-col items-center gap-6 text-center lg:items-start lg:text-left">
          <Link
            href="/login"
            className="text-xs font-semibold uppercase tracking-[0.18em] text-[rgba(200,168,75,0.55)] transition-colors hover:text-[#c8a84b]"
          >
            ← Back to Sign In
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
              {title}
            </h1>
            <div className="mt-2 h-px w-24 bg-gradient-to-r from-[#c8a84b] to-transparent lg:w-full lg:max-w-[200px]" />
          </div>

          <p className="max-w-sm text-sm leading-7 text-[#a89880]">{sub}</p>

          <p className="text-xs text-[rgba(200,168,75,0.35)] uppercase tracking-[0.15em]">
            ✦ &nbsp; Ayakashi &nbsp; ✦
          </p>
        </div>

        {/* ── Right: form card ── */}
        <div className="form-card w-full border p-6 sm:p-8">

          {/* form header */}
          <div className="mb-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-r from-transparent to-[rgba(200,168,75,0.3)]" />
            <span className="font-display text-xs font-bold uppercase tracking-[0.2em] text-[#c8a84b]">
              {step === "email"    && "Reset Password"}
              {step === "code"     && "Verify Code"}
              {step === "password" && "New Password"}
              {step === "done"     && "All Done"}
            </span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent to-[rgba(200,168,75,0.3)]" />
          </div>

          {/* step dots */}
          {step !== "done" && <StepDots step={step} />}

          {/* ── STEP 1: Email ── */}
          {step === "email" && (
            <form onSubmit={handleEmailSubmit} noValidate className="grid gap-5">
              <label className="grid gap-2">
                <span className="font-ui text-xs font-semibold uppercase tracking-[0.15em] text-[rgba(200,168,75,0.7)]">
                  Email Address
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => { setEmail(e.target.value); setError(""); }}
                  required
                  autoFocus
                  autoComplete="email"
                  placeholder="you@example.com"
                  className="form-input h-12 border px-4 outline-none transition-colors placeholder:text-[rgba(200,168,75,0.2)] focus:border-[#c8a84b]"
                />
              </label>

              {error && <ErrorBox message={error} />}

              <SubmitButton loading={loading} label="Send Reset Code" loadingLabel="Sending…" />

              <p className="text-center text-xs text-[rgba(200,168,75,0.35)]">
                Remembered it?{" "}
                <Link href="/login" className="text-[rgba(200,168,75,0.6)] transition-colors hover:text-[#c8a84b]">
                  Sign in →
                </Link>
              </p>
            </form>
          )}

          {/* ── STEP 2: OTP code ── */}
          {step === "code" && (
            <form onSubmit={handleCodeSubmit} noValidate className="grid gap-6">
              <div className="grid gap-3">
                <p className="text-center text-xs text-[rgba(200,168,75,0.5)]">
                  Sent to <span className="text-[#c8a84b]">{email}</span>
                </p>
                <OtpInput value={otp} onChange={(v) => { setOtp(v); setError(""); }} disabled={loading} />
                <p className="text-center text-[10px] text-[rgba(200,168,75,0.3)]">
                  Code expires in 15 minutes · check spam if needed
                </p>
              </div>

              {error && <ErrorBox message={error} />}

              <SubmitButton
                loading={loading}
                disabled={otp.length < 6}
                label="Verify Code"
                loadingLabel="Verifying…"
              />

              {/* Resend */}
              <div className="flex items-center justify-center gap-1.5 text-xs">
                <span className="text-[rgba(200,168,75,0.35)]">Didn't get it?</span>
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || loading}
                  className="text-[rgba(200,168,75,0.6)] transition-colors hover:text-[#c8a84b] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => { setStep("email"); setOtp(""); setError(""); }}
                className="text-center text-xs text-[rgba(200,168,75,0.35)] transition-colors hover:text-[rgba(200,168,75,0.6)]"
              >
                ← Use a different email
              </button>
            </form>
          )}

          {/* ── STEP 3: New password ── */}
          {step === "password" && (
            <form onSubmit={handlePasswordSubmit} noValidate className="grid gap-5">
              <PasswordField
                label="New Password"
                name="newPassword"
                value={newPassword}
                onChange={(v) => { setNewPassword(v); setError(""); }}
                required
                showStrength
              />
              <PasswordField
                label="Confirm Password"
                name="confirmPassword"
                value={confirmPassword}
                onChange={(v) => { setConfirmPassword(v); setError(""); }}
                required
                matchValue={newPassword}
              />

              {error && <ErrorBox message={error} />}

              <SubmitButton
                loading={loading}
                disabled={!newPassword || !confirmPassword}
                label="Update Password"
                loadingLabel="Saving…"
              />
            </form>
          )}

          {/* ── DONE ── */}
          {step === "done" && (
            <div className="flex flex-col items-center gap-6 py-4">
              {/* checkmark medallion */}
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[rgba(200,168,75,0.35)] bg-[rgba(200,168,75,0.08)] shadow-[0_0_24px_rgba(200,168,75,0.15)]">
                <svg viewBox="0 0 24 24" fill="none" stroke="#c8a84b" strokeWidth="2.5"
                     strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8" aria-hidden="true">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>

              <p className="text-center text-sm leading-7 text-[#a89880]">
                Your password has been updated. All existing sessions have been
                signed out for security.
              </p>

              <button
                type="button"
                onClick={() => router.push("/login")}
                className="brush-btn w-56"
              >
                Back to Sign In
              </button>
            </div>
          )}

        </div>
      </section>
    </main>
  );
}

// ── Small shared sub-components ───────────────────────────────────────────────

function ErrorBox({ message }: { message: string }) {
  return (
    <p
      className="border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400"
      role="alert"
    >
      {message}
    </p>
  );
}

function SubmitButton({
  loading,
  disabled,
  label,
  loadingLabel,
}: {
  loading: boolean;
  disabled?: boolean;
  label: string;
  loadingLabel: string;
}) {
  return (
    <div className="flex justify-center">
      <button
        type="submit"
        disabled={loading || disabled}
        className="brush-btn w-56 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? (
          <span className="flex items-center gap-2">
            <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
            </svg>
            {loadingLabel}
          </span>
        ) : label}
      </button>
    </div>
  );
}
