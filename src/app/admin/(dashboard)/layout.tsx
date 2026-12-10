import React, { Suspense } from "react";
import { connection } from "next/server";
import { AdminShell } from "@/components/admin/AdminShell";
import { requireAdminProfile } from "@/lib/auth/guards";
import { getTournamentSettings } from "@/lib/data/publicQueries";

async function AdminLayoutInner({ children }: { children: React.ReactNode }) {
  await connection();
  const [profile, settings] = await Promise.all([
    requireAdminProfile(),
    getTournamentSettings(),
  ]);

  return (
    <AdminShell profile={profile} tournamentName={settings.name}>
      {children}
    </AdminShell>
  );
}

export default function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[var(--bg)] p-6">
          <div className="h-16 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <AdminLayoutInner>{children}</AdminLayoutInner>
    </Suspense>
  );
}
