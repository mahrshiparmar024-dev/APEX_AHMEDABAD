import { describe, expect, it } from "vitest";
import { createSeedDatabaseState } from "@/lib/data/seedData";
import {
  buildStandardSeedOrder,
  generateSingleEliminationMatches,
} from "../singleElimination";
import { generateDoubleEliminationMatches } from "../doubleElimination";
import {
  computeLeaderboardStandings,
  generateRoundRobinMatches,
} from "../roundRobin";
import { detectScheduleConflicts } from "../scheduleConflicts";
import {
  applyMatchAdvancementInMemory,
  processCheckInCutoffsInMemory,
} from "../advancement";

describe("Tournament & Bracket Engine", () => {
  it("builds standard symmetric seed order and Single Elimination with top-seed byes", () => {
    expect(buildStandardSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);

    const db = createSeedDatabaseState();
    const sixTeams = db.teams.slice(0, 6);
    const matches = generateSingleEliminationMatches({
      tournamentId: "t-1",
      codePrefix: "VAL",
      seededTeams: sixTeams,
    });

    // 8-slot bracket -> 4 + 2 + 1 = 7 matches
    expect(matches).toHaveLength(7);
    const round1 = matches.filter((m) => m.round === 1);
    const round2 = matches.filter((m) => m.round === 2);

    // Top 2 seeds receive Round 1 byes and advance straight to Round 2
    const byeMatches = round1.filter((m) => m.status === "completed");
    expect(byeMatches).toHaveLength(2);
    expect(byeMatches.map((m) => m.winner_id)).toEqual([
      sixTeams[0].id,
      sixTeams[1].id,
    ]);
    expect(round2[0].team_a_id).toBe(sixTeams[0].id);
    expect(round2[1].team_a_id).toBe(sixTeams[1].id);
  });

  it("generates Double Elimination with winners, losers, GF1 and GF2 bracket reset", () => {
    const db = createSeedDatabaseState();
    const fourTeams = db.teams.slice(0, 4);
    const matches = generateDoubleEliminationMatches({
      tournamentId: "t-de",
      codePrefix: "CS2",
      seededTeams: fourTeams,
    });

    const winners = matches.filter((m) => m.bracket_side === "winners");
    const losers = matches.filter((m) => m.bracket_side === "losers");
    const grandFinals = matches.filter((m) => m.bracket_side === "grand_final");

    expect(winners).toHaveLength(3);
    expect(losers.length).toBeGreaterThanOrEqual(2);
    expect(grandFinals).toHaveLength(2);
    expect(winners[0].loser_next_match_id).toBe(losers[0].id);
  });

  it("generates Round Robin via circle method and ranks with H2H + score diff tiebreakers", () => {
    const db = createSeedDatabaseState();
    const fourTeams = db.teams.slice(0, 4).map((t, i) => ({ ...t, seed: i + 1 }));
    const rrMatches = generateRoundRobinMatches({
      tournamentId: "t-rr",
      codePrefix: "FC25",
      seededTeams: fourTeams,
    });

    // 4 teams -> 3 rounds * 2 matches = 6 matches
    expect(rrMatches).toHaveLength(6);

    // Build controlled tie scenario: Team 0 and Team 1 both have 3 pts, Team 1 beat Team 0 H2H
    const fullMatches = rrMatches.map((m) => ({
      ...m,
      map_scores: [],
      scheduled_at: null,
      venue_label: null,
      referee_id: null,
      team_a_checked_in_at: null,
      team_b_checked_in_at: null,
      team_a_confirmed: false,
      team_b_confirmed: false,
      override_reason: null,
      created_at: "",
      updated_at: "",
    }));

    const t0v1 = fullMatches.find(
      (m) =>
        (m.team_a_id === fourTeams[0].id && m.team_b_id === fourTeams[1].id) ||
        (m.team_a_id === fourTeams[1].id && m.team_b_id === fourTeams[0].id)
    )!;
    t0v1.status = "completed";
    t0v1.winner_id = fourTeams[1].id;
    t0v1.score_a = t0v1.team_a_id === fourTeams[1].id ? 2 : 0;
    t0v1.score_b = t0v1.team_b_id === fourTeams[1].id ? 2 : 0;

    // Team 0 beats Team 2
    const t0v2 = fullMatches.find(
      (m) =>
        (m.team_a_id === fourTeams[0].id && m.team_b_id === fourTeams[2].id) ||
        (m.team_a_id === fourTeams[2].id && m.team_b_id === fourTeams[0].id)
    )!;
    t0v2.status = "completed";
    t0v2.winner_id = fourTeams[0].id;
    t0v2.score_a = t0v2.team_a_id === fourTeams[0].id ? 3 : 0;
    t0v2.score_b = t0v2.team_b_id === fourTeams[0].id ? 3 : 0;

    const collegeCodes: Record<string, string> = {};
    db.colleges.forEach((c) => {
      collegeCodes[c.id] = c.short_code;
    });

    const standings = computeLeaderboardStandings({
      teams: fourTeams,
      matches: fullMatches,
      collegeCodesById: collegeCodes,
    });

    expect(standings[0].points).toBe(3);
    expect(standings[1].points).toBe(3);
    // H2H tiebreaker puts Team 1 ahead of Team 0 despite smaller scoreDiff
    expect(standings[0].teamId).toBe(fourTeams[1].id);
  });

  it("detects overlapping team slots and referee double-booking", () => {
    const db = createSeedDatabaseState();
    const liveMatch = db.matches.find((m) => m.match_code === "VAL-SF-02")!;
    const conflicts = detectScheduleConflicts({
      candidateMatch: {
        id: "new-match",
        team_a_id: liveMatch.team_a_id,
        team_b_id: null,
        referee_id: liveMatch.referee_id,
        scheduled_at: liveMatch.scheduled_at,
      },
      allMatches: db.matches,
    });

    expect(conflicts.some((c) => c.type === "team_overlap")).toBe(true);
    expect(conflicts.some((c) => c.type === "referee_double_booked")).toBe(true);
  });

  it("advances winners atomically and auto-forfeits missed check-ins past cutoff", () => {
    const db = createSeedDatabaseState();
    const rrMatch = db.matches.find((m) => m.match_code === "FC25-RR-01")!;
    // FC25-RR-01 has team_a checked in and team_b NOT checked in; set scheduled_at to past
    rrMatch.scheduled_at = "2026-01-01T10:00:00.000Z";
    const count = processCheckInCutoffsInMemory(db, Date.now());
    expect(count).toBe(1);
    expect(rrMatch.status).toBe("forfeit");
    expect(rrMatch.winner_id).toBe(rrMatch.team_a_id);

    // Advance VAL-SF-02 winner into VAL-GF-01 slot B
    const sf2 = db.matches.find((m) => m.match_code === "VAL-SF-02")!;
    const gf = db.matches.find((m) => m.match_code === "VAL-GF-01")!;
    applyMatchAdvancementInMemory(db, {
      matchId: sf2.id,
      winnerId: sf2.team_a_id,
      scoreA: 2,
      scoreB: 1,
      status: "completed",
      actorId: db.profiles[0].id,
      actorRole: "super_admin",
    });
    expect(gf.team_b_id).toBe(sf2.team_a_id);
  });
});
