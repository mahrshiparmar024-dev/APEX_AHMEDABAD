import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import type { UserRole } from "@/types/database";
import { hashPassword } from "@/lib/security/password";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

type SettingsBody =
  | {
      action: "update_general";
      name: string;
      organizer: string;
      mode: string;
      venue: string;
      dates_label: string;
      entry_fee_label: string;
      prize_pool_total: string;
      registration_deadline: string;
      event_start_at: string;
      rules_markdown: string;
      contact_email: string;
    }
  | {
      action: "update_game";
      gameId: string;
      team_size: number;
      subs_allowed: number;
      prize_pool: string;
      format_summary: string;
    }
  | {
      action: "create_admin";
      email: string;
      full_name: string;
      role: Exclude<UserRole, "captain">;
      college_id: string | null;
      tempPassword: string;
    };

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getApiProfile();
  if (!profile || profile.role !== "super_admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await readValidatedJson(request, "admin/settings")) as SettingsBody | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (body.action === "update_general") {
    if (isSupabaseConfigured()) {
      const admin = createAdminSupabaseClient();
      if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const { data: current } = await admin.from("tournament_settings").select("id").limit(1).maybeSingle();
      if (!current) return NextResponse.json({ error: "Settings row missing" }, { status: 404 });
      const { error } = await admin
        .from("tournament_settings")
        .update({
          name: body.name.trim(),
          organizer: body.organizer.trim(),
          mode: body.mode.trim(),
          venue: body.venue.trim(),
          dates_label: body.dates_label.trim(),
          entry_fee_label: body.entry_fee_label.trim(),
          prize_pool_total: body.prize_pool_total.trim(),
          registration_deadline: body.registration_deadline,
          event_start_at: body.event_start_at,
          rules_markdown: body.rules_markdown,
          contact_email: body.contact_email.trim(),
          updated_at: now,
        })
        .eq("id", current.id);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await admin.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "settings.general_updated",
        entity_type: "tournament_settings",
        entity_id: current.id,
        reason: "Updated tournament metadata and rules",
        metadata: { name: body.name.trim() },
      });
      return NextResponse.json({ ok: true });
    }

    mutateLocalStore((draft) => {
      draft.settings.name = body.name.trim();
      draft.settings.organizer = body.organizer.trim();
      draft.settings.mode = body.mode.trim();
      draft.settings.venue = body.venue.trim();
      draft.settings.dates_label = body.dates_label.trim();
      draft.settings.entry_fee_label = body.entry_fee_label.trim();
      draft.settings.prize_pool_total = body.prize_pool_total.trim();
      draft.settings.registration_deadline = body.registration_deadline;
      draft.settings.event_start_at = body.event_start_at;
      draft.settings.rules_markdown = body.rules_markdown;
      draft.settings.contact_email = body.contact_email.trim();
      draft.settings.updated_at = now;

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "settings.general_updated",
        entity_type: "tournament_settings",
        entity_id: draft.settings.id,
        reason: "Updated tournament metadata and rules",
        metadata: { name: draft.settings.name },
        created_at: now,
      });
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update_game") {
    if (isSupabaseConfigured()) {
      const admin = createAdminSupabaseClient();
      if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
      const teamSize = Math.max(1, Number(body.team_size) || 1);
      const subsAllowed = Math.max(0, Number(body.subs_allowed) || 0);
      const { error } = await admin
        .from("games")
        .update({
          team_size: teamSize,
          subs_allowed: subsAllowed,
          prize_pool: body.prize_pool.trim(),
          format_summary: body.format_summary.trim(),
        })
        .eq("id", body.gameId);
      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await admin.from("audit_log").insert({
        actor_id: profile.id,
        actor_role: profile.role,
        action: "settings.game_updated",
        entity_type: "game",
        entity_id: body.gameId,
        reason: "Updated game roster/prize config",
        metadata: { team_size: teamSize, subs_allowed: subsAllowed },
      });
      return NextResponse.json({ ok: true });
    }

    mutateLocalStore((draft) => {
      const g = draft.games.find((x) => x.id === body.gameId);
      if (!g) return;
      g.team_size = Math.max(1, Number(body.team_size) || 1);
      g.subs_allowed = Math.max(0, Number(body.subs_allowed) || 0);
      g.prize_pool = body.prize_pool.trim();
      g.format_summary = body.format_summary.trim();

      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "settings.game_updated",
        entity_type: "game",
        entity_id: g.id,
        reason: `Updated ${g.name} roster/prize config`,
        metadata: { team_size: g.team_size, subs_allowed: g.subs_allowed },
        created_at: now,
      });
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "create_admin") {
    const email = body.email.trim().toLowerCase();
    if (!email || body.tempPassword.length < 10) {
      return NextResponse.json(
        { error: "Valid email and 10+ char temporary password required." },
        { status: 400 }
      );
    }
    if (!body.full_name.trim()) {
      return NextResponse.json({ error: "Full name is required." }, { status: 400 });
    }
    if (
      !["super_admin", "referee", "college_coordinator"].includes(body.role) ||
      (body.role === "college_coordinator" && !body.college_id)
    ) {
      return NextResponse.json(
        { error: "Choose a valid role and assign a college coordinator to a college." },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const admin = createAdminSupabaseClient();
      if (!admin) {
        return NextResponse.json({ error: "Admin provisioning unavailable." }, { status: 500 });
      }
      const { data: created, error: authError } = await admin.auth.admin.createUser({
        email,
        password: body.tempPassword,
        email_confirm: true,
        user_metadata: { full_name: body.full_name.trim() },
      });
      if (authError || !created.user) {
        return NextResponse.json(
          { error: authError?.message ?? "Could not create account." },
          { status: 400 }
        );
      }

      const newProfile = {
        id: created.user.id,
        email,
        full_name: body.full_name.trim(),
        role: body.role,
        college_id: body.role === "college_coordinator" ? body.college_id : null,
        must_change_password: true,
        last_active_at: null,
        created_at: now,
      };
      const { error: profileError } = await admin.from("profiles").insert(newProfile);
      if (profileError) {
        await admin.auth.admin.deleteUser(created.user.id);
        return NextResponse.json({ error: profileError.message }, { status: 400 });
      }
      return NextResponse.json({ profile: newProfile });
    }

    const store = readLocalStore();
    if (store.profiles.some((p) => p.email.toLowerCase() === email)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const newProfile = mutateLocalStore((draft) => {
      const p = {
        id: crypto.randomUUID(),
        email,
        full_name: body.full_name.trim(),
        role: body.role,
        college_id: body.role === "college_coordinator" ? body.college_id : null,
        must_change_password: true,
        last_active_at: null,
        created_at: now,
      };
      draft.profiles.push(p);
      draft.localPasswords[email] = hashPassword(body.tempPassword);
      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: "admin.account_provisioned",
        entity_type: "profile",
        entity_id: p.id,
        reason: `Created ${body.role} account for ${email}`,
        metadata: { role: body.role },
        created_at: now,
      });
      return p;
    });

    return NextResponse.json({ profile: newProfile });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
