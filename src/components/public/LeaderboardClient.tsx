"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { EmptyState, Tabs } from "@/components/ui";
import { computeLeaderboardStandings } from "@/lib/bracket/roundRobin";
import {
  useLiveTournamentData,
  type LiveTournamentSnapshot,
} from "@/lib/realtime/useLiveTournamentData";

export function LeaderboardClient({
  initial,
}: {
  initial: LiveTournamentSnapshot;
}) {
  const { data, liveConnected } = useLiveTournamentData(initial);
  const [activeGameId, setActiveGameId] = useState(data.games[0]?.id ?? "");

  const collegeCodes = useMemo(() => {
    const m: Record<string, string> = {};
    data.colleges.forEach((c) => {
      m[c.id] = c.short_code;
    });
    return m;
  }, [data.colleges]);

  const rows = useMemo(() => {
    const gameTeams = data.teams.filter(
      (t) => t.game_id === activeGameId && t.status === "approved"
    );
    const tIds = new Set(
      data.tournaments
        .filter((tr) => tr.game_id === activeGameId)
        .map((tr) => tr.id)
    );
    const gameMatches = data.matches.filter((m) => tIds.has(m.tournament_id));

    return computeLeaderboardStandings({
      teams: gameTeams,
      matches: gameMatches,
      collegeCodesById: collegeCodes,
    });
  }, [data, activeGameId, collegeCodes]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 font-mono-tabular text-[12px] text-[var(--muted)]">
          <span
            className={`w-2 h-2 rounded-full ${
              liveConnected ? "bg-[var(--accent)] animate-live-dot" : "bg-[var(--muted)]"
            }`}
            aria-hidden="true"
          />
          <span>LIVE STANDINGS // WIN = 3 PTS / DRAW = 1 PT</span>
        </div>
      </div>

      <Tabs
        ariaLabel="Game leaderboards"
        activeId={activeGameId}
        onChange={setActiveGameId}
        items={data.games.map((g) => ({ id: g.id, label: g.name }))}
      />

      {rows.length === 0 ? (
        <EmptyState message="No approved squads in this discipline yet." />
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label="Tournament leaderboard"
          className="overflow-x-auto border border-[var(--border)] bg-[var(--surface)] rounded-[var(--radius-sm)]"
        >
          <table className="w-full border-collapse text-left min-w-[600px]">
            <caption className="visually-hidden">Game leaderboard standings</caption>
            <thead className="bg-[var(--bg)] border-b border-[var(--border)]">
              <tr className="h-12 label-caps text-[var(--muted)]">
                <th scope="col" className="px-4 text-right w-20">
                  RANK
                </th>
                <th scope="col" className="px-4">
                  TEAM
                </th>
                <th scope="col" className="px-4">
                  COLLEGE
                </th>
                <th scope="col" className="px-4 text-right">
                  PLAYED
                </th>
                <th scope="col" className="px-4 text-right">
                  WON
                </th>
                <th scope="col" className="px-4 text-right">
                  LOST
                </th>
                <th scope="col" className="px-4 text-right">
                  POINTS
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const rank = index + 1;
                const isTopThree = rank <= 3;

                return (
                  <tr
                    key={row.teamId}
                    className={`h-12 border-b border-[var(--border)] last:border-b-0 ${
                      index % 2 === 0 ? "bg-[var(--surface)]" : "bg-[var(--surface-2)]"
                    }`}
                  >
                    <td
                      className={`px-4 text-right font-mono-tabular font-medium border-l-4 ${
                        isTopThree
                          ? "border-l-[var(--accent)] text-[var(--accent)]"
                          : "border-l-transparent text-[var(--muted)]"
                      }`}
                    >
                      {String(rank).padStart(2, "0")}
                    </td>
                    <td className="px-4">
                      <Link
                        href={`/teams/${row.teamId}`}
                        className="font-display text-[20px] text-[var(--text)] hover:text-[var(--accent)]"
                      >
                        {row.teamName}
                      </Link>
                    </td>
                    <td className="px-4 font-mono-tabular text-[12px] text-[var(--muted)]">
                      {row.collegeCode}
                    </td>
                    <td className="px-4 text-right font-mono-tabular text-[14px]">
                      {row.played}
                    </td>
                    <td className="px-4 text-right font-mono-tabular text-[14px]">
                      {row.won}
                    </td>
                    <td className="px-4 text-right font-mono-tabular text-[14px]">
                      {row.lost}
                    </td>
                    <td className="px-4 text-right font-mono-tabular text-[16px] font-medium text-[var(--accent)]">
                      {row.points}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
