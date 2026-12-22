import { isSameOriginRequest } from "@/lib/security/input";
import { NextResponse } from "next/server";
import { LOCAL_SESSION_COOKIE } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    await supabase?.auth.signOut();
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(LOCAL_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
