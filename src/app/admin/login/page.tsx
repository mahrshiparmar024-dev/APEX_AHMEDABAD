"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { Button, Card, Input, useToast } from "@/components/ui";

export default function AdminLoginPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/admin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Authentication failed.");
        return;
      }
      pushToast({
        type: "success",
        title: "Host session active",
        description: `Signed in as ${String(data.role).toUpperCase().replace("_", " ")}`,
      });
      if (data.mustChangePassword) {
        router.push("/admin/change-password");
      } else {
        router.push("/admin");
      }
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[var(--bg)] broadcast-grid-bg flex flex-col justify-center py-12 px-4">
      <div className="w-full max-w-[460px] mx-auto flex flex-col gap-6">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
          <Link
            href="/"
            className="font-display font-black text-[28px] text-[var(--text)] uppercase"
          >
            APEX AHMEDABAD &apos;26
          </Link>
          <span className="font-mono-tabular text-[12px] text-[var(--accent)]">
            HOST OPS
          </span>
        </div>

        <Card>
          <div className="mb-6">
            <p className="label-caps text-[var(--muted)] mb-1">
              RESTRICTED ACCESS
            </p>
            <h1 className="font-display font-black text-[length:var(--text-xl)] text-[var(--text)]">
              TOURNAMENT CONTROL SIGN IN
            </h1>
            <p className="text-[14px] text-[var(--muted)] mt-2">
              Accounts are provisioned exclusively by the Super Admin. Public
              signup is disabled.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-5">
            <Input
              label="Operator Email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <Input
              label="Password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error ?? undefined}
            />

            <Button type="submit" loading={loading} fullWidth>
              <Lock className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              Authenticate
            </Button>
          </form>
        </Card>

        <div className="flex items-center justify-between text-[12px] font-mono-tabular text-[var(--muted)]">
          <Link href="/" className="hover:text-[var(--text)]">
            &larr; BACK TO PUBLIC SITE
          </Link>
          <span>RATE LIMITED // RLS PROTECTED</span>
        </div>
      </div>
    </div>
  );
}
