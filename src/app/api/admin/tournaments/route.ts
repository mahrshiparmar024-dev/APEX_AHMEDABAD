import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import {
  sortTeamsBySeeding,
  generateSingleEliminationMatches,
  type GeneratedMatchDraft,
} from "@/lib/bracket/singleElimination";
import { generateDoubleEliminationMatches } from "@/lib/bracket/doubleElimination";
import { generateRoundRobinMatches } from "@/lib/bracket/roundRobin";
import { sendMatchAssignmentEmails } from "@/lib/notifications/matchEmails";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import type {
  Match,
  SeedingMethod,
  Tournament,
  TournamentFormat,
} from "@/types/database";

type TournamentBody =
  | {
      action: "create";
      gameId: string;
      name: string;
      format: TournamentFormat;
      bestOf: 1 | 3 | 5;
      teamCap: number;
      seedingMethod: SeedingMethod;
      checkinMinutes: number;
      startsAt?: string;
    }
  | {
      action: "preview_bracket" | "generate_bracket";
      tournamentId: string;
      seedingMethod?: SeedingMethod;
    };

function buildMatchesForFormat(
  tournament: Tournament,
  codePrefix: string,
  seededTeams: ReturnType<typeof sortTeamsBySeeding>
): GeneratedMatchDraft[] {
  if (tournament.format === "single_elimination") {
    return generateSingleEliminationMatches({
      tournamentId: tournament.id,
      codePrefix,
      seededTeams,
    });
  }
  if (tournament.format === "double_elimination") {
    return generateDoubleEliminationMatches({
      tournamentId: tournament.id,
      codePrefix,
      seededTeams,
    });
  }
  return generateRoundRobinMatches({
    tournamentId: tournament.id,
    codePrefix,
    seededTeams,
  });
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await readValidatedJson(request, "admin/tournaments")) as TournamentBody | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid payload." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const store = await loadDatabaseState();

  if (body.action === "create") {
    const game = store.games.find((g) => g.id === body.gameId);
    if (!game || !body.name?.trim()) {
      return NextResponse.json(
        { error: "Valid game and tournament name are required." },
        { status: 400 }
      );
    }

    const created: Tournament = {
      id: crypto.randomUUID(),
      game_id: body.gameId,
      name: body.name.trim().toUpperCase(),
      format: body.format,
      best_of: body.bestOf,
      team_cap: Math.max(2, Number(body.teamCap) || 16),
      seeding_method: body.seedingMethod,
      checkin_minutes: Math.max(5, Number(body.checkinMinutes) || 15),
      status: "registration_open",
      starts_at: body.startsAt || null,
      created_at: now,
    };

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { error } = await db.from("tournaments").insert(created);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "tournament.created",
        entity_type: "tournament",
        entity_id: created.id,
        reason: `Created ${created.name} (${created.format})`,
        metadata: { game: game.name },
      });
    } else {
      mutateLocalStore((draft) => {
        draft.tournaments.push(created);
        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "tournament.created",
          entity_type: "tournament",
          entity_id: created.id,
          reason: `Created ${created.name} (${created.format})`,
          metadata: { game: game.name },
          created_at: now,
        });
      });
    }

    return NextResponse.json({ tournament: created });
  }

  const tournament = store.tournaments.find((t) => t.id === body.tournamentId);
  if (!tournament) {
    return NextResponse.json(
      { error: "Tournament not found." },
      { status: 404 }
    );
  }
  const game = store.games.find((g) => g.id === tournament.game_id)!;
  const approvedTeams = store.teams
    .filter((t) => t.game_id === tournament.game_id && t.status === "approved")
    .slice(0, tournament.team_cap);

  if (approvedTeams.length < 2) {
    return NextResponse.json(
      { error: `Need at least 2 approved ${game.name} teams to build a bracket.` },
      { status: 400 }
    );
  }

  const method = body.seedingMethod ?? tournament.seeding_method;
  const seeded = sortTeamsBySeeding(approvedTeams, method);
  const codePrefix = `${game.slug.toUpperCase().slice(0, 4)}-${tournament.id.slice(0, 8)}`;
  const drafts = buildMatchesForFormat(tournament, codePrefix, seeded);

  if (body.action === "preview_bracket") {
    const teamNames: Record<string, string> = {};
    seeded.forEach((t) => {
      teamNames[t.id] = t.name;
    });
    return NextResponse.json({
      seededTeams: seeded.map((t, idx) => ({
        id: t.id,
        name: t.name,
        seed: idx + 1,
      })),
      previewMatches: drafts.map((m) => ({
        match_code: m.match_code,
        bracket_side: m.bracket_side,
        round: m.round,
        position: m.position,
        teamA: m.team_a_id ? teamNames[m.team_a_id] ?? "TBD" : "BYE / TBD",
        teamB: m.team_b_id ? teamNames[m.team_b_id] ?? "TBD" : "BYE / TBD",
        status: m.status,
      })),
    });
  }

  if (body.action === "generate_bracket") {
    if (store.matches.some((m) => m.tournament_id === body.tournamentId &&
      (["check_in", "live", "awaiting_confirmation", "disputed", "forfeit"].includes(m.status) ||
       m.team_a_checked_in_at || m.team_b_checked_in_at || (m.status === "completed" && m.team_a_id && m.team_b_id))))
      return NextResponse.json({ error: "Bracket replacement is locked after play starts." }, { status: 409 });

    const baseTime = tournament.starts_at
      ? new Date(tournament.starts_at).getTime()
      : Date.now() + 24 * 60 * 60 * 1000;

    const fullMatches: Match[] = drafts.map((d, idx) => ({
      ...d,
      map_scores: [],
      scheduled_at: new Date(
        baseTime + (d.round - 1) * 3 * 3600 * 1000 + idx * 1800 * 1000
      ).toISOString(),
      venue_label: "Online / Mumbai Lobby",
      referee_id: store.profiles.find((p) => p.role === "referee")?.id ?? null,
      team_a_checked_in_at: null,
      team_b_checked_in_at: null,
      team_a_confirmed: false,
      team_b_confirmed: false,
      override_reason: null,
      created_at: now,
      updated_at: now,
    }));

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { error } = await db.rpc("replace_tournament_bracket", {
        p_actor_id: profile.id, p_tournament_id: tournament.id, p_matches: fullMatches, p_method: method,
        p_seeds: seeded.map((team, idx) => ({ id: team.id, seed: idx + 1 })), p_reason: "Initial bracket generation",
      });
      if (error) return NextResponse.json({ error: "Bracket replacement failed or play has already started." }, { status: 409 });
    } else {
      mutateLocalStore((draft) => {
        seeded.forEach((st, idx) => {
          const target = draft.teams.find((t) => t.id === st.id);
          if (target) target.seed = idx + 1;
        });
        draft.matches = draft.matches.filter(
          (m) => m.tournament_id !== tournament.id
        );
        draft.matches.push(...fullMatches);

        const tRef = draft.tournaments.find((t) => t.id === tournament.id);
        if (tRef) {
          tRef.status = "active";
          tRef.seeding_method = method;
        }

        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "tournament.bracket_generated",
          entity_type: "tournament",
          entity_id: tournament.id,
          reason: `Generated ${tournament.format} bracket (${fullMatches.length} matches)`,
          metadata: { seedingMethod: method, teams: seeded.length },
          created_at: now,
        });
      });
    }

    const refreshedStore = await loadDatabaseState();
    await sendMatchAssignmentEmails({
      matches: fullMatches,
      store: refreshedStore,
      headerNote: `Official bracket generated for ${tournament.name}. Review your first-round match schedule below.`,
    });

    return NextResponse.json({
      ok: true,
      matchCount: fullMatches.length,
    });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
