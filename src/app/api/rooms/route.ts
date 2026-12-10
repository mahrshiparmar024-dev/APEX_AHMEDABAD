import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";

export async function GET(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const matchId = request.nextUrl.searchParams.get("matchId");
  if (!matchId) {
    return NextResponse.json({ error: "matchId required" }, { status: 400 });
  }

  const store = readLocalStore();
  const match = store.matches.find((m) => m.id === matchId);
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const isOfficial =
    profile.role === "super_admin" ||
    (profile.role === "referee" && match.referee_id === profile.id);

  const captainTeams = store.teams
    .filter((t) => t.captain_id === profile.id)
    .map((t) => t.id);
  const isParticipantCaptain =
    (match.team_a_id && captainTeams.includes(match.team_a_id)) ||
    (match.team_b_id && captainTeams.includes(match.team_b_id));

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
  const profile = await getCurrentProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "referee")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | { matchId: string; roomId: string; password: string; releaseAt: string }
    | null;

  if (!body?.matchId || !body.roomId?.trim() || !body.password?.trim() || !body.releaseAt) {
    return NextResponse.json(
      { error: "Match, Room ID, Password, and Release Time are required." },
      { status: 400 }
    );
  }

  const store = readLocalStore();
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

  mutateLocalStore((draft) => {
    const existing = draft.roomCredentials.find(
      (r) => r.match_id === body.matchId
    );
    if (existing) {
      existing.room_id_enc = roomEnc;
      existing.password_enc = passEnc;
      existing.release_at = body.releaseAt;
      existing.updated_at = now;
    } else {
      draft.roomCredentials.push({
        id: crypto.randomUUID(),
        match_id: body.matchId,
        room_id_enc: roomEnc,
        password_enc: passEnc,
        release_at: body.releaseAt,
        created_by: profile.id,
        updated_at: now,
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

  return NextResponse.json({ ok: true });
}
