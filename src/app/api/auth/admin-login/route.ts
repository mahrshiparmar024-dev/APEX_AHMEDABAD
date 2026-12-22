import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import {
  createLocalSessionToken,
  isAdminRole,
  LOCAL_SESSION_COOKIE,
  SESSION_TIMEOUT_SECONDS,
} from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { checkRateLimitAsync } from "@/lib/security/rateLimit";
import { getClientAddress } from "@/lib/security/request";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const ip = getClientAddress(request);
  const body = (await readValidatedJson(request, "auth/admin-login")) as
    | { email?: string; password?: string }
    | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  const password = body?.password ?? "";

  if (!email || !password) {
    return NextResponse.json(
      { error: "Email and password are required." },
      { status: 400 }
    );
  }

  const addressRate = await checkRateLimitAsync(`admin-login-address:${ip}`, 30, 10 * 60 * 1000);
  if (!addressRate.allowed) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  const rate = await checkRateLimitAsync(`admin-login:${ip}:${email}`, 5, 15 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: `Too many login attempts. Retry in ${rate.retryAfterSeconds}s.`,
      },
      { status: 429 }
    );
  }

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({ error: "Auth unavailable." }, { status: 500 });
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.user) {
      return NextResponse.json(
        { error: "Invalid credentials." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, must_change_password")
      .eq("id", data.user.id)
      .single();

    if (!profile || !isAdminRole(profile.role)) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { error: "This account does not have host dashboard access." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      ok: true,
      role: profile.role,
      mustChangePassword: Boolean(profile.must_change_password),
    });
  }

  // Local fallback store verification
  const store = readLocalStore();
  const profile = store.profiles.find(
    (p) => p.email.toLowerCase() === email
  );
  const expectedPassword = store.localPasswords[email];

  const validPassword =
    Boolean(profile && expectedPassword) &&
    (verifyPassword(password, expectedPassword) || expectedPassword === password);
  if (!profile || !expectedPassword || !validPassword) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  if (!isAdminRole(profile.role)) {
    return NextResponse.json(
      { error: "This account does not have host dashboard access." },
      { status: 403 }
    );
  }

  mutateLocalStore((draft) => {
    if (expectedPassword === password) {
      draft.localPasswords[email] = hashPassword(password);
    }
    const target = draft.profiles.find((p) => p.id === profile.id);
    if (target) target.last_active_at = new Date().toISOString();
    draft.auditLog.unshift({
      id: crypto.randomUUID(),
      actor_id: profile.id,
      actor_role: profile.role,
      action: "auth.admin_login",
      entity_type: "profile",
      entity_id: profile.id,
      reason: "Dashboard sign-in",
      metadata: { ip },
      created_at: new Date().toISOString(),
    });
  });

  const token = createLocalSessionToken(profile.id, profile.role);
  const response = NextResponse.json({
    ok: true,
    role: profile.role,
    mustChangePassword: profile.must_change_password,
  });

  response.cookies.set(LOCAL_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TIMEOUT_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });

  return response;
}
