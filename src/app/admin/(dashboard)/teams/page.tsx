import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { TeamsManager, type TeamWithRoster } from "@/components/admin/TeamsManager";

async function AdminTeamsContent() {
  await connection();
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

  const items: TeamWithRoster[] = scopedTeams.map((team) => ({
    team,
    college: store.colleges.find((c) => c.id === team.college_id)!,
    game: store.games.find((g) => g.id === team.game_id)!,
    players: store.players.filter((p) => p.team_id === team.id),
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">
            ROSTER OPERATIONS
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            TEAMS & ROSTERS
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          LOGGED REPLACEMENTS & DQ
        </span>
      </div>
      <TeamsManager items={items} />
    </div>
  );
}

export default function AdminTeamsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminTeamsContent />
    </Suspense>
  );
}
