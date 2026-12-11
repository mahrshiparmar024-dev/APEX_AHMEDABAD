import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import {
  checkTeamAvailability,
  validateRosterForGame,
  type PlayerInput,
} from "@/lib/registration/validation";
import { checkRateLimitAsync } from "@/lib/security/rateLimit";
import { getClientAddress } from "@/lib/security/request";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Player, Team } from "@/types/database";

interface DraftBody {
  teamId?: string;
  name: string;
  tag?: string;
  collegeId: string;
  gameId: string;
  draftStep: number;
  consentAccepted: boolean;
  players: PlayerInput[];
  submitFinal?: boolean;
}

function isOwnedPlayerDocument(url: string | null | undefined, profileId: string): boolean {
  return !url || url.startsWith(`/api/uploads/player-ids/${profileId}/`);
}

async function getSupabaseRegistration(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) return NextResponse.json({ team: null, players: [] });
  const admin = createAdminSupabaseClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  const teamId = request.nextUrl.searchParams.get("teamId");
  let query = admin.from("teams").select("*").eq("captain_id", profile.id);
  if (teamId) query = query.eq("id", teamId);
  else query = query.eq("status", "draft").limit(1);
  const { data: teams, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const team = (teams?.[0] as Team | undefined) ?? null;
  if (!team) return NextResponse.json({ team: null, players: [] });
  const { data: players, error: playersError } = await admin
    .from("players")
    .select("*")
    .eq("team_id", team.id)
    .order("created_at");
  if (playersError) return NextResponse.json({ error: playersError.message }, { status: 500 });
  return NextResponse.json({ team, players: players ?? [] });
}

async function saveSupabaseRegistration(profile: NonNullable<Awaited<ReturnType<typeof getCurrentProfile>>>, body: DraftBody) {
  const admin = createAdminSupabaseClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
  const [{ data: game }, { data: college }, { data: allTeams }] = await Promise.all([
    admin.from("games").select("*").eq("id", body.gameId).maybeSingle(),
    admin.from("colleges").select("*").eq("id", body.collegeId).maybeSingle(),
    admin.from("teams").select("*"),
  ]);
  if (!game || !college) return NextResponse.json({ error: "Invalid college or game selection." }, { status: 400 });

  const availability = checkTeamAvailability((allTeams ?? []) as Team[], {
    name: body.name,
    collegeId: body.collegeId,
    gameId: body.gameId,
    excludeTeamId: body.teamId,
  });
  if (availability.nameTaken) return NextResponse.json({ error: `Team name "${body.name.trim()}" is already taken in ${game.name}.` }, { status: 409 });
  if (availability.collegeSlotTaken) return NextResponse.json({ error: `${college.short_code} already has an active squad (${availability.conflictTeamName}) in ${game.name}.` }, { status: 409 });

  for (const player of body.players ?? []) {
    if (!isOwnedPlayerDocument(player.id_doc_url, profile.id)) {
      return NextResponse.json({ error: "Each College ID must be uploaded from this captain session." }, { status: 403 });
    }
  }

  if (body.submitFinal) {
    const rosterErrors = validateRosterForGame(game, body.players ?? [], true);
    if (!body.consentAccepted) rosterErrors.push("You must accept the tournament rules and data policy.");
    if (rosterErrors.length > 0) return NextResponse.json({ error: rosterErrors[0], errors: rosterErrors }, { status: 400 });
  }

  const now = new Date().toISOString();
  let team: Team | undefined;
  if (body.teamId) {
    const { data: existing } = await admin.from("teams").select("*").eq("id", body.teamId).eq("captain_id", profile.id).maybeSingle();
    if (existing && ["draft", "pending"].includes(existing.status)) team = existing as Team;
  }
  const payload = {
    college_id: body.collegeId,
    game_id: body.gameId,
    name: body.name.trim().toUpperCase(),
    tag: body.tag?.trim().toUpperCase() || college.short_code,
    captain_id: profile.id,
    status: body.submitFinal ? "pending" : "draft",
    reject_reason: null,
    draft_step: Math.min(4, Math.max(1, body.draftStep || 1)),
    consent_accepted: Boolean(body.consentAccepted),
    captain_email_verified: true,
    submitted_at: body.submitFinal ? now : null,
    updated_at: now,
  };
  const teamResult = team
    ? await admin.from("teams").update(payload).eq("id", team.id).select("*").single()
    : await admin.from("teams").insert(payload).select("*").single();
  if (teamResult.error || !teamResult.data) return NextResponse.json({ error: teamResult.error?.message ?? "Could not save team." }, { status: 400 });
  team = teamResult.data as Team;

  await admin.from("players").delete().eq("team_id", team.id);
  const nextPlayers = (body.players ?? []).map((player) => ({
    id: crypto.randomUUID(),
    team_id: team!.id,
    is_captain: Boolean(player.is_captain),
    is_substitute: Boolean(player.is_substitute),
    full_name: player.full_name.trim(),
    ingame_name: player.ingame_name.trim(),
    ingame_id: player.ingame_id.trim(),
    phone: player.phone.trim(),
    email: player.email.trim().toLowerCase(),
    id_doc_url: player.id_doc_url ?? null,
    verified: false,
    created_at: now,
  }));
  const playersResult = await admin.from("players").insert(nextPlayers).select("*");
  if (playersResult.error) return NextResponse.json({ error: playersResult.error.message }, { status: 400 });

  if (body.submitFinal) {
    await admin.from("audit_log").insert({
      actor_id: profile.id,
      actor_role: profile.role,
      action: "team.submitted",
      entity_type: "team",
      entity_id: team.id,
      reason: `Submitted ${team.name} for ${game.name}`,
      metadata: { college: college.short_code, game: game.name },
    });
    await sendTransactionalEmail({
      to: profile.email,
      subject: `[APEX AHMEDABAD '26] Registration Received — ${team.name}`,
      text: `Your squad ${team.name} (${college.name}) for ${game.name} has been submitted and is currently PENDING review.\nTrack status at /status/${team.id}.`,
    });
  }
  return NextResponse.json({ team, players: playersResult.data ?? [] });
}

