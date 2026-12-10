import { NextRequest, NextResponse } from "next/server";
import { readLocalStore } from "@/lib/data/store";
import { checkTeamAvailability } from "@/lib/registration/validation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type { Team } from "@/types/database";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const name = searchParams.get("name") ?? "";
  const collegeId = searchParams.get("collegeId") ?? "";
  const gameId = searchParams.get("gameId") ?? "";
  const excludeTeamId = searchParams.get("excludeTeamId") ?? undefined;

  let teams: Team[];
  if (isSupabaseConfigured()) {
    const admin = createAdminSupabaseClient();
    const { data } = admin
      ? await admin.from("teams").select("*")
      : { data: [] };
    teams = (data ?? []) as Team[];
  } else {
    teams = readLocalStore().teams;
  }

  const result = checkTeamAvailability(teams, {
    name,
    collegeId,
    gameId,
    excludeTeamId,
  });

  return NextResponse.json(result);
}
