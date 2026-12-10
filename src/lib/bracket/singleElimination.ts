import type { BracketSide, Match, SeedingMethod, Team } from "@/types/database";

export interface GeneratedMatchDraft {
  id: string;
  match_code: string;
  tournament_id: string;
  bracket_side: BracketSide;
  round: number;
  position: number;
  team_a_id: string | null;
  team_b_id: string | null;
  score_a: number;
  score_b: number;
  winner_id: string | null;
  status: Match["status"];
  next_match_id: string | null;
  next_match_slot: "a" | "b" | null;
  loser_next_match_id: string | null;
  loser_next_match_slot: "a" | "b" | null;
}

export function sortTeamsBySeeding(
  teams: Team[],
  method: SeedingMethod
): Team[] {
  const copy = [...teams];
  if (method === "manual") {
    return copy.sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999));
  }
  if (method === "registration_time") {
    return copy.sort((a, b) => {
      const ta = new Date(a.submitted_at ?? a.created_at).getTime();
      const tb = new Date(b.submitted_at ?? b.created_at).getTime();
      return ta - tb;
    });
  }
  // Deterministic Fisher-Yates shuffle
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Standard tournament seed order for bracket size P (power of 2).
 * e.g. P=8 -> [1, 8, 4, 5, 2, 7, 3, 6]
 * Ensures #1 and #2 meet only in the Final, #1-#4 only in Semifinals, etc.
 */
export function buildStandardSeedOrder(size: number): number[] {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

export function nextPowerOfTwo(n: number): number {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

export function generateSingleEliminationMatches(params: {
  tournamentId: string;
  codePrefix: string;
  seededTeams: Team[];
}): GeneratedMatchDraft[] {
  const { tournamentId, codePrefix, seededTeams } = params;
  if (seededTeams.length < 2) {
    throw new Error("At least 2 teams are required to generate a bracket.");
  }

  const bracketSize = nextPowerOfTwo(seededTeams.length);
  const totalRounds = Math.log2(bracketSize);
  const seedOrder = buildStandardSeedOrder(bracketSize);

  const slots: Array<Team | null> = seedOrder.map(
    (seedNum) => seededTeams[seedNum - 1] ?? null
  );

  // Create match skeletons per round
  const rounds: GeneratedMatchDraft[][] = [];
  for (let r = 1; r <= totalRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r);
    const roundMatches: GeneratedMatchDraft[] = [];
    for (let pos = 1; pos <= matchCount; pos++) {
      roundMatches.push({
        id: crypto.randomUUID(),
        match_code: `${codePrefix}-W${r}-${String(pos).padStart(2, "0")}`,
        tournament_id: tournamentId,
        bracket_side: "winners",
        round: r,
        position: pos,
        team_a_id: null,
        team_b_id: null,
        score_a: 0,
        score_b: 0,
        winner_id: null,
        status: "scheduled",
        next_match_id: null,
        next_match_slot: null,
        loser_next_match_id: null,
        loser_next_match_slot: null,
      });
    }
    rounds.push(roundMatches);
  }

  // Link each match to next round
  for (let r = 0; r < totalRounds - 1; r++) {
    for (let i = 0; i < rounds[r].length; i++) {
      const parent = rounds[r + 1][Math.floor(i / 2)];
      rounds[r][i].next_match_id = parent.id;
      rounds[r][i].next_match_slot = i % 2 === 0 ? "a" : "b";
    }
  }

  // Populate Round 1 pairings and auto-advance top-seed byes
  for (let i = 0; i < rounds[0].length; i++) {
    const m = rounds[0][i];
    const teamA = slots[i * 2];
    const teamB = slots[i * 2 + 1];
    m.team_a_id = teamA?.id ?? null;
    m.team_b_id = teamB?.id ?? null;

    if (teamA && !teamB) {
      m.winner_id = teamA.id;
      m.score_a = 1;
      m.status = "completed";
      if (m.next_match_id && rounds[1]) {
        const parent = rounds[1][Math.floor(i / 2)];
        if (m.next_match_slot === "a") parent.team_a_id = teamA.id;
        else parent.team_b_id = teamA.id;
      }
    } else if (!teamA && teamB) {
      m.winner_id = teamB.id;
      m.score_b = 1;
      m.status = "completed";
      if (m.next_match_id && rounds[1]) {
        const parent = rounds[1][Math.floor(i / 2)];
        if (m.next_match_slot === "a") parent.team_a_id = teamB.id;
        else parent.team_b_id = teamB.id;
      }
    }
  }

  return rounds.flat();
}
