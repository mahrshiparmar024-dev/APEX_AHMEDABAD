import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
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

  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });

    if (body.proofImageUrl) {
      await db.from("match_proofs").insert({
        match_id: match.id,
        uploaded_by: profile.id,
        image_url: body.proofImageUrl,
        notes: body.proofNotes?.trim() || null,
      });
    }

    if (body.finalize) {
      const { error } = await db.rpc("advance_match_winner", {
        p_match_id: match.id,
        p_winner_id: inferredWinner,
        p_score_a: scoreA,
        p_score_b: scoreB,
        p_map_scores: body.mapScores ?? [],
        p_status: "completed",
        p_actor_id: profile.id,
        p_reason: "Result finalized by official",
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    } else {
      const { error } = await db
        .from("matches")
        .update({
          score_a: scoreA,
          score_b: scoreB,
          winner_id: inferredWinner,
          map_scores: body.mapScores ?? [],
          status: "awaiting_confirmation",
          updated_at: now,
        })
        .eq("id", match.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });

      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "results.submitted_for_confirmation",
        entity_type: "match",
        entity_id: match.id,
        metadata: { matchCode: match.match_code, scoreA, scoreB },
      });
    }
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
