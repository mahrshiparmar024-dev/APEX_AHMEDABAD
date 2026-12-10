import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";

type TeamsMutationBody =
  | {
      action: "replace_player";
      teamId: string;
      playerId: string;
      full_name: string;
      ingame_name: string;
      ingame_id: string;
      phone: string;
      email: string;
      reason: string;
    }
  | {
      action: "toggle_verify";
      teamId: string;
      playerId: string;
      verified: boolean;
    }
  | {
      action: "disqualify_team";
      teamId: string;
      reason: string;
    };

export async function POST(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "college_coordinator")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as TeamsMutationBody | null;
  if (!body || !body.teamId) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const store = readLocalStore();
  const team = store.teams.find((t) => t.id === body.teamId);
  if (!team) {
    return NextResponse.json({ error: "Team not found." }, { status: 404 });
  }
  if (
    profile.role === "college_coordinator" &&
    team.college_id !== profile.college_id
  ) {
    return NextResponse.json(
      { error: "Coordinators can only manage their own college's teams." },
      { status: 403 }
    );
  }

  const now = new Date().toISOString();

  if (body.action === "toggle_verify") {
    mutateLocalStore((draft) => {
      const p = draft.players.find(
        (x) => x.id === body.playerId && x.team_id === body.teamId
      );
      if (p) p.verified = body.verified;
      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "player.verify_toggled",
        entity_type: "player",
        entity_id: body.playerId,
        reason: `Set verified=${body.verified}`,
        metadata: { teamId: body.teamId },
        created_at: now,
      });
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "replace_player") {
    if (!body.reason.trim()) {
      return NextResponse.json(
        { error: "Replacement reason is required for audit logging." },
        { status: 400 }
      );
    }

    mutateLocalStore((draft) => {
      const p = draft.players.find(
        (x) => x.id === body.playerId && x.team_id === body.teamId
      );
      if (!p) return;
      const previous = { ...p };
      p.full_name = body.full_name.trim();
      p.ingame_name = body.ingame_name.trim();
      p.ingame_id = body.ingame_id.trim();
      p.phone = body.phone.trim();
      p.email = body.email.trim().toLowerCase();

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "team.player_replaced",
        entity_type: "player",
        entity_id: p.id,
        reason: body.reason.trim(),
        metadata: {
          teamId: body.teamId,
          previousIgn: previous.ingame_name,
          nextIgn: p.ingame_name,
        },
        created_at: now,
      });
    });

    return NextResponse.json({ ok: true });
  }

  if (body.action === "disqualify_team") {
    if (!body.reason.trim()) {
      return NextResponse.json(
        { error: "Disqualification reason is required." },
        { status: 400 }
      );
    }

    mutateLocalStore((draft) => {
      const t = draft.teams.find((x) => x.id === body.teamId);
      if (!t) return;
      t.status = "disqualified";
      t.reject_reason = body.reason.trim();
      t.updated_at = now;

      // Auto-forfeit active/scheduled matches and advance opponent in bracket
      for (const m of draft.matches) {
        if (
          ["scheduled", "check_in", "live"].includes(m.status) &&
          (m.team_a_id === t.id || m.team_b_id === t.id)
        ) {
          const opponentId =
            m.team_a_id === t.id ? m.team_b_id : m.team_a_id;
          m.status = "forfeit";
          m.winner_id = opponentId;
          m.score_a = opponentId === m.team_a_id ? 1 : 0;
          m.score_b = opponentId === m.team_b_id ? 1 : 0;
          m.override_reason = `Team disqualified: ${body.reason.trim()}`;
          m.updated_at = now;

          if (opponentId && m.next_match_id) {
            const nextMatch = draft.matches.find((nm) => nm.id === m.next_match_id);
            if (nextMatch) {
              if (m.next_match_slot === "a") nextMatch.team_a_id = opponentId;
              if (m.next_match_slot === "b") nextMatch.team_b_id = opponentId;
              nextMatch.updated_at = now;
            }
          }
        }
      }

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "team.disqualified",
        entity_type: "team",
        entity_id: t.id,
        reason: body.reason.trim(),
        metadata: { teamName: t.name },
        created_at: now,
      });
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
