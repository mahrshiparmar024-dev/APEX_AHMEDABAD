import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getApiProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { processCheckInCutoffsInMemory } from "@/lib/bracket/advancement";
import { dispatchReleasedRoomCredentials } from "@/lib/notifications/matchEmails";
import {
  isSupabaseConfigured,
  requireSupabaseProductionResponse,
} from "@/lib/supabase/config";

function hasValidCronSecret(request: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) return false;
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(request: NextRequest) {
  if (!hasValidCronSecret(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return POST(request);
}

export async function POST(request: NextRequest) {
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;

  const cronAuthorized = hasValidCronSecret(request);
  if (!cronAuthorized) {
    const profile = await getApiProfile();
    if (!profile || profile.role !== "super_admin") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  let forfeitsProcessed = 0;
  const now = new Date();

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    if (!db) return NextResponse.json({ error: "Database unavailable" }, { status: 503 });
    const { data, error } = await db.rpc("process_checkin_cutoffs");
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    forfeitsProcessed = Number(data ?? 0);
  } else {
    forfeitsProcessed = mutateLocalStore((draft) =>
      processCheckInCutoffsInMemory(draft, now.getTime())
    );
  }

  // Dispatch room credential release notices only for verified & approved squads
  const store = await loadDatabaseState();
  const roomEmailsSent = await dispatchReleasedRoomCredentials({ store });

  return NextResponse.json({
    ok: true,
    forfeitsProcessed,
    roomEmailsSent,
  });
}
