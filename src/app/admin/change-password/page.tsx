"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { Button, Card, Input, useToast } from "@/components/ui";

export default function AdminChangePasswordPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }
    if (newPassword !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to update password.");
        return;
      }
      pushToast({
        type: "success",
        title: "Password updated",
        description: "Redirecting to Host Dashboard.",
      });
      router.push("/admin");
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-[460px]">
        <Card>
          <p className="label-caps text-[var(--warning)] mb-2">
            SECURITY REQUIREMENT
          </p>
          <h1 className="font-display font-black text-[length:var(--text-xl)] text-[var(--text)] mb-2">
            CHANGE TEMPORARY PASSWORD
          </h1>
          <p className="text-[14px] text-[var(--muted)] mb-6">
            First-login accounts must set a new 10+ character password before
            accessing tournament operations.
          </p>
          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <Input
              label="New Password"
              type="password"
              required
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm New Password"
              type="password"
              required
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              error={error ?? undefined}
            />
            <Button type="submit" loading={loading} fullWidth>
              <ShieldCheck className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              Save Password & Continue
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
