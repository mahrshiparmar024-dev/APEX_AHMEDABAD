import { resultError } from "@/lib/security/access";
import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { applyMatchAdvancementInMemory } from "@/lib/bracket/advancement";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import type { MapScore } from "@/types/database";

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

  const body = (await readValidatedJson(request, "admin/results")) as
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

  const store = await loadDatabaseState();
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

  const invalidResult = resultError(match, scoreA, scoreB, inferredWinner);
  if (invalidResult) return NextResponse.json({ error: invalidResult }, { status: 400 });
  if (["completed", "forfeit", "disputed"].includes(match.status)) return NextResponse.json({ error: "Result is locked; use adjudication." }, { status: 409 });
  if (body.proofImageUrl && !new RegExp(`^/api/uploads/match-proofs/${match.id}/[a-zA-Z0-9_-]+\\.(jpg|png)$`).test(body.proofImageUrl)) return NextResponse.json({ error: "Invalid match proof." }, { status: 400 });
  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { error } = await db.rpc("submit_match_result", { p_actor_id: profile.id, p_body: { ...body, winnerId: inferredWinner } });
    if (error) return NextResponse.json({ error: "Result could not be saved; check the current match state and proof upload." }, { status: 409 });
    return NextResponse.json({ ok: true });
  }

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
      target.team_a_confirmed = false;
      target.team_b_confirmed = false;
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
