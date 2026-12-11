import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { loadDatabaseState, getSupabaseDbClient } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import {
  dispatchReleasedRoomCredentials,
  sendSquadDecisionEmail,
} from "@/lib/notifications/matchEmails";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

interface ActionBody {
  teamIds: string[];
  action: "approve" | "reject" | "waitlist" | "request_changes";
  reason?: string;
  adminNotes?: string;
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getCurrentProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "college_coordinator")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (profile.role === "college_coordinator" && !profile.college_id) {
    return NextResponse.json(
      { error: "Coordinator account is not assigned to a college." },
      { status: 403 }
    );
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

  const store = await loadDatabaseState();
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
    if (body.action === "approve") {
      const roster = store.players.filter((player) => player.team_id === team.id);
      if (
        roster.length === 0 ||
        roster.some((player) => !player.id_doc_url || !player.verified)
      ) {
        return NextResponse.json(
          {
            error: `All College IDs for ${team.name} must be uploaded and verified before approval.`,
          },
          { status: 400 }
        );
      }
    }
  }

  const now = new Date().toISOString();
  const emailsToSend: Array<{ to: string; subject: string; text: string }> = [];

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) {
      return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    }

    for (const tid of body.teamIds) {
      const team = store.teams.find((t) => t.id === tid)!;
      const captain = store.profiles.find((p) => p.id === team.captain_id);

      const updateFields: Record<string, unknown> = {
        reviewed_at: now,
        reviewed_by: profile.id,
        updated_at: now,
      };
      if (body.adminNotes !== undefined) {
        updateFields.admin_notes = body.adminNotes;
      }

      if (body.action === "approve") {
        updateFields.status = "approved";
        updateFields.reject_reason = null;
      } else if (body.action === "reject") {
        updateFields.status = "rejected";
        updateFields.reject_reason = body.reason!.trim();
      } else if (body.action === "waitlist") {
        updateFields.status = "waitlisted";
        updateFields.reject_reason = body.reason?.trim() || "Placed on waitlist.";
      } else if (body.action === "request_changes") {
        updateFields.status = "pending";
        updateFields.reject_reason = body.reason!.trim();
        if (captain) {
          emailsToSend.push({
            to: captain.email,
            subject: `[APEX AHMEDABAD '26] Action Required: ${team.name}`,
            text: `The tournament committee requested changes to your squad (${team.name}):\n\n${body.reason!.trim()}\n\nSign in at /status/${team.id} to update your roster.`,
          });
        }
      }

      const { error } = await db.from("teams").update(updateFields).eq("id", tid);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }

      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: `registration.${body.action}`,
        entity_type: "team",
        entity_id: tid,
        reason: body.reason?.trim() ?? null,
        metadata: { teamName: team.name },
      });
    }
  } else {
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
  }

  await Promise.all(emailsToSend.map((e) => sendTransactionalEmail(e)));

  if (body.action !== "request_changes") {
    const updatedStore = await loadDatabaseState();
    for (const tid of body.teamIds) {
      const team = updatedStore.teams.find((t) => t.id === tid);
      if (!team) continue;
      const captain = updatedStore.profiles.find((p) => p.id === team.captain_id);
      const college = updatedStore.colleges.find((c) => c.id === team.college_id);
      const game = updatedStore.games.find((g) => g.id === team.game_id);
      if (captain?.email) {
        await sendSquadDecisionEmail({
          captainEmail: captain.email,
          teamId: team.id,
          teamName: team.name,
          collegeName: college?.name ?? "College",
          gameName: game?.name ?? "Esports",
          action: body.action,
          reason: body.reason?.trim(),
        });
      }
      if (body.action === "approve") {
        await dispatchReleasedRoomCredentials({
          store: updatedStore,
          onlyTeamId: tid,
        });
      }
    }
  }

  return NextResponse.json({ ok: true, updated: body.teamIds.length });
}
