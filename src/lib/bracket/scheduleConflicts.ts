import type { Match } from "@/types/database";

export interface ScheduleConflict {
  type: "team_overlap" | "referee_double_booked";
  conflictingMatchCode: string;
  detail: string;
}

const DEFAULT_MATCH_WINDOW_MS = 60 * 60 * 1000; // 60 minutes

export function detectScheduleConflicts(params: {
  candidateMatch: {
    id: string;
    team_a_id: string | null;
    team_b_id: string | null;
    referee_id: string | null;
    scheduled_at: string | null;
  };
  allMatches: Match[];
  windowMs?: number;
}): ScheduleConflict[] {
  const { candidateMatch, allMatches, windowMs = DEFAULT_MATCH_WINDOW_MS } = params;
  if (!candidateMatch.scheduled_at) return [];
  const targetTime = new Date(candidateMatch.scheduled_at).getTime();
  if (Number.isNaN(targetTime)) return [];

  const conflicts: ScheduleConflict[] = [];

  for (const other of allMatches) {
    if (other.id === candidateMatch.id || !other.scheduled_at) continue;
    if (["completed", "forfeit"].includes(other.status)) continue;

    const otherTime = new Date(other.scheduled_at).getTime();
    if (Number.isNaN(otherTime)) continue;

    if (Math.abs(targetTime - otherTime) >= windowMs) continue;

    const candidateTeams = [
      candidateMatch.team_a_id,
      candidateMatch.team_b_id,
    ].filter(Boolean) as string[];
    const otherTeams = [other.team_a_id, other.team_b_id].filter(
      Boolean
    ) as string[];

    const sharedTeam = candidateTeams.find((tid) => otherTeams.includes(tid));
    if (sharedTeam) {
      conflicts.push({
        type: "team_overlap",
        conflictingMatchCode: other.match_code,
        detail: `Team is already scheduled in ${other.match_code} within 60 minutes.`,
      });
    }

    if (
      candidateMatch.referee_id &&
      other.referee_id &&
      candidateMatch.referee_id === other.referee_id
    ) {
      conflicts.push({
        type: "referee_double_booked",
        conflictingMatchCode: other.match_code,
        detail: `Assigned referee is already booked on ${other.match_code} within 60 minutes.`,
      });
    }
  }

  return conflicts;
}
