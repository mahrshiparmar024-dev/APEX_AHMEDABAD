import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getSessionSecret } from "@/lib/security/crypto";
import {
  isLocalFallbackAllowed,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { readLocalStore } from "@/lib/data/store";
import type { Profile, UserRole } from "@/types/database";

export const LOCAL_SESSION_COOKIE = "apex_session";
export const SESSION_TIMEOUT_SECONDS = 60 * 60 * 8; // 8 hours

interface LocalSessionPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createLocalSessionToken(userId: string, role: UserRole): string {
  const payload: LocalSessionPayload = {
    sub: userId,
    role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TIMEOUT_SECONDS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyLocalSessionToken(token: string): LocalSessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const expectedSig = signPayload(payloadB64);

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as LocalSessionPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getCurrentProfile(): Promise<Profile | null> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) return null;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .single();
    return (data as Profile | null) ?? null;
  }

  if (!isLocalFallbackAllowed()) {
    return null;
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  if (!token) return null;
  const verified = verifyLocalSessionToken(token);
  if (!verified) return null;

  const store = readLocalStore();
  return store.profiles.find((p) => p.id === verified.sub) ?? null;
}

export function isAdminRole(role: UserRole | undefined | null): boolean {
  return (
    role === "super_admin" ||
    role === "college_coordinator" ||
    role === "referee"
  );
}

/** API access requires completion of the forced password change. */
export async function getApiProfile(): Promise<Profile | null> {
  const profile = await getCurrentProfile();
  return profile?.must_change_password ? null : profile;
}