export async function GET(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  if (isSupabaseConfigured()) return getSupabaseRegistration(request);
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ team: null, players: [] });
  }

  const teamId = request.nextUrl.searchParams.get("teamId");
  const store = readLocalStore();
  const team = teamId
    ? store.teams.find((t) => t.id === teamId && t.captain_id === profile.id)
    : store.teams.find(
        (t) => t.captain_id === profile.id && t.status === "draft"
      );

  if (!team) {
    return NextResponse.json({ team: null, players: [] });
  }

  const players = store.players.filter((p) => p.team_id === team.id);
  return NextResponse.json({ team, players });
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const ip = getClientAddress(request);
  const rate = await checkRateLimitAsync(`register-draft:${ip}`, 40, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Rate limit exceeded. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json(
      { error: "Verify captain email OTP first to save registration." },
      { status: 401 }
    );
  }

  const body = (await request.json().catch(() => null)) as DraftBody | null;
  if (!body || !body.collegeId || !body.gameId || !body.name?.trim()) {
    return NextResponse.json(
      { error: "Team name, college, and game are required." },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) return saveSupabaseRegistration(profile, body);

  const store = readLocalStore();
  const game = store.games.find((g) => g.id === body.gameId);
  const college = store.colleges.find((c) => c.id === body.collegeId);
  if (!game || !college) {
    return NextResponse.json(
      { error: "Invalid college or game selection." },
      { status: 400 }
    );
  }

  const availability = checkTeamAvailability(store.teams, {
    name: body.name,
    collegeId: body.collegeId,
    gameId: body.gameId,
    excludeTeamId: body.teamId,
  });

  if (availability.nameTaken) {
    return NextResponse.json(
      { error: `Team name "${body.name.trim()}" is already taken in ${game.name}.` },
      { status: 409 }
    );
  }
  if (availability.collegeSlotTaken) {
    return NextResponse.json(
      {
        error: `${college.short_code} already has an active squad (${availability.conflictTeamName}) in ${game.name}.`,
      },
      { status: 409 }
    );
  }

  for (const player of body.players ?? []) {
    if (!isOwnedPlayerDocument(player.id_doc_url, profile.id)) {
      return NextResponse.json(
        { error: "Each College ID must be uploaded from this captain session." },
        { status: 403 }
      );
    }
  }

  if (body.submitFinal) {
    const rosterErrors = validateRosterForGame(game, body.players ?? [], true);
    if (!body.consentAccepted) {
      rosterErrors.push("You must accept the tournament rules and data policy.");
    }
    if (rosterErrors.length > 0) {
      return NextResponse.json(
        { error: rosterErrors[0], errors: rosterErrors },
        { status: 400 }
      );
    }
  }

  const now = new Date().toISOString();
  const savedTeam = mutateLocalStore((draft) => {
    let team: Team | undefined = body.teamId
      ? draft.teams.find(
          (t) =>
            t.id === body.teamId &&
            t.captain_id === profile.id &&
            ["draft", "pending"].includes(t.status)
        )
      : undefined;

    if (!team) {
      team = {
        id: crypto.randomUUID(),
        college_id: body.collegeId,
        game_id: body.gameId,
        name: body.name.trim().toUpperCase(),
        tag: body.tag?.trim().toUpperCase() || college.short_code,
        captain_id: profile.id,
        status: body.submitFinal ? "pending" : "draft",
        reject_reason: null,
        admin_notes: null,
        seed: null,
        draft_step: Math.min(4, Math.max(1, body.draftStep || 1)),
        consent_accepted: Boolean(body.consentAccepted),
        captain_email_verified: true,
        submitted_at: body.submitFinal ? now : null,
        reviewed_at: null,
        reviewed_by: null,
        created_at: now,
        updated_at: now,
      };
      draft.teams.push(team);
    } else {
      team.college_id = body.collegeId;
      team.game_id = body.gameId;
      team.name = body.name.trim().toUpperCase();
      team.tag = body.tag?.trim().toUpperCase() || team.tag;
      team.draft_step = Math.min(4, Math.max(1, body.draftStep || team.draft_step));
      team.consent_accepted = Boolean(body.consentAccepted);
      team.captain_email_verified = true;
      team.updated_at = now;
      if (body.submitFinal && team.status === "draft") {
        team.status = "pending";
        team.submitted_at = now;
      }
    }

    // Replace players for this team
    draft.players = draft.players.filter((p) => p.team_id !== team!.id);
    const nextPlayers: Player[] = (body.players ?? []).map((p) => ({
      id: p.id || crypto.randomUUID(),
      team_id: team!.id,
      is_captain: Boolean(p.is_captain),
      is_substitute: Boolean(p.is_substitute),
      full_name: p.full_name.trim(),
      ingame_name: p.ingame_name.trim(),
      ingame_id: p.ingame_id.trim(),
      phone: p.phone.trim(),
      email: p.email.trim().toLowerCase(),
      id_doc_url: p.id_doc_url ?? null,
      verified: false,
      created_at: now,
    }));
    draft.players.push(...nextPlayers);

    if (body.submitFinal) {
      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "team.submitted",
        entity_type: "team",
        entity_id: team.id,
        reason: `Submitted ${team.name} for ${game.name}`,
        metadata: { college: college.short_code, game: game.name },
        created_at: now,
      });
    }

    return { team, players: nextPlayers };
  });

  if (body.submitFinal) {
    await sendTransactionalEmail({
      to: profile.email,
      subject: `[APEX AHMEDABAD '26] Registration Received — ${savedTeam.team.name}`,
      text: `Your squad ${savedTeam.team.name} (${college.name}) for ${game.name} has been submitted and is currently PENDING review.\nTrack status at /status/${savedTeam.team.id}.`,
    });
  }

  return NextResponse.json(savedTeam);
}
