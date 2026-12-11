"use client";

import React, { useMemo, useState } from "react";
import { CalendarPlus } from "lucide-react";
import { EmptyState, Select, StatusPill } from "@/components/ui";
import {
  useLiveTournamentData,
  type LiveTournamentSnapshot,
} from "@/lib/realtime/useLiveTournamentData";
import { formatIstDate, formatIstDateTime } from "@/lib/utils/time";

export function ScheduleClient({
  initial,
}: {
  initial: LiveTournamentSnapshot;
}) {
  const { data } = useLiveTournamentData(initial);
  const [gameFilter, setGameFilter] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");

  const tournamentGameMap = useMemo(() => {
    const m: Record<string, string> = {};
    data.tournaments.forEach((t) => {
      m[t.id] = t.game_id;
    });
    return m;
  }, [data.tournaments]);

  const gameNameMap = useMemo(() => {
    const m: Record<string, string> = {};
    data.games.forEach((g) => {
      m[g.id] = g.name;
    });
    return m;
  }, [data.games]);

  const teamsMap = useMemo(() => {
    const m: Record<string, { name: string; collegeId: string }> = {};
    data.teams.forEach((t) => {
      m[t.id] = { name: t.name, collegeId: t.college_id };
    });
    return m;
  }, [data.teams]);

  const uniqueDays = useMemo(() => {
    const set = new Set<string>();
    data.matches.forEach((m) => {
      if (m.scheduled_at) set.add(formatIstDate(m.scheduled_at));
    });
    return Array.from(set);
  }, [data.matches]);

  const filteredMatches = useMemo(() => {
    return data.matches
      .filter((m) => {
        const gId = tournamentGameMap[m.tournament_id];
        if (gameFilter && gId !== gameFilter) return false;
        if (dayFilter && formatIstDate(m.scheduled_at) !== dayFilter) return false;
        if (collegeFilter) {
          const ca = m.team_a_id ? teamsMap[m.team_a_id]?.collegeId : null;
          const cb = m.team_b_id ? teamsMap[m.team_b_id]?.collegeId : null;
          if (ca !== collegeFilter && cb !== collegeFilter) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ta = a.scheduled_at ? new Date(a.scheduled_at).getTime() : Infinity;
        const tb = b.scheduled_at ? new Date(b.scheduled_at).getTime() : Infinity;
        return ta - tb;
      });
  }, [
    data.matches,
    tournamentGameMap,
    gameFilter,
    dayFilter,
    collegeFilter,
    teamsMap,
  ]);

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[var(--surface)] border border-[var(--border)] p-4 rounded-[var(--radius-sm)]">
        <Select
          label="Filter by Game"
          value={gameFilter}
          onChange={(e) => setGameFilter(e.target.value)}
          placeholder="All Games"
          options={data.games.map((g) => ({ value: g.id, label: g.name }))}
        />
        <Select
          label="Filter by Day (IST)"
          value={dayFilter}
          onChange={(e) => setDayFilter(e.target.value)}
          placeholder="All Days"
          options={uniqueDays.map((d) => ({ value: d, label: d }))}
        />
        <Select
          label="Filter by College"
          value={collegeFilter}
          onChange={(e) => setCollegeFilter(e.target.value)}
          placeholder="All 9 Colleges"
          options={data.colleges.map((c) => ({
            value: c.id,
            label: `${c.short_code} — ${c.name}`,
          }))}
        />
      </div>

      {filteredMatches.length === 0 ? (
        <EmptyState message="No matches match the selected schedule filters." />
      ) : (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[var(--radius-sm)] divide-y divide-[var(--border)]">
          {filteredMatches.map((m) => {
            const gameId = tournamentGameMap[m.tournament_id];
            const gameName = gameNameMap[gameId] ?? "TITLE";
            const teamA = m.team_a_id ? teamsMap[m.team_a_id]?.name ?? "TBD" : "TBD";
            const teamB = m.team_b_id ? teamsMap[m.team_b_id]?.name ?? "TBD" : "TBD";

            return (
              <div
                key={m.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono-tabular text-[13px] text-[var(--accent)]">
                      {m.match_code}
                    </span>
                    <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                      {gameName} {"//"} ROUND {m.round}
                    </span>
                    <StatusPill status={m.status} />
                  </div>
                  <p className="font-display text-[26px] text-[var(--text)] mt-1">
                    {teamA}{" "}
                    <span className="text-[var(--muted)] font-mono-tabular text-[16px]">
                      ({m.score_a} - {m.score_b})
                    </span>{" "}
                    {teamB}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <div className="text-left lg:text-right font-mono-tabular text-[13px]">
                    <p className="text-[var(--text)]">
                      {formatIstDateTime(m.scheduled_at)}
                    </p>
                    <p className="text-[var(--muted)] text-[12px]">
                      {m.venue_label ?? "TBD VENUE"}
                    </p>
                  </div>

                  {m.scheduled_at && (
                    <a
                      href={`/api/matches/${m.id}/ics`}
                      download={`${m.match_code.toLowerCase()}.ics`}
                      className="inline-flex items-center gap-2 h-11 px-4 border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text)] hover:text-[var(--accent)] rounded-[var(--radius-sm)] label-caps shrink-0"
                    >
                      <CalendarPlus className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                      Add .ICS
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
