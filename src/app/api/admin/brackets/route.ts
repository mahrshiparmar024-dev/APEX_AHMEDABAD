import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { applyMatchAdvancementInMemory } from "@/lib/bracket/advancement";
import { generateSingleEliminationMatches } from "@/lib/bracket/singleElimination";
import { generateDoubleEliminationMatches } from "@/lib/bracket/doubleElimination";
import { generateRoundRobinMatches } from "@/lib/bracket/roundRobin";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import type { Match, MatchStatus } from "@/types/database";

type BracketActionBody =
  | {
      action: "swap_seeds";
      tournamentId: string;
      teamAId: string;
      teamBId: string;
    }
  | {
      action: "override_match";
      matchId: string;
      winnerId: string | null;
      scoreA: number;
      scoreB: number;
      status: MatchStatus;
      reason: string;
    }
  | {
      action: "regenerate";
      tournamentId: string;
      reason: string;
    };

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await readValidatedJson(request, "admin/brackets")) as BracketActionBody | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const now = new Date().toISOString();
  const store = await loadDatabaseState();

  if (body.action === "swap_seeds") {
    const tMatches = store.matches.filter(
      (m) => m.tournament_id === body.tournamentId
    );
    const hasStarted = tMatches.some(
      (m) =>
        ["live", "awaiting_confirmation", "disputed"].includes(m.status) ||
        (m.status === "completed" && m.team_a_id && m.team_b_id)
    );
    if (hasStarted || tMatches.some((m) => m.status === "completed")) {
      return NextResponse.json(
        { error: "Reseeding is locked once non-bye matches have started or finished." },
        { status: 409 }
      );
    }

    const ta = store.teams.find((t) => t.id === body.teamAId);
    const tb = store.teams.find((t) => t.id === body.teamBId);
    const tournament = store.tournaments.find((t) => t.id === body.tournamentId);
    if (!ta || !tb || ta.id === tb.id || !tournament || ta.game_id !== tournament.game_id || tb.game_id !== tournament.game_id || ta.status !== "approved" || tb.status !== "approved") {
      return NextResponse.json({ error: "Teams not found." }, { status: 404 });
    }

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { error } = await db.rpc("swap_bracket_seeds", { p_actor_id: profile.id, p_body: body });
      if (error) return NextResponse.json({ error: "Seed swap is unavailable for these teams or bracket state." }, { status: 409 });
    } else {
      mutateLocalStore((draft) => {
        const dA = draft.teams.find((t) => t.id === body.teamAId);
        const dB = draft.teams.find((t) => t.id === body.teamBId);
        if (!dA || !dB) return;
        const tmp = dA.seed;
        dA.seed = dB.seed;
        dB.seed = tmp;

        for (const m of draft.matches) {
          if (m.tournament_id !== body.tournamentId) continue;
          if (m.team_a_id === body.teamAId) m.team_a_id = body.teamBId;
          else if (m.team_a_id === body.teamBId) m.team_a_id = body.teamAId;
          if (m.team_b_id === body.teamAId) m.team_b_id = body.teamBId;
          else if (m.team_b_id === body.teamBId) m.team_b_id = body.teamAId;
        }

        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "bracket.reseed_swap",
          entity_type: "tournament",
          entity_id: body.tournamentId,
          reason: `Swapped seeds between ${dA.name} and ${dB.name}`,
          metadata: { teamAId: dA.id, teamBId: dB.id },
          created_at: now,
        });
      });
    }

    return NextResponse.json({ ok: true });
  }

  if (body.action === "override_match") {
    if (!body.reason?.trim()) {
      return NextResponse.json(
        { error: "Manual match override requires a written reason." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { error } = await db.rpc("advance_match_winner", {
        p_match_id: body.matchId,
        p_winner_id: body.winnerId,
        p_score_a: Number(body.scoreA) || 0,
        p_score_b: Number(body.scoreB) || 0,
        p_map_scores: null,
        p_status: body.status,
        p_actor_id: profile.id,
        p_reason: body.reason.trim(),
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      mutateLocalStore((draft) => {
        applyMatchAdvancementInMemory(draft, {
          matchId: body.matchId,
          winnerId: body.winnerId,
          scoreA: Number(body.scoreA) || 0,
          scoreB: Number(body.scoreB) || 0,
          status: body.status,
          actorId: profile.id,
          actorRole: profile.role,
          reason: body.reason.trim(),
          actionName: "bracket.manual_override",
        });
      });
    }

    return NextResponse.json({ ok: true });
  }

  if (body.action === "regenerate") {
    if (store.matches.some((m) => m.tournament_id === body.tournamentId &&
      (["check_in", "live", "awaiting_confirmation", "disputed", "forfeit"].includes(m.status) ||
       m.team_a_checked_in_at || m.team_b_checked_in_at || (m.status === "completed" && m.team_a_id && m.team_b_id))))
      return NextResponse.json({ error: "Bracket replacement is locked after play starts." }, { status: 409 });

    if (!body.reason?.trim()) {
      return NextResponse.json(
        { error: "Regenerating a bracket requires an audit reason." },
        { status: 400 }
      );
    }
    const tournament = store.tournaments.find((t) => t.id === body.tournamentId);
    if (!tournament) {
      return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
    }
    const game = store.games.find((g) => g.id === tournament.game_id)!;
    const teams = store.teams
      .filter((t) => t.game_id === tournament.game_id && t.status === "approved")
      .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999))
      .slice(0, tournament.team_cap);

    if (teams.length < 2) {
      return NextResponse.json(
        { error: "Need at least 2 approved teams to regenerate." },
        { status: 400 }
      );
    }

    const prefix = `${game.slug.toUpperCase().slice(0, 4)}-${tournament.id.slice(0, 8)}`;
    const drafts =
      tournament.format === "single_elimination"
        ? generateSingleEliminationMatches({
            tournamentId: tournament.id,
            codePrefix: prefix,
            seededTeams: teams,
          })
        : tournament.format === "double_elimination"
        ? generateDoubleEliminationMatches({
            tournamentId: tournament.id,
            codePrefix: prefix,
            seededTeams: teams,
          })
        : generateRoundRobinMatches({
            tournamentId: tournament.id,
            codePrefix: prefix,
            seededTeams: teams,
          });

    const baseTime = tournament.starts_at
      ? new Date(tournament.starts_at).getTime()
      : Date.now() + 24 * 3600 * 1000;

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
        p_actor_id: profile.id, p_tournament_id: tournament.id, p_matches: fullMatches, p_method: tournament.seeding_method,
        p_seeds: teams.map((team, idx) => ({ id: team.id, seed: idx + 1 })), p_reason: body.reason.trim(),
      });
      if (error) return NextResponse.json({ error: "Bracket replacement failed or play has already started." }, { status: 409 });
    } else {
      mutateLocalStore((draft) => {
        draft.matches = draft.matches.filter(
          (m) => m.tournament_id !== tournament.id
        );
        draft.matches.push(...fullMatches);
        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "bracket.regenerated",
          entity_type: "tournament",
          entity_id: tournament.id,
          reason: body.reason.trim(),
          metadata: { matchCount: fullMatches.length },
          created_at: now,
        });
      });
    }

    return NextResponse.json({ ok: true, matchCount: fullMatches.length });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
