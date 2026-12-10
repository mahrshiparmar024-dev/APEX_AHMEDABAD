import type { Match, Team } from "@/types/database";
import type { GeneratedMatchDraft } from "./singleElimination";

/**
 * Generates Round Robin schedule using the Circle Method (Berger rotation).
 * Every pair plays exactly once. Handles odd team counts cleanly with a BYE slot.
 */
export function generateRoundRobinMatches(params: {
  tournamentId: string;
  codePrefix: string;
  seededTeams: Team[];
}): GeneratedMatchDraft[] {
  const { tournamentId, codePrefix, seededTeams } = params;
  if (seededTeams.length < 2) {
    throw new Error("At least 2 teams are required for round robin.");
  }

  const participants: Array<Team | null> = [...seededTeams];
  if (participants.length % 2 === 1) {
    participants.push(null); // BYE
  }

  const n = participants.length;
  const totalRounds = n - 1;
  const matchesPerRound = n / 2;
  const matches: GeneratedMatchDraft[] = [];

  const rotation = participants.slice(1);
  const fixed = participants[0];

  for (let round = 1; round <= totalRounds; round++) {
    const current = [fixed, ...rotation];
    let pos = 1;

    for (let i = 0; i < matchesPerRound; i++) {
      const a = current[i];
      const b = current[n - 1 - i];
      if (!a || !b) continue; // Skip BYE pairing

      matches.push({
        id: crypto.randomUUID(),
        match_code: `${codePrefix}-RR${round}-${String(pos).padStart(2, "0")}`,
        tournament_id: tournamentId,
        bracket_side: "round_robin",
        round,
        position: pos,
        team_a_id: a.id,
        team_b_id: b.id,
        score_a: 0,
        score_b: 0,
        winner_id: null,
        status: "scheduled",
        next_match_id: null,
        next_match_slot: null,
        loser_next_match_id: null,
        loser_next_match_slot: null,
      });
      pos++;
    }

    // Rotate clockwise: move last element to front of rotation array
    const last = rotation.pop()!;
    rotation.unshift(last);
  }

  return matches;
}

export interface LeaderboardRow {
  teamId: string;
  teamName: string;
  collegeCode: string;
  seed: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  scoreDiff: number;
  points: number;
}

/**
 * Computes standings: 3 points per win, 1 per draw, 0 per loss.
 * Tiebreakers: (1) Points, (2) Head-to-Head among tied teams, (3) Score difference, (4) Seed.
 */
export function computeLeaderboardStandings(params: {
  teams: Team[];
  matches: Match[];
  collegeCodesById: Record<string, string>;
}): LeaderboardRow[] {
  const { teams, matches, collegeCodesById } = params;

  const stats = new Map<string, LeaderboardRow>();
  for (const t of teams) {
    stats.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      collegeCode: collegeCodesById[t.college_id] ?? "—",
      seed: t.seed ?? 999,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      scoreDiff: 0,
      points: 0,
    });
  }

  const finishedMatches = matches.filter((m) =>
    ["completed", "forfeit"].includes(m.status)
  );

  for (const m of finishedMatches) {
    if (!m.team_a_id || !m.team_b_id) continue;
    const rowA = stats.get(m.team_a_id);
    const rowB = stats.get(m.team_b_id);
    if (!rowA || !rowB) continue;

    rowA.played += 1;
    rowB.played += 1;
    rowA.scoreDiff += m.score_a - m.score_b;
    rowB.scoreDiff += m.score_b - m.score_a;

    if (m.winner_id === m.team_a_id) {
      rowA.won += 1;
      rowA.points += 3;
      rowB.lost += 1;
    } else if (m.winner_id === m.team_b_id) {
      rowB.won += 1;
      rowB.points += 3;
      rowA.lost += 1;
    } else {
      rowA.drawn += 1;
      rowB.drawn += 1;
      rowA.points += 1;
      rowB.points += 1;
    }
  }

  const headToHeadWinner = (aId: string, bId: string): string | null => {
    const h2h = finishedMatches.filter(
      (m) =>
        (m.team_a_id === aId && m.team_b_id === bId) ||
        (m.team_a_id === bId && m.team_b_id === aId)
    );
    let netA = 0;
    for (const m of h2h) {
      if (m.winner_id === aId) netA += 1;
      else if (m.winner_id === bId) netA -= 1;
    }
    if (netA > 0) return aId;
    if (netA < 0) return bId;
    return null;
  };

  return Array.from(stats.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const h2h = headToHeadWinner(a.teamId, b.teamId);
    if (h2h === a.teamId) return -1;
    if (h2h === b.teamId) return 1;
    if (b.scoreDiff !== a.scoreDiff) return b.scoreDiff - a.scoreDiff;
    return a.seed - b.seed;
  });
}
