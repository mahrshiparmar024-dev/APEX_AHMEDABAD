import React, { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { AlertCircle, ArrowUpRight, ShieldAlert } from "lucide-react";
import { Card, MatchCard, StatusPill } from "@/components/ui";
import { requireAdminProfile } from "@/lib/auth/guards";
import { getAdminOverviewMetrics } from "@/lib/data/publicQueries";
import { formatIstDateTime } from "@/lib/utils/time";

async function AdminOverviewContent({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const denied = sp.denied === "1";
  const profile = await requireAdminProfile();
  const metrics = await getAdminOverviewMetrics(profile);
  const unassignedCoordinator =
    profile.role === "college_coordinator" && !profile.college_id;

  const tiles = [
    { label: "TOTAL REGISTRATIONS", value: metrics.totalRegistrations, accent: false },
    { label: "APPROVED SQUADS", value: metrics.approvedTeams, accent: true },
    { label: "PENDING REVIEW", value: metrics.pendingTeams, accent: false },
    { label: "CHECK-INS DONE", value: metrics.checkinsDone, accent: false },
    { label: "MATCHES PLAYED", value: metrics.matchesPlayed, accent: false },
    { label: "OPEN DISPUTES", value: metrics.openDisputes, accent: false },
  ];

  return (
    <div className="flex flex-col gap-6">
      {denied && (
        <div
          role="alert"
          className="bg-[var(--surface)] border border-[var(--danger)] rounded-[var(--radius-sm)] p-4 flex items-center gap-3 text-[14px] text-[var(--danger)]"
        >
          <ShieldAlert className="w-5 h-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>
            Access restricted: your role ({profile.role}) does not permit that
            dashboard module.
          </span>
        </div>
      )}
      {unassignedCoordinator && (
        <div
          role="alert"
          className="bg-[var(--surface)] border border-[var(--warning)] rounded-[var(--radius-sm)] p-4 flex items-center gap-3 text-[14px] text-[var(--warning)]"
        >
          <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>
            No college is assigned to your coordinator profile yet. Ask a super admin
            to assign your college before accessing college-scoped modules.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">
            OPERATIONS OVERVIEW
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            TOURNAMENT COMMAND CENTER
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          ROLE SCOPE: {profile.role.toUpperCase()}
        </span>
      </div>

      {/* 6 Stat Tiles */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {tiles.map((tile) => (
          <Card key={tile.label} className="p-5 flex flex-col justify-between gap-2">
            <span className="label-caps text-[var(--muted)]">{tile.label}</span>
            <span
              className={`font-display font-black text-[44px] leading-none tabular-nums ${
                tile.accent ? "text-[var(--accent)]" : "text-[var(--text)]"
              }`}
            >
              {String(tile.value).padStart(2, "0")}
            </span>
          </Card>
        ))}
      </div>

      {/* Needs Attention + Upcoming 5 Matches */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Card className="xl:col-span-6 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle
                className="w-4 h-4 text-[var(--warning)]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h2 className="font-display text-[24px] text-[var(--text)]">
                NEEDS ATTENTION
              </h2>
            </div>
            <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
              {metrics.pendingTeamRows.length + metrics.openDisputeRows.length} ITEMS
            </span>
          </div>

          <div className="flex flex-col divide-y divide-[var(--border)]">
            {metrics.pendingTeamRows.map((team) => {
              const col = metrics.colleges.find((c) => c.id === team.college_id);
              const game = metrics.games.find((g) => g.id === team.game_id);
              return (
                <div
                  key={team.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[14px] text-[var(--text)] truncate">
                      {team.name}
                    </p>
                    <p className="font-mono-tabular text-[12px] text-[var(--muted)]">
                      {col?.short_code} {"//"} {game?.name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusPill status="pending" />
                    <Link
                      href="/admin/registrations"
                      className="text-[var(--accent)] hover:underline label-caps inline-flex items-center gap-1"
                    >
                      Review
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              );
            })}

            {metrics.openDisputeRows.map((d) => (
              <div
                key={d.id}
                className="py-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[14px] text-[var(--danger)] truncate">
                    OPEN MATCH DISPUTE
                  </p>
                  <p className="text-[13px] text-[var(--muted)] truncate">
                    {d.reason}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <StatusPill status="disputed" />
                  <Link
                    href="/admin/disputes"
                    className="text-[var(--accent)] hover:underline label-caps inline-flex items-center gap-1"
                  >
                    Resolve
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ))}

            {metrics.pendingTeamRows.length === 0 &&
              metrics.openDisputeRows.length === 0 && (
                <p className="py-4 text-[14px] text-[var(--muted)]">
                  No pending approvals or open disputes.
                </p>
              )}
          </div>
        </Card>

        <Card className="xl:col-span-6 flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <h2 className="font-display text-[24px] text-[var(--text)]">
              UPCOMING 5 MATCHES
            </h2>
            <Link
              href="/admin/schedule"
              className="label-caps text-[var(--accent)] hover:underline"
            >
              SCHEDULE MANAGER
            </Link>
          </div>
          <div className="flex flex-col gap-3">
            {metrics.upcomingMatches.map(({ match, teamA, teamB }) => (
              <MatchCard
                key={match.id}
                compact
                matchCode={match.match_code}
                roundLabel={`ROUND ${match.round}`}
                timeLabel={formatIstDateTime(match.scheduled_at)}
                status={match.status}
                teamAName={teamA?.name ?? "TBD"}
                teamBName={teamB?.name ?? "TBD"}
                scoreA={match.score_a}
                scoreB={match.score_b}
                winnerSide={
                  match.winner_id && match.winner_id === match.team_a_id
                    ? "a"
                    : match.winner_id && match.winner_id === match.team_b_id
                    ? "b"
                    : null
                }
              />
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminOverviewContent searchParams={searchParams} />
    </Suspense>
  );
}
