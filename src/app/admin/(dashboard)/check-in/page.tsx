import React, { Suspense } from "react";
import { connection } from "next/server";
import { readServerClock } from "@/lib/utils/serverClock";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { CheckInManagerClient } from "@/components/admin/CheckInManagerClient";

async function AdminCheckInContent() {
  await connection();
  const initialNow = await readServerClock();
  const profile = await requireAdminProfile(["super_admin", "referee"]);
  const store = await loadDatabaseState();

  const scopedMatches =
    profile.role === "referee"
      ? store.matches.filter((m) => m.referee_id === profile.id)
      : store.matches;

  const teamsMap: Record<string, string> = {};
  store.teams.forEach((t) => {
    teamsMap[t.id] = t.name;
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">
            PRE-MATCH VERIFICATION
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            MATCH CHECK-IN & AUTO-FORFEITS
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {scopedMatches.length} MATCH(ES) IN SCOPE
        </span>
      </div>

      <CheckInManagerClient initialNow={initialNow} matches={scopedMatches} teamsMap={teamsMap} />
    </div>
  );
}

export default function AdminCheckInPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminCheckInContent />
    </Suspense>
  );
}
