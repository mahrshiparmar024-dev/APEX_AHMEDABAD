import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { StatusClient } from "@/components/registration/StatusClient";
import { canReadTeam } from "@/lib/security/access";
import { getCurrentProfile } from "@/lib/auth/session";
import { loadDatabaseState } from "@/lib/data/repository";

async function StatusTeamInner({ teamId }: { teamId: string }) {
  await connection();
  const profile = await getCurrentProfile();
  const store = await loadDatabaseState();
  const team = store.teams.find((t) => t.id === teamId);
  if (!team) notFound();

  if (!profile || profile.must_change_password || !canReadTeam(profile, team)) {
    return (
      <section className="section-pad bg-[var(--bg)]">
        <div className="container-public max-w-[600px]">
          <p className="text-[16px] text-[var(--danger)] mb-4">
            Sign in with the captain email that registered this team to manage it.
          </p>
          <Link href="/login" className="label-caps text-[var(--accent)] underline">
            Go to Captain Login
          </Link>
        </div>
      </section>
    );
  }

  const teamsMap: Record<string, string> = {};
  store.teams.forEach((t) => {
    teamsMap[t.id] = t.name;
  });

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public max-w-[1000px]">
        <StatusClient
          team={team}
          college={store.colleges.find((c) => c.id === team.college_id)!}
          game={store.games.find((g) => g.id === team.game_id)!}
          initialPlayers={store.players.filter((p) => p.team_id === team.id)}
          upcomingMatches={store.matches.filter(
            (m) => m.team_a_id === team.id || m.team_b_id === team.id
          )}
          teamsMap={teamsMap}
        />
      </div>
    </section>
  );
}

export default async function StatusTeamPage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <StatusTeamInner teamId={teamId} />
    </Suspense>
  );
}
