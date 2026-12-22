import { readValidatedJson } from "@/lib/security/input";
import { NextRequest, NextResponse } from "next/server";
import {
  createLocalSessionToken,
  LOCAL_SESSION_COOKIE,
  SESSION_TIMEOUT_SECONDS,
} from "@/lib/auth/session";
import { mutateLocalStore, readLocalStore } from "@/lib/data/store";
import { checkRateLimitAsync } from "@/lib/security/rateLimit";
import { getSessionSecret } from "@/lib/security/crypto";
import { getClientAddress } from "@/lib/security/request";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sendTransactionalEmail } from "@/lib/notifications/email";
import crypto from "node:crypto";

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function hashOtp(email: string, code: string): string {
  return crypto
    .createHash("sha256")
    .update(`${email}:${code}:${getSessionSecret()}`)
    .digest("hex");
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const ip = getClientAddress(request);
  const body = (await readValidatedJson(request, "auth/captain-otp")) as
    | { action?: "send" | "verify"; email?: string; code?: string }
    | null;

  const email = body?.email?.trim().toLowerCase() ?? "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { error: "Enter a valid email address. College-only domains are not required." },
      { status: 400 }
    );
  }

  const addressRate = await checkRateLimitAsync(`captain-otp-address:${ip}`, 30, 10 * 60 * 1000);
  if (!addressRate.allowed) return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  const rate = await checkRateLimitAsync(`captain-otp:${ip}:${email}`, 8, 10 * 60 * 1000);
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

    const code = crypto.randomInt(100000, 1000000).toString();
    const now = new Date();
    mutateLocalStore((draft) => {
      draft.emailVerificationChallenges = draft.emailVerificationChallenges.filter(
        (challenge) => challenge.email !== email
      );
      draft.emailVerificationChallenges.push({
        email,
        code_hash: hashOtp(email, code),
        expires_at: new Date(now.getTime() + OTP_TTL_MS).toISOString(),
        attempts: 0,
        created_at: now.toISOString(),
      });
    });
    const delivery = await sendTransactionalEmail({
      to: email,
      subject: "APEX AHMEDABAD '26 — Verify your captain email",
      text: `Your APEX AHMEDABAD '26 verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
    });
    if (!delivery.delivered) {
      return NextResponse.json(
        { error: "Email delivery is not configured. Add the transactional email provider before production use." },
        { status: 503 }
      );
    }
    return NextResponse.json({
      ok: true,
      sent: true,
      localDevHint:
        process.env.NODE_ENV !== "production" && process.env.ALLOW_DEV_OTP_HINT === "true"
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
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: "Email verification session could not be created." }, { status: 401 });
      }
      const admin = createAdminSupabaseClient();
      if (admin) {
        const { error: profileError } = await admin.from("profiles").upsert(
          {
            id: user.id,
            email,
            full_name: user.user_metadata?.full_name ?? email.split("@")[0],
            role: "captain",
          },
          { onConflict: "id", ignoreDuplicates: true }
        );
        if (profileError) {
          return NextResponse.json({ error: "Profile setup failed." }, { status: 500 });
        }
      }
      return NextResponse.json({ ok: true });
    }

    const record = readLocalStore().emailVerificationChallenges.find(
      (challenge) => challenge.email === email
    );
    if (
      !record ||
      new Date(record.expires_at).getTime() < Date.now() ||
      record.attempts >= MAX_OTP_ATTEMPTS ||
      record.code_hash !== hashOtp(email, code)
    ) {
      mutateLocalStore((draft) => {
        const challenge = draft.emailVerificationChallenges.find(
          (item) => item.email === email
        );
        if (challenge) challenge.attempts += 1;
      });
      return NextResponse.json(
        { error: "Invalid or expired OTP code." },
        { status: 401 }
      );
    }
    mutateLocalStore((draft) => {
      draft.emailVerificationChallenges = draft.emailVerificationChallenges.filter(
        (challenge) => challenge.email !== email
      );
    });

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
