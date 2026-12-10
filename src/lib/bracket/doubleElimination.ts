import type { Team } from "@/types/database";
import {
  generateSingleEliminationMatches,
  nextPowerOfTwo,
  type GeneratedMatchDraft,
} from "./singleElimination";

export function generateDoubleEliminationMatches(params: {
  tournamentId: string;
  codePrefix: string;
  seededTeams: Team[];
}): GeneratedMatchDraft[] {
  const { tournamentId, codePrefix, seededTeams } = params;
  if (seededTeams.length < 2) {
    throw new Error("At least 2 teams are required for double elimination.");
  }

  const bracketSize = nextPowerOfTwo(seededTeams.length);
  const wRoundsCount = Math.log2(bracketSize);

  // 1. Winners Bracket
  const winnersMatches = generateSingleEliminationMatches({
    tournamentId,
    codePrefix,
    seededTeams,
  });

  // Group Winners matches by round
  const winnersByRound: GeneratedMatchDraft[][] = [];
  for (let r = 1; r <= wRoundsCount; r++) {
    winnersByRound.push(
      winnersMatches
        .filter((m) => m.round === r)
        .sort((a, b) => a.position - b.position)
    );
  }

  // 2. Losers Bracket: 2 * (wRoundsCount - 1) rounds (minimum 1 if 2 teams)
  const losersByRound: GeneratedMatchDraft[][] = [];
  const totalLoserRounds = Math.max(1, (wRoundsCount - 1) * 2);

  for (let lr = 1; lr <= totalLoserRounds; lr++) {
    // Round 1 receives half of W1 losers; even rounds consolidate or receive drops
    const pairPhase = Math.ceil(lr / 2);
    const matchCount = Math.max(1, bracketSize / Math.pow(2, pairPhase + 1));
    const list: GeneratedMatchDraft[] = [];
    for (let pos = 1; pos <= matchCount; pos++) {
      list.push({
        id: crypto.randomUUID(),
        match_code: `${codePrefix}-L${lr}-${String(pos).padStart(2, "0")}`,
        tournament_id: tournamentId,
        bracket_side: "losers",
        round: lr,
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
    losersByRound.push(list);
  }

  // Link Losers internal progression
  for (let lrIdx = 0; lrIdx < losersByRound.length - 1; lrIdx++) {
    const curr = losersByRound[lrIdx];
    const next = losersByRound[lrIdx + 1];
    if (curr.length === next.length) {
      // Drop-down round: winner feeds slot 'a', slot 'b' receives Winners drop-down
      curr.forEach((m, idx) => {
        m.next_match_id = next[idx].id;
        m.next_match_slot = "a";
      });
    } else {
      // Consolidation round: 2 -> 1
      curr.forEach((m, idx) => {
        m.next_match_id = next[Math.floor(idx / 2)].id;
        m.next_match_slot = idx % 2 === 0 ? "a" : "b";
      });
    }
  }

  // Wire Winners losers -> Losers Bracket
  if (wRoundsCount >= 2 && losersByRound.length > 0) {
    // W1 losers -> L1
    winnersByRound[0].forEach((wm, idx) => {
      const target = losersByRound[0][Math.floor(idx / 2)];
      if (target) {
        wm.loser_next_match_id = target.id;
        wm.loser_next_match_slot = idx % 2 === 0 ? "a" : "b";
      }
    });

    // W2..W(k) losers -> even Losers rounds (L2, L4, ...) into slot 'b'
    for (let wr = 1; wr < wRoundsCount; wr++) {
      const lrIdx = wr * 2 - 1;
      const targetRound = losersByRound[lrIdx];
      if (!targetRound) continue;
      // Reverse drop order to avoid immediate rematches
      const reversedTargets = [...targetRound].reverse();
      winnersByRound[wr].forEach((wm, idx) => {
        const target = reversedTargets[idx] ?? targetRound[idx];
        if (target) {
          wm.loser_next_match_id = target.id;
          wm.loser_next_match_slot = "b";
        }
      });
    }
  }

  // 3. Grand Final (GF1) + Conditional Bracket Reset (GF2)
  const gf1: GeneratedMatchDraft = {
    id: crypto.randomUUID(),
    match_code: `${codePrefix}-GF-01`,
    tournament_id: tournamentId,
    bracket_side: "grand_final",
    round: 1,
    position: 1,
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
  };

  const gf2: GeneratedMatchDraft = {
    id: crypto.randomUUID(),
    match_code: `${codePrefix}-GF-RESET`,
    tournament_id: tournamentId,
    bracket_side: "grand_final",
    round: 2,
    position: 1,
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
  };

  const winnersFinal = winnersByRound[winnersByRound.length - 1][0];
  winnersFinal.next_match_id = gf1.id;
  winnersFinal.next_match_slot = "a";

  const losersFinal = losersByRound[losersByRound.length - 1][0];
  if (losersFinal) {
    losersFinal.next_match_id = gf1.id;
    losersFinal.next_match_slot = "b";
  }

  gf1.next_match_id = gf2.id;
  gf1.next_match_slot = "a";

  return [...winnersMatches, ...losersByRound.flat(), gf1, gf2];
}
