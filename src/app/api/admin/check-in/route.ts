import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { processCheckInCutoffsInMemory } from "@/lib/bracket/advancement";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

type CheckInBody =
  | { action: "open_window"; matchId: string }
  | { action: "manual_checkin"; matchId: string; side: "a" | "b" }
  | { action: "run_cutoffs" }
  | { action: "undo_forfeit"; matchId: string; reason: string };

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

  const body = (await request.json().catch(() => null)) as CheckInBody | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (body.action === "run_cutoffs") {
    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { data, error } = await db.rpc("process_checkin_cutoffs");
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, processed: Number(data ?? 0) });
    }
    const processed = mutateLocalStore((draft) =>
      processCheckInCutoffsInMemory(draft, Date.now())
    );
    return NextResponse.json({ ok: true, processed });
  }

  const store = await loadDatabaseState();
  const match = store.matches.find((m) => m.id === body.matchId);
  if (!match) {
    return NextResponse.json({ error: "Match not found." }, { status: 404 });
  }
  if (profile.role === "referee" && match.referee_id !== profile.id) {
    return NextResponse.json(
      { error: "Referees can only manage check-in for assigned matches." },
      { status: 403 }
    );
  }

  if (body.action === "open_window") {
    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      await db
        .from("matches")
        .update({ status: "check_in", updated_at: now })
        .eq("id", match.id);
      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "checkin.window_opened",
        entity_type: "match",
        entity_id: match.id,
        metadata: { matchCode: match.match_code },
      });
    } else {
      mutateLocalStore((draft) => {
        const m = draft.matches.find((x) => x.id === body.matchId);
        if (!m) return;
        m.status = "check_in";
        m.updated_at = now;
        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "checkin.window_opened",
          entity_type: "match",
          entity_id: m.id,
          reason: null,
          metadata: { matchCode: m.match_code },
          created_at: now,
        });
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "manual_checkin") {
    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const nextA = body.side === "a" ? now : match.team_a_checked_in_at;
      const nextB = body.side === "b" ? now : match.team_b_checked_in_at;
      const nextStatus =
        nextA && nextB
          ? "live"
          : match.status === "scheduled"
          ? "check_in"
          : match.status;
      await db
        .from("matches")
        .update({
          team_a_checked_in_at: nextA,
          team_b_checked_in_at: nextB,
          status: nextStatus,
          updated_at: now,
        })
        .eq("id", match.id);
      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "checkin.manual_override",
        entity_type: "match",
        entity_id: match.id,
        reason: `Manual check-in for side ${body.side.toUpperCase()}`,
        metadata: { matchCode: match.match_code, side: body.side },
      });
    } else {
      mutateLocalStore((draft) => {
        const m = draft.matches.find((x) => x.id === body.matchId);
        if (!m) return;
        if (body.side === "a") m.team_a_checked_in_at = now;
        else m.team_b_checked_in_at = now;
        if (m.team_a_checked_in_at && m.team_b_checked_in_at) {
          m.status = "live";
        } else if (m.status === "scheduled") {
          m.status = "check_in";
        }
        m.updated_at = now;

        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "checkin.manual_override",
          entity_type: "match",
          entity_id: m.id,
          reason: `Manual check-in for side ${body.side.toUpperCase()}`,
          metadata: { matchCode: m.match_code, side: body.side },
          created_at: now,
        });
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "undo_forfeit") {
    if (!body.reason?.trim()) {
      return NextResponse.json(
        { error: "Reason is required to undo a forfeit." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const prevWinner = match.winner_id;
      await db
        .from("matches")
        .update({
          status: "check_in",
          winner_id: null,
          score_a: 0,
          score_b: 0,
          override_reason: `Forfeit undone: ${body.reason.trim()}`,
          updated_at: now,
        })
        .eq("id", match.id);

      if (prevWinner && match.next_match_id) {
        const nextM = store.matches.find((x) => x.id === match.next_match_id);
        if (nextM) {
          if (match.next_match_slot === "a" && nextM.team_a_id === prevWinner) {
            await db.from("matches").update({ team_a_id: null, updated_at: now }).eq("id", nextM.id);
          }
          if (match.next_match_slot === "b" && nextM.team_b_id === prevWinner) {
            await db.from("matches").update({ team_b_id: null, updated_at: now }).eq("id", nextM.id);
          }
        }
      }

      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "checkin.undo_forfeit",
        entity_type: "match",
        entity_id: match.id,
        reason: body.reason.trim(),
        metadata: { matchCode: match.match_code },
      });
    } else {
      mutateLocalStore((draft) => {
        const m = draft.matches.find((x) => x.id === body.matchId);
        if (!m) return;
        const prevWinner = m.winner_id;
        m.status = "check_in";
        m.winner_id = null;
        m.score_a = 0;
        m.score_b = 0;
        m.override_reason = `Forfeit undone: ${body.reason.trim()}`;
        m.updated_at = now;

        if (prevWinner && m.next_match_id) {
          const nextM = draft.matches.find((x) => x.id === m.next_match_id);
          if (nextM) {
            if (m.next_match_slot === "a" && nextM.team_a_id === prevWinner) {
              nextM.team_a_id = null;
            }
            if (m.next_match_slot === "b" && nextM.team_b_id === prevWinner) {
              nextM.team_b_id = null;
            }
            nextM.updated_at = now;
          }
        }

        draft.auditLog.unshift({
          id: crypto.randomUUID(),
          actor_id: profile.id,
          actor_role: profile.role,
          action: "checkin.undo_forfeit",
          entity_type: "match",
          entity_id: m.id,
          reason: body.reason.trim(),
          metadata: { matchCode: m.match_code },
          created_at: now,
        });
      });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
