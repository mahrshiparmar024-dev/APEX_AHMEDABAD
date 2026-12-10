import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { sendTransactionalEmail } from "@/lib/notifications/email";

interface ActionBody {
  teamIds: string[];
  action: "approve" | "reject" | "waitlist" | "request_changes";
  reason?: string;
  adminNotes?: string;
}

export async function POST(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "college_coordinator")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as ActionBody | null;
  if (!body || !Array.isArray(body.teamIds) || body.teamIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one team." },
      { status: 400 }
    );
  }

  if (
    (body.action === "reject" || body.action === "request_changes") &&
    !body.reason?.trim()
  ) {
    return NextResponse.json(
      { error: "A written reason is required for rejection or change requests." },
      { status: 400 }
    );
  }

  const store = readLocalStore();
  for (const tid of body.teamIds) {
    const team = store.teams.find((t) => t.id === tid);
    if (!team) {
      return NextResponse.json({ error: `Team ${tid} not found.` }, { status: 404 });
    }
    if (
      profile.role === "college_coordinator" &&
      team.college_id !== profile.college_id
    ) {
      return NextResponse.json(
        { error: "Coordinators can only modify teams from their own college." },
        { status: 403 }
      );
    }
  }

  const now = new Date().toISOString();
  const emailsToSend: Array<{ to: string; subject: string; text: string }> = [];

  mutateLocalStore((draft) => {
    for (const tid of body.teamIds) {
      const team = draft.teams.find((t) => t.id === tid);
      if (!team) continue;
      const captain = draft.profiles.find((p) => p.id === team.captain_id);

      if (body.action === "approve") {
        team.status = "approved";
        team.reject_reason = null;
        team.reviewed_at = now;
        team.reviewed_by = profile.id;
        draft.players
          .filter((p) => p.team_id === team.id)
          .forEach((p) => {
            p.verified = true;
          });
      } else if (body.action === "reject") {
        team.status = "rejected";
        team.reject_reason = body.reason!.trim();
        team.reviewed_at = now;
        team.reviewed_by = profile.id;
      } else if (body.action === "waitlist") {
        team.status = "waitlisted";
        team.reject_reason = body.reason?.trim() || "Placed on waitlist.";
        team.reviewed_at = now;
        team.reviewed_by = profile.id;
      } else if (body.action === "request_changes") {
        team.status = "pending";
        team.reject_reason = body.reason!.trim();
        team.reviewed_at = now;
        team.reviewed_by = profile.id;
        if (captain) {
          emailsToSend.push({
            to: captain.email,
            subject: `[APEX AHMEDABAD '26] Action Required: ${team.name}`,
            text: `The tournament committee requested changes to your squad (${team.name}):\n\n${body.reason!.trim()}\n\nSign in at /status/${team.id} to update your roster.`,
          });
        }
      }

      if (body.adminNotes !== undefined) {
        team.admin_notes = body.adminNotes;
      }
      team.updated_at = now;

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: `registration.${body.action}`,
        entity_type: "team",
        entity_id: team.id,
        reason: body.reason?.trim() ?? null,
        metadata: { teamName: team.name },
        created_at: now,
      });
    }
  });

  await Promise.all(emailsToSend.map((e) => sendTransactionalEmail(e)));

  return NextResponse.json({ ok: true, updated: body.teamIds.length });
}
