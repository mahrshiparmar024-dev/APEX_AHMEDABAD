import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { ScheduleManagerClient } from "@/components/admin/ScheduleManagerClient";

async function ScheduleContent() {
  await connection();
  await requireAdminProfile(["super_admin"]);
  const store = await loadDatabaseState();

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="label-caps text-[var(--accent)] mb-1">
          SLOT & REFEREE ALLOCATION
        </p>
        <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
          SCHEDULE & CONFLICT MANAGER
        </h1>
      </div>

      <ScheduleManagerClient
        matches={store.matches}
        teams={store.teams}
        referees={store.profiles.filter((p) => p.role === "referee")}
      />
    </div>
  );
}

export default function AdminSchedulePage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <ScheduleContent />
    </Suspense>
  );
}
