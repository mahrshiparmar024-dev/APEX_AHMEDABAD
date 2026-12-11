import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { detectScheduleConflicts } from "@/lib/bracket/scheduleConflicts";
import { sendMatchAssignmentEmails } from "@/lib/notifications/matchEmails";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        matchId: string;
        scheduledAt: string | null;
        venueLabel: string;
        refereeId: string | null;
        force?: boolean;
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

  const conflicts = detectScheduleConflicts({
    candidateMatch: {
      id: match.id,
      team_a_id: match.team_a_id,
      team_b_id: match.team_b_id,
      referee_id: body.refereeId || null,
      scheduled_at: body.scheduledAt || null,
    },
    allMatches: store.matches,
  });

  if (conflicts.length > 0 && !body.force) {
    return NextResponse.json(
      {
        error: conflicts[0].detail,
        conflicts,
      },
      { status: 409 }
    );
  }

  const now = new Date().toISOString();

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { error } = await db
      .from("matches")
      .update({
        scheduled_at: body.scheduledAt || null,
        venue_label: body.venueLabel?.trim() || null,
        referee_id: body.refereeId || null,
        updated_at: now,
      })
      .eq("id", body.matchId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await db.from("audit_log").insert({
      actor_id: profile.id,
      actor_role: profile.role,
      action: "schedule.updated",
      entity_type: "match",
      entity_id: match.id,
      reason: body.force ? "Schedule saved with conflict override" : "Schedule slot updated",
      metadata: {
        matchCode: match.match_code,
        scheduledAt: body.scheduledAt || null,
        venue: body.venueLabel?.trim() || null,
        refereeId: body.refereeId || null,
      },
    });
  } else {
    mutateLocalStore((draft) => {
      const m = draft.matches.find((x) => x.id === body.matchId);
      if (!m) return;
      m.scheduled_at = body.scheduledAt || null;
      m.venue_label = body.venueLabel?.trim() || null;
      m.referee_id = body.refereeId || null;
      m.updated_at = now;

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "schedule.updated",
        entity_type: "match",
        entity_id: m.id,
        reason: body.force ? "Schedule saved with conflict override" : "Schedule slot updated",
        metadata: {
          matchCode: m.match_code,
          scheduledAt: m.scheduled_at,
          venue: m.venue_label,
          refereeId: m.referee_id,
        },
        created_at: now,
      });
    });
  }

  const updatedStore = await loadDatabaseState();
  const updatedMatch = updatedStore.matches.find((m) => m.id === body.matchId);
  if (updatedMatch?.scheduled_at) {
    await sendMatchAssignmentEmails({
      matches: [updatedMatch],
      store: updatedStore,
      headerNote: `Schedule details for match ${updatedMatch.match_code} have been updated.`,
    });
  }

  return NextResponse.json({ ok: true, conflicts });
}
