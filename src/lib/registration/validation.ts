import type { Game, Player, Team } from "@/types/database";

export interface PlayerInput {
  id?: string;
  is_captain: boolean;
  is_substitute: boolean;
  full_name: string;
  ingame_name: string;
  ingame_id: string;
  phone: string;
  email: string;
  id_doc_url: string | null;
}

export function checkTeamAvailability(
  teams: Team[],
  params: {
    name: string;
    collegeId: string;
    gameId: string;
    excludeTeamId?: string;
  }
): {
  nameTaken: boolean;
  collegeSlotTaken: boolean;
  conflictTeamName?: string;
} {
  const normalizedName = params.name.trim().toLowerCase();
  const activeStatuses = new Set(["pending", "approved", "waitlisted"]);

  const nameConflict = normalizedName
    ? teams.find(
        (t) =>
          t.id !== params.excludeTeamId &&
          t.game_id === params.gameId &&
          t.status !== "rejected" &&
          t.name.trim().toLowerCase() === normalizedName
      )
    : undefined;

  const collegeConflict =
    params.collegeId && params.gameId
      ? teams.find(
          (t) =>
            t.id !== params.excludeTeamId &&
            t.college_id === params.collegeId &&
            t.game_id === params.gameId &&
            activeStatuses.has(t.status)
        )
      : undefined;

  return {
    nameTaken: Boolean(nameConflict),
    collegeSlotTaken: Boolean(collegeConflict),
    conflictTeamName: collegeConflict?.name,
  };
}

export function validateRosterForGame(
  game: Game,
  players: PlayerInput[],
  requireDocs: boolean
): string[] {
  const errors: string[] = [];
  const starters = players.filter((p) => !p.is_substitute);
  const subs = players.filter((p) => p.is_substitute);
  const captains = players.filter((p) => p.is_captain);

  if (captains.length !== 1) {
    errors.push("Exactly one player must be marked as team captain.");
  }
  if (starters.length !== game.team_size) {
    errors.push(
      `${game.name} requires exactly ${game.team_size} starter(s); found ${starters.length}.`
    );
  }
  if (subs.length > game.subs_allowed) {
    errors.push(
      `${game.name} allows at most ${game.subs_allowed} substitute(s); found ${subs.length}.`
    );
  }

  const seenIgIds = new Set<string>();
  const seenEmails = new Set<string>();

  players.forEach((p, idx) => {
    const label = p.is_captain
      ? "Captain"
      : p.is_substitute
      ? `Substitute #${idx + 1}`
      : `Starter #${idx + 1}`;

    if (!p.full_name.trim()) errors.push(`${label}: Full name is required.`);
    if (!p.ingame_name.trim()) errors.push(`${label}: In-game name is required.`);
    if (!p.ingame_id.trim()) errors.push(`${label}: In-game ID is required.`);
    if (!/^\+?[\d\s-]+$/.test(p.phone.trim()) || !/^\d{10,15}$/.test(p.phone.replace(/\D/g, ""))) {
      errors.push(`${label}: Valid 10+ digit phone number is required.`);
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) {
      errors.push(`${label}: Valid email is required.`);
    }
    if (requireDocs && !p.id_doc_url) {
      errors.push(`${label}: College ID document upload is required.`);
    }

    const igKey = p.ingame_id.trim().toLowerCase();
    if (igKey) {
      if (seenIgIds.has(igKey)) {
        errors.push(`Duplicate In-Game ID "${p.ingame_id}" within the roster.`);
      }
      seenIgIds.add(igKey);
    }

    const emKey = p.email.trim().toLowerCase();
    if (emKey) {
      if (seenEmails.has(emKey)) {
        errors.push(`Duplicate email "${p.email}" within the roster.`);
      }
      seenEmails.add(emKey);
    }
  });

  return errors;
}

export interface DuplicateFlag {
  playerId: string;
  ingameId: string;
  conflictingTeamId: string;
  conflictingTeamName: string;
  reason: string;
}

export function detectDuplicatePlayers(
  targetTeamId: string,
  allTeams: Team[],
  allPlayers: Player[]
): DuplicateFlag[] {
  const activeTeamIds = new Set(
    allTeams
      .filter((t) => !["rejected", "disqualified"].includes(t.status))
      .map((t) => t.id)
  );
  const teamPlayers = allPlayers.filter((p) => p.team_id === targetTeamId);
  const flags: DuplicateFlag[] = [];

  for (const p of teamPlayers) {
    const igKey = p.ingame_id.trim().toLowerCase();
    const emailLower = p.email.trim().toLowerCase();

    for (const other of allPlayers) {
      if (other.team_id === targetTeamId || !activeTeamIds.has(other.team_id)) {
        continue;
      }
      const matchReason =
        other.ingame_id.trim().toLowerCase() === igKey
          ? `Same In-Game ID (${p.ingame_id})`
          : other.email.trim().toLowerCase() === emailLower
          ? `Same Email (${p.email})`
          : null;

      if (matchReason) {
        const conflictTeam = allTeams.find((t) => t.id === other.team_id);
        flags.push({
          playerId: p.id,
          ingameId: p.ingame_id,
          conflictingTeamId: other.team_id,
          conflictingTeamName: conflictTeam?.name ?? "Unknown Team",
          reason: matchReason,
        });
      }
    }
  }

  return flags;
}
