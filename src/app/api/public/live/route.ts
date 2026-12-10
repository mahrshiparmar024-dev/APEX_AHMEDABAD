import { NextResponse } from "next/server";
import { readLocalStore } from "@/lib/data/store";

export async function GET() {
  const store = readLocalStore();
  return NextResponse.json({
    games: store.games.filter((g) => g.is_active).sort((a, b) => a.sort_order - b.sort_order),
    colleges: store.colleges,
    teams: store.teams.filter((t) => t.status !== "draft"),
    tournaments: store.tournaments,
    matches: store.matches,
    matchProofs: store.matchProofs,
    announcements: store.announcements,
  });
}
