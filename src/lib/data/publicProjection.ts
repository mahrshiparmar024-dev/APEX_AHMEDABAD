import type { Team } from "@/types/database";
import type { LiveTournamentSnapshot } from "@/lib/realtime/useLiveTournamentData";

// Preserve the existing UI shape while never serializing private team fields.
export function publicTeam(team: Team): Team {
  return { id: team.id, college_id: team.college_id, game_id: team.game_id,
    name: team.name, tag: team.tag, status: team.status, seed: team.seed, created_at: team.created_at,
    captain_id: "", reject_reason: null, admin_notes: null, draft_step: 0,
    consent_accepted: false, captain_email_verified: false, submitted_at: null,
    reviewed_at: null, reviewed_by: null, updated_at: team.created_at };
}

export function publicSnapshot(snapshot: LiveTournamentSnapshot): LiveTournamentSnapshot {
  const tournaments = snapshot.tournaments.filter((t) => t.status !== "draft");
  const ids = new Set(tournaments.map((t) => t.id));
  const matches = snapshot.matches.filter((m) => ids.has(m.tournament_id))
    .map((m) => ({ ...m, referee_id: null, override_reason: null }));
  const matchIds = new Set(matches.map((m) => m.id));
  return { ...snapshot, tournaments, matches,
    teams: snapshot.teams.filter((t) => t.status === "approved").map(publicTeam),
    matchProofs: snapshot.matchProofs.filter((p) => matchIds.has(p.match_id)).map((p) => ({ ...p, uploaded_by: "", notes: null })),
    announcements: snapshot.announcements.filter((a) => a.scope !== "match").map((a) => ({ ...a, author_id: null })),
  };
}
