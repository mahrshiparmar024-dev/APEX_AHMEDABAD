import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { detectDuplicatePlayers } from "@/lib/registration/validation";
import {
  RegistrationsManager,
  type RegistrationRow,
} from "@/components/admin/RegistrationsManager";

async function RegistrationsContent({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const initialQuery = sp.q ?? "";
  const profile = await requireAdminProfile([
    "super_admin",
    "college_coordinator",
  ]);
  const store = await loadDatabaseState();

  const scopedTeams =
    profile.role === "college_coordinator" && profile.college_id
      ? store.teams.filter(
          (t) => t.college_id === profile.college_id && t.status !== "draft"
        )
      : store.teams.filter((t) => t.status !== "draft");

  const rows: RegistrationRow[] = scopedTeams.map((team) => ({
    id: team.id,
    team,
    college: store.colleges.find((c) => c.id === team.college_id)!,
    game: store.games.find((g) => g.id === team.game_id)!,
    players: store.players.filter((p) => p.team_id === team.id),
    duplicates: detectDuplicatePlayers(team.id, store.teams, store.players),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">
            REGISTRATION QUEUE
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            REGISTRATIONS & ID VERIFICATION
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {rows.length} SQUADS IN SCOPE
        </span>
      </div>

      <RegistrationsManager
        rows={rows}
        colleges={store.colleges}
        games={store.games}
        role={profile.role}
        initialQuery={initialQuery}
      />
    </div>
  );
}

export default function AdminRegistrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <RegistrationsContent searchParams={searchParams} />
    </Suspense>
  );
}
