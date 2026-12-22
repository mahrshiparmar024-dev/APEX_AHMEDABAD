import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import {
  dispatchReleasedRoomCredentials,
  isSquadFullyVerifiedForCredentials,
} from "@/lib/notifications/matchEmails";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

export async function GET(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const matchId = request.nextUrl.searchParams.get("matchId");
  if (!matchId) {
    return NextResponse.json({ error: "matchId required" }, { status: 400 });
  }

  const store = await loadDatabaseState();
  const match = store.matches.find((m) => m.id === matchId);
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const isOfficial =
    profile.role === "super_admin" ||
    (profile.role === "referee" && match.referee_id === profile.id);

  const captainTeams = store.teams.filter((t) => t.captain_id === profile.id);
  const participantTeam = captainTeams.find(
    (t) => t.id === match.team_a_id || t.id === match.team_b_id
  );
  const isParticipantCaptain = Boolean(participantTeam);

  if (!isOfficial && !isParticipantCaptain) {
    return NextResponse.json(
      { error: "Room credentials are restricted to match participants." },
      { status: 403 }
    );
  }

  const cred = store.roomCredentials.find((r) => r.match_id === matchId);
  if (!cred) {
    return NextResponse.json({ configured: false });
  }

  if (!isOfficial && participantTeam) {
    const teamPlayers = store.players.filter(
      (p) => p.team_id === participantTeam.id
    );
    if (!isSquadFullyVerifiedForCredentials(participantTeam, teamPlayers)) {
      return NextResponse.json({
        configured: true,
        released: false,
        verificationRequired: true,
        releaseAt: cred.release_at,
        verificationReason:
          "Room credentials unlock only after your captain email, squad approval, and all player College IDs are verified.",
      });
    }
  }

  const released = new Date(cred.release_at).getTime() <= Date.now();
  if (!isOfficial && !released) {
    return NextResponse.json({
      configured: true,
      released: false,
      releaseAt: cred.release_at,
    });
  }

  return NextResponse.json({
    configured: true,
    released: true,
    releaseAt: cred.release_at,
    roomId: decryptSecret(cred.room_id_enc),
    password: decryptSecret(cred.password_enc),
  });
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "referee")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await readValidatedJson(request, "rooms")) as
    | { matchId: string; roomId: string; password: string; releaseAt: string }
    | null;

  if (
    !body?.matchId ||
    !body.roomId?.trim() ||
    !body.password?.trim() ||
    !body.releaseAt
  ) {
    return NextResponse.json(
      { error: "Match, Room ID, Password, and Release Time are required." },
      { status: 400 }
    );
  }

  const store = await loadDatabaseState();
  const match = store.matches.find((m) => m.id === body.matchId);
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  if (profile.role === "referee" && match.referee_id !== profile.id) {
    return NextResponse.json(
      { error: "Referees can only set room credentials for assigned matches." },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();
  const roomEnc = encryptSecret(body.roomId.trim());
  const passEnc = encryptSecret(body.password.trim());

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { error } = await db.from("room_credentials").upsert(
      {
        match_id: body.matchId,
        room_id_enc: roomEnc,
        password_enc: passEnc,
        release_at: body.releaseAt,
        created_by: profile.id,
        updated_at: now,
        credentials_email_sent_at: null,
      },
      { onConflict: "match_id" }
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await db.from("audit_log").insert({
      actor_id: profile.id,
      actor_role: profile.role,
      action: "room_credentials.saved",
      entity_type: "match",
      entity_id: match.id,
      reason: `Encrypted room credentials scheduled for ${body.releaseAt}`,
      metadata: { matchCode: match.match_code },
    });
  } else {
    mutateLocalStore((draft) => {
      const existing = draft.roomCredentials.find(
        (r) => r.match_id === body.matchId
      );
      if (existing) {
        existing.room_id_enc = roomEnc;
        existing.password_enc = passEnc;
        existing.release_at = body.releaseAt;
        existing.updated_at = now;
        existing.credentials_email_sent_at = null;
      } else {
        draft.roomCredentials.push({
          id: crypto.randomUUID(),
          match_id: body.matchId,
          room_id_enc: roomEnc,
          password_enc: passEnc,
          release_at: body.releaseAt,
          created_by: profile.id,
          updated_at: now,
          credentials_email_sent_at: null,
        });
      }

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "room_credentials.saved",
        entity_type: "match",
        entity_id: match.id,
        reason: `Encrypted room credentials scheduled for ${body.releaseAt}`,
        metadata: { matchCode: match.match_code },
        created_at: now,
      });
    });
  }

  const refreshedStore = await loadDatabaseState();
  const roomEmailsSent = await dispatchReleasedRoomCredentials({
    store: refreshedStore,
    matchIds: [body.matchId],
  });

  return NextResponse.json({ ok: true, roomEmailsSent });
}
