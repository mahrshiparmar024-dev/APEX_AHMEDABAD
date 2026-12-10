import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { applyMatchAdvancementInMemory } from "@/lib/bracket/advancement";
import type { MapScore } from "@/types/database";

export async function POST(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "referee")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        matchId: string;
        scoreA: number;
        scoreB: number;
        winnerId: string | null;
        mapScores?: MapScore[];
        proofImageUrl?: string | null;
        proofNotes?: string;
        finalize?: boolean;
      }
    | null;

  if (!body || !body.matchId) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const store = readLocalStore();
  const match = store.matches.find((m) => m.id === body.matchId);
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }

  if (profile.role === "referee" && match.referee_id !== profile.id) {
    return NextResponse.json(
      { error: "Referees can only enter results for assigned matches." },
      { status: 403 }
    );
  }

  const scoreA = Number(body.scoreA) || 0;
  const scoreB = Number(body.scoreB) || 0;
  const inferredWinner =
    body.winnerId ??
    (scoreA > scoreB
      ? match.team_a_id
      : scoreB > scoreA
      ? match.team_b_id
      : null);

  const now = new Date().toISOString();

  mutateLocalStore((draft) => {
    if (body.proofImageUrl) {
      draft.matchProofs.push({
        id: crypto.randomUUID(),
        match_id: match.id,
        uploaded_by: profile.id,
        image_url: body.proofImageUrl,
        notes: body.proofNotes?.trim() || null,
        created_at: now,
      });
    }

    if (body.finalize) {
      applyMatchAdvancementInMemory(draft, {
        matchId: match.id,
        winnerId: inferredWinner,
        scoreA,
        scoreB,
        mapScores: body.mapScores ?? [],
        status: "completed",
        actorId: profile.id,
        actorRole: profile.role,
        reason: "Result finalized by official",
        actionName: "results.finalized",
      });
    } else {
      const target = draft.matches.find((m) => m.id === match.id)!;
      target.score_a = scoreA;
      target.score_b = scoreB;
      target.winner_id = inferredWinner;
      target.map_scores = body.mapScores ?? [];
      target.status = "awaiting_confirmation";
      target.updated_at = now;

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "results.submitted_for_confirmation",
        entity_type: "match",
        entity_id: match.id,
        reason: null,
        metadata: { matchCode: match.match_code, scoreA, scoreB },
        created_at: now,
      });
    }
  });

  return NextResponse.json({ ok: true });
}
