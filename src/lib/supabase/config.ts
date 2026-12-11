import { NextResponse } from "next/server";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isLocalFallbackAllowed(): boolean {
  if (process.env.ALLOW_LOCAL_FALLBACK === "true") return true;
  return process.env.NODE_ENV !== "production";
}

export function requireSupabaseProductionResponse(): NextResponse | null {
  if (!isSupabaseConfigured() && !isLocalFallbackAllowed()) {
    return NextResponse.json(
      { error: "Supabase database and auth must be configured in production." },
      { status: 503 }
    );
  }
  return null;
}

export function getSupabaseEnv() {
  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  };
}
