import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { ButtonLink, Card, EmptyState, StatusPill } from "@/components/ui";
import { getCurrentProfile } from "@/lib/auth/session";
import { loadDatabaseState } from "@/lib/data/repository";
import { StatusClient } from "@/components/registration/StatusClient";

async function StatusOverviewContent({ selectedTeamId }: { selectedTeamId?: string }) {
  await connection();
  const profile = await getCurrentProfile();
  const store = await loadDatabaseState();

  if (!profile) {
    return (
      <section className="section-pad bg-[var(--bg)]">
        <div className="container-public max-w-[640px]">
          <Card className="flex flex-col gap-4">
            <p className="label-caps text-[var(--accent)]">CAPTAIN ACCESS</p>
            <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
              SIGN IN TO CHECK REGISTRATION STATUS
            </h1>
            <p className="text-[16px] text-[var(--muted)]">
              Verify your captain email with a 6-digit OTP to view approval
              status, edit your pending roster, or check in for live matches.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <ButtonLink href="/login" variant="primary">
                Captain OTP Sign In
              </ButtonLink>
              <ButtonLink href="/register" variant="secondary">
                New Registration
              </ButtonLink>
            </div>
          </Card>
        </div>
      </section>
    );
  }

  const myTeams = store.teams.filter((t) => t.captain_id === profile.id);
  const activeTeam =
    (selectedTeamId
      ? myTeams.find((t) => t.id === selectedTeamId)
      : myTeams[0]) ?? null;

  const teamsMap: Record<string, string> = {};
  store.teams.forEach((t) => {
    teamsMap[t.id] = t.name;
  });

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public max-w-[1000px] flex flex-col gap-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div>
            <p className="label-caps text-[var(--accent)] mb-1">
              CAPTAIN STATUS HUB // {profile.email}
            </p>
            <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
              SQUAD REGISTRATION & CHECK-IN
            </h1>
          </div>
          <ButtonLink href="/register" variant="secondary">
            Register Another Squad
          </ButtonLink>
        </div>

        {myTeams.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {myTeams.map((t) => (
              <Link
                key={t.id}
                href={`/status/${t.id}`}
                className={`px-4 py-2 border rounded-[var(--radius-sm)] flex items-center gap-2 text-[13px] font-semibold ${
                  activeTeam?.id === t.id
                    ? "border-[var(--accent)] bg-[var(--surface-2)] text-[var(--accent)]"
                    : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                }`}
              >
                <span>{t.name}</span>
                <StatusPill status={t.status} />
              </Link>
            ))}
          </div>
        )}

        {activeTeam ? (
          <StatusClient
            team={activeTeam}
            college={store.colleges.find((c) => c.id === activeTeam.college_id)!}
            game={store.games.find((g) => g.id === activeTeam.game_id)!}
            initialPlayers={store.players.filter(
              (p) => p.team_id === activeTeam.id
            )}
            upcomingMatches={store.matches.filter(
              (m) => m.team_a_id === activeTeam.id || m.team_b_id === activeTeam.id
            )}
            teamsMap={teamsMap}
          />
        ) : (
          <EmptyState
            message="No squads are registered under this captain email yet."
            actionLabel="Start Registration"
          />
        )}
      </div>
    </section>
  );
}

export default function StatusPage() {
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <StatusOverviewContent />
    </Suspense>
  );
}
