import type { Profile, Team, Match, Tournament } from "@/types/database";

export function canReadTeam(profile: Profile, team: Team): boolean {
  return profile.id === team.captain_id || profile.role === "super_admin" ||
    (profile.role === "college_coordinator" && Boolean(profile.college_id) && profile.college_id === team.college_id);
}

export function captainActionError(match: Match, tournament: Tournament | undefined, action: string, now = Date.now()): string | null {
  if (action === "check_in") {
    const start = Date.parse(match.scheduled_at ?? "");
    if (!["scheduled", "check_in"].includes(match.status) || !Number.isFinite(start) ||
      now < start - (tournament?.checkin_minutes ?? 15) * 60000 || now >= start) {
      return "Check-in is only available during the scheduled check-in window.";
    }
  } else if (action === "confirm_result") {
    if (match.status !== "awaiting_confirmation" || !match.winner_id ||
      ![match.team_a_id, match.team_b_id].includes(match.winner_id)) return "No result is awaiting confirmation.";
  } else return "Unsupported action.";
  return null;
}

export function resultError(match: Match, scoreA: number, scoreB: number, winnerId: string | null): string | null {
  if (![scoreA, scoreB].every((score) => Number.isInteger(score) && score >= 0 && score <= 10000)) return "Scores must be non-negative integers.";
  if (!match.team_a_id || !match.team_b_id || match.team_a_id === match.team_b_id) return "Both match participants are required.";
  if (scoreA === scoreB) return "A decisive result is required.";
  if (winnerId !== (scoreA > scoreB ? match.team_a_id : match.team_b_id)) return "Winner must match the scores and participants.";
  return null;
}

export function ownedDocument(url: string | null | undefined, owner: string): boolean {
  return !url || new RegExp(`^/api/uploads/player-ids/${owner}/[a-zA-Z0-9_-]+\\.(jpg|png|pdf)$`).test(url);
}
