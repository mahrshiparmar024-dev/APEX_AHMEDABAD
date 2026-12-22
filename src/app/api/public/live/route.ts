import { connection, NextResponse } from "next/server";
import { loadPublicLiveSnapshot } from "@/lib/data/repository";
import { requireSupabaseProductionResponse } from "@/lib/supabase/config";

export async function GET() {
  await connection();
  const blocked = requireSupabaseProductionResponse();
  if (blocked) return blocked;
  const snapshot = await loadPublicLiveSnapshot();
  return NextResponse.json(snapshot);
}
