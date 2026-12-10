import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import type { AnnouncementScope } from "@/types/database";

export async function POST(request: NextRequest) {
  const profile = await getCurrentProfile();
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        action: "create" | "toggle_pin" | "reply_ticket";
        id?: string;
        title?: string;
        body?: string;
        isPinned?: boolean;
        scope?: AnnouncementScope;
        targetGameId?: string | null;
        targetCollegeId?: string | null;
        targetMatchId?: string | null;
        sendEmail?: boolean;
        sendWhatsappPlaceholder?: boolean;
        reply?: string;
        ticketStatus?: "open" | "in_progress" | "resolved";
      }
    | null;

  if (!body) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (body.action === "toggle_pin" && body.id) {
    mutateLocalStore((draft) => {
      const a = draft.announcements.find((x) => x.id === body.id);
      if (a) a.is_pinned = !a.is_pinned;
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reply_ticket" && body.id) {
    mutateLocalStore((draft) => {
      const t = draft.supportTickets.find((x) => x.id === body.id);
      if (t) {
        if (body.reply !== undefined) t.admin_reply = body.reply;
        if (body.ticketStatus) t.status = body.ticketStatus;
      }
      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "support_ticket.updated",
        entity_type: "support_ticket",
        entity_id: body.id!,
        reason: body.reply ?? null,
        metadata: { status: body.ticketStatus },
        created_at: now,
      });
    });
    return NextResponse.json({ ok: true });
  }

  if (!body.title?.trim() || !body.body?.trim()) {
    return NextResponse.json(
      { error: "Title and message body are required." },
      { status: 400 }
    );
  }

  const created = mutateLocalStore((draft) => {
    const item = {
      id: crypto.randomUUID(),
      title: body.title!.trim().toUpperCase(),
      body: body.body!.trim(),
      is_pinned: Boolean(body.isPinned),
      scope: body.scope ?? ("all" as AnnouncementScope),
      target_game_id: body.targetGameId || null,
      target_college_id: body.targetCollegeId || null,
      target_match_id: body.targetMatchId || null,
      send_email: Boolean(body.sendEmail),
      whatsapp_status: body.sendWhatsappPlaceholder
        ? "placeholder_dispatched"
        : "placeholder_skipped",
      author_id: profile.id,
      created_at: now,
    };
    draft.announcements.unshift(item);
    draft.auditLog.unshift({
      id: crypto.randomUUID(),
      actor_id: profile.id,
      actor_role: profile.role,
      action: "announcement.published",
      entity_type: "announcement",
      entity_id: item.id,
      reason: item.title,
      metadata: { scope: item.scope, sendEmail: item.send_email },
      created_at: now,
    });
    return item;
  });

  if (body.sendEmail) {
    const store = readLocalStore();
    const targetTeams = store.teams.filter((t) => {
      if (t.status === "draft") return false;
      if (created.scope === "game" && created.target_game_id) {
        return t.game_id === created.target_game_id;
      }
      if (created.scope === "college" && created.target_college_id) {
        return t.college_id === created.target_college_id;
      }
      if (created.scope === "match" && created.target_match_id) {
        const m = store.matches.find((x) => x.id === created.target_match_id);
        return m ? m.team_a_id === t.id || m.team_b_id === t.id : false;
      }
      return true;
    });

    const emails = new Set<string>();
    for (const t of targetTeams) {
      const cap = store.profiles.find((p) => p.id === t.captain_id);
      if (cap) emails.add(cap.email);
    }

    await Promise.all(
      Array.from(emails).map((to) =>
        sendTransactionalEmail({
          to,
          subject: `[APEX AHMEDABAD '26] ${created.title}`,
          text: created.body,
        })
      )
    );
  }

  return NextResponse.json({ announcement: created });
}
