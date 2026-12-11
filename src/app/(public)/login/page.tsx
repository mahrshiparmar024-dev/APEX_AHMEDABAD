"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { Button, Card, Input, useToast } from "@/components/ui";

export default function CaptainLoginPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [email, setEmail] = useState("aarav.shah@daiict.ac.in");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "verify">("email");
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/captain-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to send OTP.");
        return;
      }
      if (data.localDevHint) setHint(data.localDevHint);
      setStep("verify");
      pushToast({
        type: "info",
        title: "Verification code dispatched",
        description: `Check ${email} for your 6-digit OTP.`,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/captain-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Invalid OTP.");
        return;
      }
      pushToast({ type: "success", title: "Captain session verified" });
      router.push("/status");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public max-w-[520px]">
        <div className="mb-8">
          <p className="label-caps text-[var(--accent)] mb-2">CAPTAIN PORTAL</p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            CAPTAIN SIGN IN
          </h1>
          <p className="text-[16px] text-[var(--muted)] mt-2">
            Verify your personal Gmail or college email via one-time passcode to
            check registration status, complete match check-in, or reveal room
            credentials.
          </p>
        </div>

        <Card>
          {step === "email" ? (
            <form onSubmit={handleSend} className="flex flex-col gap-5">
              <Input
                label="Captain Email / Gmail"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error ?? undefined}
                helperText="Use your personal Gmail or college email registered for your squad."
              />
              <Button type="submit" loading={loading} fullWidth>
                <KeyRound className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                Send One-Time Passcode
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerify} className="flex flex-col gap-5">
              {hint && (
                <div className="bg-[var(--surface-2)] border border-[var(--accent)] p-3 rounded-[var(--radius-sm)] font-mono-tabular text-[12px] text-[var(--accent)]">
                  {hint}
                </div>
              )}
              <Input
                label="6-Digit OTP Code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                error={error ?? undefined}
                helperText={`Sent to ${email}`}
              />
              <div className="flex flex-col sm:flex-row gap-3">
                <Button type="submit" loading={loading} fullWidth>
                  Verify & Open Status
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep("email")}
                >
                  Back
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </section>
  );
}
