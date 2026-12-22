import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile, isAdminRole } from "@/lib/auth/session";
import { mutateLocalStore } from "@/lib/data/store";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { hashPassword } from "@/lib/security/password";

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const profile = await getCurrentProfile();
  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await readValidatedJson(request, "auth/change-password")) as
    | { newPassword?: string }
    | null;
  const newPassword = body?.newPassword ?? "";

  if (newPassword.length < 10) {
    return NextResponse.json(
      { error: "Password must be at least 10 characters." },
      { status: 400 }
    );
  }

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Auth unavailable" }, { status: 500 });
    }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    const admin = createAdminSupabaseClient();
    if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { error: profileError } = await admin
      .from("profiles")
      .update({ must_change_password: false })
      .eq("id", profile.id);
    if (profileError) return NextResponse.json({ error: "Profile update failed" }, { status: 500 });

    return NextResponse.json({ ok: true });
  }

  mutateLocalStore((draft) => {
    draft.localPasswords[profile.email.toLowerCase()] = hashPassword(newPassword);
    const p = draft.profiles.find((x) => x.id === profile.id);
    if (p) p.must_change_password = false;
    draft.auditLog.unshift({
      id: crypto.randomUUID(),
      actor_id: profile.id,
      actor_role: profile.role,
      action: "auth.password_changed",
      entity_type: "profile",
      entity_id: profile.id,
      reason: "Forced first-login password update",
      metadata: {},
      created_at: new Date().toISOString(),
    });
  });

  return NextResponse.json({ ok: true });
}
