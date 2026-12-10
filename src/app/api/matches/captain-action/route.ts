import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { applyMatchAdvancementInMemory } from "@/lib/bracket/advancement";

export async function POST(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as
    | { action: "check_in" | "confirm_result"; matchId: string; teamId: string }
    | null;

  if (!body || !body.matchId || !body.teamId) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const store = readLocalStore();
  const team = store.teams.find(
    (t) => t.id === body.teamId && t.captain_id === profile.id
  );
  if (!team) {
    return NextResponse.json(
      { error: "Only the team captain can perform match actions." },
      { status: 403 }
    );
  }

  const match = store.matches.find((m) => m.id === body.matchId);
  if (!match || (match.team_a_id !== team.id && match.team_b_id !== team.id)) {
    return NextResponse.json(
      { error: "Team is not participating in this match." },
      { status: 403 }
    );
  }

  const side = match.team_a_id === team.id ? "a" : "b";
  const now = new Date().toISOString();

  if (body.action === "check_in") {
    mutateLocalStore((draft) => {
      const m = draft.matches.find((x) => x.id === match.id)!;
      if (side === "a") m.team_a_checked_in_at = now;
      else m.team_b_checked_in_at = now;
      if (m.team_a_checked_in_at && m.team_b_checked_in_at) {
        m.status = "live";
      } else if (m.status === "scheduled") {
        m.status = "check_in";
      }
      m.updated_at = now;
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "confirm_result") {
    mutateLocalStore((draft) => {
      const m = draft.matches.find((x) => x.id === match.id)!;
      if (side === "a") m.team_a_confirmed = true;
      else m.team_b_confirmed = true;
      m.updated_at = now;

      if (m.team_a_confirmed && m.team_b_confirmed) {
        applyMatchAdvancementInMemory(draft, {
          matchId: m.id,
          winnerId: m.winner_id,
          scoreA: m.score_a,
          scoreB: m.score_b,
          mapScores: m.map_scores,
          status: "completed",
          actorId: profile.id,
          actorRole: profile.role,
          reason: "Confirmed by both team captains",
          actionName: "results.dual_captain_confirmed",
        });
      }
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
