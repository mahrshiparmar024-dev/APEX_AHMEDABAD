import { NextRequest, NextResponse } from "next/server";
import {
  createLocalSessionToken,
  LOCAL_SESSION_COOKIE,
  SESSION_TIMEOUT_SECONDS,
} from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { checkRateLimit } from "@/lib/security/rateLimit";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const pendingOtps = new Map<string, { code: string; expiresAt: number }>();

export async function POST(request: NextRequest) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  const body = (await request.json().catch(() => null)) as
    | { action?: "send" | "verify"; email?: string; code?: string }
    | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Enter a valid college email address." },
      { status: 400 }
    );
  }

  const rate = checkRateLimit(`captain-otp:${ip}:${email}`, 8, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Retry in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  if (body?.action === "send") {
    if (isSupabaseConfigured()) {
      const supabase = await createServerSupabaseClient();
      if (!supabase) {
        return NextResponse.json({ error: "Auth unavailable" }, { status: 500 });
      }
      const { error } = await supabase.auth.signInWithOtp({ email });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true, sent: true });
    }

    const code = "482910";
    pendingOtps.set(email, { code, expiresAt: Date.now() + 10 * 60 * 1000 });
    return NextResponse.json({
      ok: true,
      sent: true,
      localDevHint:
        process.env.NODE_ENV !== "production"
          ? `Local sandbox OTP: ${code}`
          : undefined,
    });
  }

  if (body?.action === "verify") {
    const code = body?.code?.trim() ?? "";
    if (!code) {
      return NextResponse.json({ error: "Enter the 6-digit OTP code." }, { status: 400 });
    }

    if (isSupabaseConfigured()) {
      const supabase = await createServerSupabaseClient();
      if (!supabase) {
        return NextResponse.json({ error: "Auth unavailable" }, { status: 500 });
      }
      const { error } = await supabase.auth.verifyOtp({
        email,
        token: code,
        type: "email",
      });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      return NextResponse.json({ ok: true });
    }

    const record = pendingOtps.get(email);
    if (!record || record.expiresAt < Date.now() || record.code !== code) {
      return NextResponse.json(
        { error: "Invalid or expired OTP code." },
        { status: 401 }
      );
    }
    pendingOtps.delete(email);

    let profile = readLocalStore().profiles.find(
      (p) => p.email.toLowerCase() === email
    );
    if (!profile) {
      profile = mutateLocalStore((draft) => {
        const created = {
          id: crypto.randomUUID(),
          email,
          full_name: email.split("@")[0],
          role: "captain" as const,
          college_id: null,
          must_change_password: false,
          last_active_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        };
        draft.profiles.push(created);
        return created;
      });
    }

    const token = createLocalSessionToken(profile.id, profile.role);
    const response = NextResponse.json({ ok: true, profileId: profile.id });
    response.cookies.set(LOCAL_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TIMEOUT_SECONDS,
      secure: process.env.NODE_ENV === "production",
    });
    return response;
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
