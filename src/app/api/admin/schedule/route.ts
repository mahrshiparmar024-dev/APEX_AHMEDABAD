import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { detectScheduleConflicts } from "@/lib/bracket/scheduleConflicts";

export async function POST(request: NextRequest) {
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

  const store = readLocalStore();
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

  return NextResponse.json({ ok: true, conflicts });
}
