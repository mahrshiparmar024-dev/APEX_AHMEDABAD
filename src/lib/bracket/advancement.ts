import type { SeedDatabaseState } from "@/lib/data/seedData";
import type { MapScore, MatchStatus, UserRole } from "@/types/database";

/**
 * Atomically updates a match result, propagates winner to next_match_id,
 * drops loser to loser_next_match_id (Double Elimination), triggers Grand Final
 * bracket reset if Losers Champ wins GF1, and appends an audit_log entry.
 */
export function applyMatchAdvancementInMemory(
  draft: SeedDatabaseState,
  params: {
    matchId: string;
    winnerId: string | null;
    scoreA: number;
    scoreB: number;
    mapScores?: MapScore[];
    status: MatchStatus;
    actorId: string | null;
    actorRole?: UserRole | null;
    reason?: string | null;
    actionName?: string;
  }
): void {
  const match = draft.matches.find((m) => m.id === params.matchId);
  if (!match) {
    throw new Error(`Match ${params.matchId} not found`);
  }

  if (
    params.winnerId &&
    params.winnerId !== match.team_a_id &&
    params.winnerId !== match.team_b_id
  ) {
    throw new Error("Winner must be one of the match participants.");
  }

  const loserId =
    params.winnerId === match.team_a_id
      ? match.team_b_id
      : params.winnerId === match.team_b_id
      ? match.team_a_id
      : null;

  match.score_a = params.scoreA;
  match.score_b = params.scoreB;
  if (params.mapScores) match.map_scores = params.mapScores;
  match.winner_id = params.winnerId;
  match.status = params.status;
  if (params.reason) match.override_reason = params.reason;
  match.updated_at = new Date().toISOString();

  // Grand Final Bracket Reset handling (Double Elimination GF1)
  if (match.bracket_side === "grand_final" && match.round === 1 && match.next_match_id) {
    const gfReset = draft.matches.find((m) => m.id === match.next_match_id);
    if (gfReset) {
      if (params.winnerId === match.team_b_id && match.team_a_id && match.team_b_id) {
        // Losers bracket champion won GF1 -> trigger GF2 reset
        gfReset.team_a_id = match.team_a_id;
        gfReset.team_b_id = match.team_b_id;
        gfReset.status = "scheduled";
      } else {
        // Winners bracket champion won GF1 -> no reset needed
        gfReset.status = "completed";
        gfReset.winner_id = params.winnerId;
        gfReset.override_reason = "No bracket reset required (Winners Champion won GF1)";
      }
      gfReset.updated_at = new Date().toISOString();
    }
  } else {
    if (params.winnerId && match.next_match_id) {
      const nextMatch = draft.matches.find((m) => m.id === match.next_match_id);
      if (nextMatch) {
        if (match.next_match_slot === "a") nextMatch.team_a_id = params.winnerId;
        if (match.next_match_slot === "b") nextMatch.team_b_id = params.winnerId;
        nextMatch.updated_at = new Date().toISOString();
      }
    }

    if (loserId && match.loser_next_match_id) {
      const loserMatch = draft.matches.find(
        (m) => m.id === match.loser_next_match_id
      );
      if (loserMatch) {
        if (match.loser_next_match_slot === "a") loserMatch.team_a_id = loserId;
        if (match.loser_next_match_slot === "b") loserMatch.team_b_id = loserId;
        loserMatch.updated_at = new Date().toISOString();
      }
    }
  }

  draft.auditLog.unshift({
    id: crypto.randomUUID(),
    actor_id: params.actorId,
    actor_role: params.actorRole ?? null,
    action: params.actionName ?? "match.advance_winner",
    entity_type: "match",
    entity_id: match.id,
    reason: params.reason ?? null,
    metadata: {
      matchCode: match.match_code,
      winnerId: params.winnerId,
      scoreA: params.scoreA,
      scoreB: params.scoreB,
      status: params.status,
    },
    created_at: new Date().toISOString(),
  });
}

export function processCheckInCutoffsInMemory(
  draft: SeedDatabaseState,
  nowMs: number = Date.now()
): number {
  let processed = 0;
  for (const m of draft.matches) {
    if (
      !["scheduled", "check_in"].includes(m.status) ||
      !m.scheduled_at ||
      !m.team_a_id ||
      !m.team_b_id
    ) {
      continue;
    }

    const cutoffMs = new Date(m.scheduled_at).getTime();
    if (Number.isNaN(cutoffMs) || cutoffMs > nowMs) continue;

    const aIn = Boolean(m.team_a_checked_in_at);
    const bIn = Boolean(m.team_b_checked_in_at);

    if (aIn && !bIn) {
      applyMatchAdvancementInMemory(draft, {
        matchId: m.id,
        winnerId: m.team_a_id,
        scoreA: 1,
        scoreB: 0,
        status: "forfeit",
        actorId: null,
        reason: "Auto-forfeit: Team B missed check-in cutoff",
        actionName: "match.auto_forfeit",
      });
      processed += 1;
    } else if (!aIn && bIn) {
      applyMatchAdvancementInMemory(draft, {
        matchId: m.id,
        winnerId: m.team_b_id,
        scoreA: 0,
        scoreB: 1,
        status: "forfeit",
        actorId: null,
        reason: "Auto-forfeit: Team A missed check-in cutoff",
        actionName: "match.auto_forfeit",
      });
      processed += 1;
    } else if (!aIn && !bIn) {
      applyMatchAdvancementInMemory(draft, {
        matchId: m.id,
        winnerId: null,
        scoreA: 0,
        scoreB: 0,
        status: "forfeit",
        actorId: null,
        reason: "Double forfeit: neither team checked in before cutoff",
        actionName: "match.double_forfeit",
      });
      processed += 1;
    }
  }
  return processed;
}
