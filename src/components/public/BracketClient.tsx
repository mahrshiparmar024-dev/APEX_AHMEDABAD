"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { GitBranch, List } from "lucide-react";
import {
  BracketBoard,
  Button,
  Drawer,
  EmptyState,
  MatchCard,
  StatusPill,
  Tabs,
  type BracketMatchNodeData,
} from "@/components/ui";
import {
  useLiveTournamentData,
  type LiveTournamentSnapshot,
} from "@/lib/realtime/useLiveTournamentData";
import { formatIstDateTime } from "@/lib/utils/time";
import type { Match } from "@/types/database";

export function BracketClient({
  initial,
  initialGameSlug,
}: {
  initial: LiveTournamentSnapshot;
  initialGameSlug?: string;
}) {
  const { data, liveConnected } = useLiveTournamentData(initial);
  const initialGame =
    data.games.find((g) => g.slug === initialGameSlug)?.id ??
    data.games[0]?.id ??
    "";

  const [activeGameId, setActiveGameId] = useState(initialGame);
  const [viewMode, setViewMode] = useState<"bracket" | "list">("bracket");
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

  const teamsMap = useMemo(() => {
    const map: Record<string, string> = {};
    data.teams.forEach((t) => {
      map[t.id] = t.name;
    });
    return map;
  }, [data.teams]);

  const activeTournaments = useMemo(
    () => data.tournaments.filter((t) => t.game_id === activeGameId),
    [data.tournaments, activeGameId]
  );

  const activeMatches = useMemo(() => {
    const tIds = new Set(activeTournaments.map((t) => t.id));
    return data.matches.filter((m) => tIds.has(m.tournament_id));
  }, [data.matches, activeTournaments]);

  const rounds = useMemo(() => {
    const roundNums = Array.from(new Set(activeMatches.map((m) => m.round))).sort(
      (a, b) => a - b
    );
    return roundNums.map((r) => ({
      round: r,
      title: `ROUND ${String(r).padStart(2, "0")}`,
      matches: activeMatches
        .filter((m) => m.round === r)
        .sort((a, b) => a.position - b.position)
        .map<BracketMatchNodeData>((m) => ({
          id: m.id,
          matchCode: m.match_code,
          round: m.round,
          position: m.position,
          teamAName: m.team_a_id ? teamsMap[m.team_a_id] ?? "TBD" : "TBD",
          teamBName: m.team_b_id ? teamsMap[m.team_b_id] ?? "TBD" : "TBD",
          scoreA: m.score_a,
          scoreB: m.score_b,
          winnerSide:
            m.winner_id && m.winner_id === m.team_a_id
              ? "a"
              : m.winner_id && m.winner_id === m.team_b_id
              ? "b"
              : null,
          status: m.status,
          timeLabel: formatIstDateTime(m.scheduled_at),
        })),
    }));
  }, [activeMatches, teamsMap]);

  const drawerMatch: Match | null = useMemo(
    () => data.matches.find((m) => m.id === selectedMatchId) ?? null,
    [data.matches, selectedMatchId]
  );

  const drawerProofs = useMemo(
    () => data.matchProofs.filter((p) => p.match_id === selectedMatchId),
    [data.matchProofs, selectedMatchId]
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 font-mono-tabular text-[12px] text-[var(--muted)]">
          <span
            className={`w-2 h-2 rounded-full ${
              liveConnected ? "bg-[var(--accent)] animate-live-dot" : "bg-[var(--muted)]"
            }`}
            aria-hidden="true"
          />
          <span>{liveConnected ? "REALTIME SYNC ACTIVE" : "CONNECTING..."}</span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === "bracket" ? "primary" : "secondary"}
            onClick={() => setViewMode("bracket")}
          >
            <GitBranch className="w-4 h-4" aria-hidden="true" />
            Bracket View
          </Button>
          <Button
            variant={viewMode === "list" ? "primary" : "secondary"}
            onClick={() => setViewMode("list")}
          >
            <List className="w-4 h-4" aria-hidden="true" />
            List View
          </Button>
        </div>
      </div>

      <Tabs
        ariaLabel="Game brackets"
        activeId={activeGameId}
        onChange={setActiveGameId}
        items={data.games.map((g) => ({
          id: g.id,
          label: g.name,
        }))}
      />

      {activeMatches.length === 0 ? (
        <EmptyState message="Bracket for this title has not been published yet." />
      ) : viewMode === "bracket" ? (
        <BracketBoard
          rounds={rounds}
          onSelectMatch={(node) => setSelectedMatchId(node.id)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeMatches.map((m) => (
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
                m.winner_id && m.winner_id === m.team_a_id
                  ? "a"
                  : m.winner_id && m.winner_id === m.team_b_id
                  ? "b"
                  : null
              }
              onClick={() => setSelectedMatchId(m.id)}
            />
          ))}
        </div>
      )}

      {/* Match Detail Drawer */}
      <Drawer
        open={Boolean(drawerMatch)}
        onClose={() => setSelectedMatchId(null)}
        title={drawerMatch?.match_code ?? ""}
        subtitle={
          drawerMatch ? `ROUND ${drawerMatch.round} // ${drawerMatch.venue_label ?? "TBD"}` : undefined
        }
      >
        {drawerMatch && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <StatusPill status={drawerMatch.status} />
              <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                {formatIstDateTime(drawerMatch.scheduled_at)}
              </span>
            </div>

            <div className="border border-[var(--border)] bg-[var(--bg)] rounded-[var(--radius-sm)] divide-y divide-[var(--border)]">
              <div
                className={`p-4 flex items-center justify-between border-l-4 ${
                  drawerMatch.winner_id &&
                  drawerMatch.winner_id === drawerMatch.team_a_id
                    ? "border-l-[var(--accent)]"
                    : "border-l-transparent"
                }`}
              >
                <span className="font-display text-[26px] text-[var(--text)]">
                  {drawerMatch.team_a_id
                    ? teamsMap[drawerMatch.team_a_id] ?? "TBD"
                    : "TBD"}
                </span>
                <span className="font-mono-tabular text-[24px] font-medium">
                  {drawerMatch.score_a}
                </span>
              </div>
              <div
                className={`p-4 flex items-center justify-between border-l-4 ${
                  drawerMatch.winner_id &&
                  drawerMatch.winner_id === drawerMatch.team_b_id
                    ? "border-l-[var(--accent)]"
                    : "border-l-transparent"
                }`}
              >
                <span className="font-display text-[26px] text-[var(--text)]">
                  {drawerMatch.team_b_id
                    ? teamsMap[drawerMatch.team_b_id] ?? "TBD"
                    : "TBD"}
                </span>
                <span className="font-mono-tabular text-[24px] font-medium">
                  {drawerMatch.score_b}
                </span>
              </div>
            </div>

            {drawerMatch.map_scores.length > 0 && (
              <div>
                <p className="label-caps text-[var(--muted)] mb-2">
                  MAP BREAKDOWN
                </p>
                <div className="border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--bg)]">
                  {drawerMatch.map_scores.map((ms, i) => (
                    <div
                      key={i}
                      className="px-4 py-2.5 flex items-center justify-between font-mono-tabular text-[13px]"
                    >
                      <span>{ms.map}</span>
                      <span className="text-[var(--accent)]">
                        {ms.scoreA} - {ms.scoreB}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawerMatch.override_reason && (
              <div className="p-3 bg-[var(--bg)] border border-[var(--warning)] rounded-[var(--radius-sm)] text-[13px] text-[var(--text)]">
                <span className="label-caps text-[var(--warning)] block mb-1">
                  OFFICIAL NOTE
                </span>
                {drawerMatch.override_reason}
              </div>
            )}

            <div>
              <p className="label-caps text-[var(--muted)] mb-2">
                RESULT PROOF SCREENSHOTS ({drawerProofs.length})
              </p>
              {drawerProofs.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {drawerProofs.map((proof) => (
                    <div
                      key={proof.id}
                      className="border border-[var(--border)] bg-[var(--bg)] p-2 rounded-[var(--radius-sm)]"
                    >
                      <Image
                        src={proof.image_url}
                        alt={`Proof for ${drawerMatch.match_code}`}
                        width={800}
                        height={500}
                        unoptimized
                        className="w-full max-h-60 object-contain"
                      />
                      {proof.notes && (
                        <p className="text-[12px] text-[var(--muted)] mt-2">
                          {proof.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-[var(--muted)]">
                  No proof screenshots uploaded for this match yet.
                </p>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
