import { NextRequest, NextResponse } from "next/server";
import { getCurrentProfile } from "@/lib/auth/session";
import { getSupabaseDbClient, loadDatabaseState } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import { computeLeaderboardStandings } from "@/lib/bracket/roundRobin";
import { isSupabaseConfigured } from "@/lib/supabase/config";

function csvEscape(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(csvEscape).join(","),
    ...rows.map((r) => r.map(csvEscape).join(",")),
  ].join("\n");
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ type: string }> }
) {
  const profile = await getCurrentProfile();
  if (
    !profile ||
    (profile.role !== "super_admin" && profile.role !== "college_coordinator")
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (profile.role === "college_coordinator" && !profile.college_id) {
    return NextResponse.json({ error: "Coordinator account is not assigned to a college." }, { status: 403 });
  }

  const { type } = await context.params;
  if (
    profile.role === "college_coordinator" &&
    !["registrations", "rosters"].includes(type)
  ) {
    return NextResponse.json(
      { error: "Coordinators may only export registrations and rosters." },
      { status: 403 }
    );
  }

  const store = await loadDatabaseState();
  const scopedTeams =
    profile.role === "college_coordinator" && profile.college_id
      ? store.teams.filter(
          (t) => t.college_id === profile.college_id && t.status !== "draft"
        )
      : store.teams.filter((t) => t.status !== "draft");

  const collegeMap: Record<string, string> = {};
  store.colleges.forEach((c) => {
    collegeMap[c.id] = c.short_code;
  });
  const gameMap: Record<string, string> = {};
  store.games.forEach((g) => {
    gameMap[g.id] = g.name;
  });
  const teamMap: Record<string, string> = {};
  store.teams.forEach((t) => {
    teamMap[t.id] = t.name;
  });

  let csv = "";

  if (type === "registrations") {
    csv = toCsv(
      ["Team ID", "Team Name", "College", "Game", "Status", "Seed", "Submitted At"],
      scopedTeams.map((t) => [
        t.id,
        t.name,
        collegeMap[t.college_id] ?? "",
        gameMap[t.game_id] ?? "",
        t.status,
        t.seed ?? "",
        t.submitted_at ?? "",
      ])
    );
  } else if (type === "rosters") {
    const teamIds = new Set(scopedTeams.map((t) => t.id));
    const players = store.players.filter((p) => teamIds.has(p.team_id));
    csv = toCsv(
      [
        "Team",
        "Role",
        "Full Name",
        "IGN",
        "In-Game ID",
        "Phone",
        "Email",
        "Verified",
      ],
      players.map((p) => [
        teamMap[p.team_id] ?? "",
        p.is_captain ? "Captain" : p.is_substitute ? "Substitute" : "Starter",
        p.full_name,
        p.ingame_name,
        p.ingame_id,
        p.phone,
        p.email,
        p.verified ? "YES" : "NO",
      ])
    );
  } else if (type === "results") {
    csv = toCsv(
      [
        "Match Code",
        "Round",
        "Team A",
        "Score A",
        "Team B",
        "Score B",
        "Winner",
        "Status",
        "Scheduled At",
      ],
      store.matches.map((m) => [
        m.match_code,
        m.round,
        m.team_a_id ? teamMap[m.team_a_id] ?? "TBD" : "TBD",
        m.score_a,
        m.team_b_id ? teamMap[m.team_b_id] ?? "TBD" : "TBD",
        m.score_b,
        m.winner_id ? teamMap[m.winner_id] ?? "" : "",
        m.status,
        m.scheduled_at ?? "",
      ])
    );
  } else if (type === "leaderboard") {
    const allRows: unknown[][] = [];
    for (const g of store.games) {
      const gTeams = store.teams.filter(
        (t) => t.game_id === g.id && t.status === "approved"
      );
      const tIds = new Set(
        store.tournaments.filter((tr) => tr.game_id === g.id).map((tr) => tr.id)
      );
      const gMatches = store.matches.filter((m) => tIds.has(m.tournament_id));
      const standings = computeLeaderboardStandings({
        teams: gTeams,
        matches: gMatches,
        collegeCodesById: collegeMap,
      });
      standings.forEach((s, idx) => {
        allRows.push([
          g.name,
          idx + 1,
          s.teamName,
          s.collegeCode,
          s.played,
          s.won,
          s.lost,
          s.points,
        ]);
      });
    }
    csv = toCsv(
      ["Game", "Rank", "Team", "College", "Played", "Won", "Lost", "Points"],
      allRows
    );
  } else {
    return NextResponse.json({ error: "Unknown export type." }, { status: 404 });
  }

  if (isSupabaseConfigured()) {
    const db = await getSupabaseDbClient();
    await db?.from("audit_log").insert({
      actor_id: profile.id,
      actor_role: profile.role,
      action: `export.${type}`,
      entity_type: "export",
      entity_id: null,
      reason: `Downloaded ${type}.csv`,
      metadata: { role: profile.role },
    });
  } else {
    mutateLocalStore((draft) => {
      draft.auditLog.unshift({
        id: crypto.randomUUID(),
        actor_id: profile.id,
        actor_role: profile.role,
        action: `export.${type}`,
        entity_type: "export",
        entity_id: null,
        reason: `Downloaded ${type}.csv`,
        metadata: { role: profile.role },
        created_at: new Date().toISOString(),
      });
    });
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="apex-${type}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
