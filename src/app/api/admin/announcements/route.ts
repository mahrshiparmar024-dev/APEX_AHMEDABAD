import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import type { AnnouncementScope } from "@/types/database";

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await readValidatedJson(request, "admin/announcements")) as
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
  const store = await loadDatabaseState();

  if (body.action === "toggle_pin" && body.id) {
    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      const target = store.announcements.find((x) => x.id === body.id);
      if (db && target) {
        await db
          .from("announcements")
          .update({ is_pinned: !target.is_pinned })
          .eq("id", body.id);
      }
    } else {
      mutateLocalStore((draft) => {
        const a = draft.announcements.find((x) => x.id === body.id);
        if (a) a.is_pinned = !a.is_pinned;
      });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reply_ticket" && body.id) {
    if (isSupabaseConfigured()) {
      const db = await getSupabaseDbClient();
      if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      await db
        .from("support_tickets")
        .update({
          ...(body.reply !== undefined ? { admin_reply: body.reply } : {}),
          ...(body.ticketStatus ? { status: body.ticketStatus } : {}),
        })
        .eq("id", body.id);
      await db.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "support_ticket.updated",
        entity_type: "support_ticket",
        entity_id: body.id,
        reason: body.reply ?? null,
        metadata: { status: body.ticketStatus },
      });
    } else {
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
    }
    return NextResponse.json({ ok: true });
  }

  if (!body.title?.trim() || !body.body?.trim()) {
    return NextResponse.json(
      { error: "Title and message body are required." },
      { status: 400 }
    );
  }

  const item = {
    id: crypto.randomUUID(),
    title: body.title.trim().toUpperCase(),
    body: body.body.trim(),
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

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { error } = await db.from("announcements").insert(item);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await db.from("audit_log").insert({
      actor_id: profile.id,
      actor_role: profile.role,
      action: "announcement.published",
      entity_type: "announcement",
      entity_id: item.id,
      reason: item.title,
      metadata: { scope: item.scope, sendEmail: item.send_email },
    });
  } else {
    mutateLocalStore((draft) => {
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
    });
  }

  if (body.sendEmail) {
    const targetTeams = store.teams.filter((t) => {
      if (t.status === "draft") return false;
      if (item.scope === "game" && item.target_game_id) {
        return t.game_id === item.target_game_id;
      }
      if (item.scope === "college" && item.target_college_id) {
        return t.college_id === item.target_college_id;
      }
      if (item.scope === "match" && item.target_match_id) {
        const m = store.matches.find((x) => x.id === item.target_match_id);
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
          subject: `[APEX AHMEDABAD '26] ${item.title}`,
          text: item.body,
        })
      )
    );
  }

  return NextResponse.json({ announcement: item });
}
