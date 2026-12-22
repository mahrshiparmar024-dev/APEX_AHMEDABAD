import React, { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { CheckCircle2, Shield } from "lucide-react";
import { Card, MatchCard, StatusPill } from "@/components/ui";
import { loadDatabaseState } from "@/lib/data/repository";
import { formatIstDateTime } from "@/lib/utils/time";

async function TeamProfileInner({ id }: { id: string }) {
  await connection();
  const store = await loadDatabaseState();
  const team = store.teams.find((t) => t.id === id);
  if (!team || team.status !== "approved") notFound();

  const college = store.colleges.find((c) => c.id === team.college_id);
  const game = store.games.find((g) => g.id === team.game_id);
  // Public safe roster fields ONLY (no email, phone, or ID doc URLs)
  const roster = store.players.filter((p) => p.team_id === team.id);
  const matches = store.matches.filter(
    (m) => store.tournaments.some((t) => t.id === m.tournament_id && t.status !== "draft") && (m.team_a_id === team.id || m.team_b_id === team.id)
  );
  const teamsMap: Record<string, string> = {};
  store.teams.forEach((t) => {
    teamsMap[t.id] = t.name;
  });

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public flex flex-col gap-8">
        <div className="border-b border-[var(--border)] pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label-caps text-[var(--accent)] mb-2">
              {college?.name} {"//"} {game?.name}
            </p>
            <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
              {team.name}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {team.seed && (
              <span className="font-mono-tabular text-[13px] border border-[var(--border)] px-3 py-1 rounded-[var(--radius-sm)]">
                SEED #{String(team.seed).padStart(2, "0")}
              </span>
            )}
            <StatusPill status={team.status} />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5">
            <Card className="flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h2 className="font-display text-[24px] text-[var(--text)]">
                  VERIFIED ROSTER
                </h2>
                <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                  {roster.length} PLAYERS
                </span>
              </div>

              <ul className="flex flex-col divide-y divide-[var(--border)]">
                {roster.map((p) => (
                  <li
                    key={p.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-display text-[20px] text-[var(--text)]">
                        {p.ingame_name}
                      </p>
                      <p className="text-[13px] text-[var(--muted)]">
                        {p.full_name}
                        {p.is_captain ? " • CAPTAIN" : p.is_substitute ? " • SUB" : ""}
                      </p>
                    </div>
                    {p.verified ? (
                      <CheckCircle2
                        className="w-5 h-5 text-[var(--accent)] shrink-0"
                        strokeWidth={1.5}
                        aria-label="ID Verified"
                      />
                    ) : (
                      <Shield
                        className="w-5 h-5 text-[var(--muted)] shrink-0"
                        strokeWidth={1.5}
                        aria-label="Pending verification"
                      />
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="lg:col-span-7 flex flex-col gap-4">
            <h2 className="font-display text-[24px] text-[var(--text)]">
              MATCH HISTORY
            </h2>
            {matches.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {matches.map((m) => (
                  <MatchCard
                    key={m.id}
                    matchCode={m.match_code}
                    roundLabel={`ROUND ${m.round}`}
                    timeLabel={formatIstDateTime(m.scheduled_at)}
                    status={m.status}
                    teamAName={m.team_a_id ? teamsMap[m.team_a_id] ?? "TBD" : "TBD"}
                    teamBName={m.team_b_id ? teamsMap[m.team_b_id] ?? "TBD" : "TBD"}
                    scoreA={m.score_a}
                    scoreB={m.score_b}
                    winnerSide={
                      m.winner_id === m.team_a_id
                        ? "a"
                        : m.winner_id === m.team_b_id
                        ? "b"
                        : null
                    }
                  />
                ))}
              </div>
            ) : (
              <Card>
                <p className="text-[14px] text-[var(--muted)]">
                  No matches played or scheduled yet for this squad.
                </p>
              </Card>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default async function TeamProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <TeamProfileInner id={id} />
    </Suspense>
  );
}
