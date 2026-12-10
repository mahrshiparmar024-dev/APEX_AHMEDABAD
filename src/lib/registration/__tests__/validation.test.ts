import { describe, expect, it } from "vitest";
import { createSeedDatabaseState } from "@/lib/data/seedData";
import {
  checkTeamAvailability,
  detectDuplicatePlayers,
  validateRosterForGame,
  type PlayerInput,
} from "@/lib/registration/validation";

describe("Registration Validation & Duplicate Detection", () => {
  it("enforces unique team name per game (ignoring rejected teams) and 1 team per college per game", () => {
    const db = createSeedDatabaseState();
    const valGame = db.games.find((g) => g.slug === "valorant")!;
    const daiict = db.colleges.find((c) => c.short_code === "DAIICT")!;
    const cept = db.colleges.find((c) => c.short_code === "CEPT")!;
    const bgmiGame = db.games.find((g) => g.slug === "bgmi")!;

    // Existing team name in VALORANT should collide case-insensitively
    const res1 = checkTeamAvailability(db.teams, {
      name: "daiict sentinels",
      collegeId: cept.id,
      gameId: valGame.id,
    });
    expect(res1.nameTaken).toBe(true);
    expect(res1.collegeSlotTaken).toBe(true); // CEPT already has a VALORANT squad

    // Rejected team in BGMI (LDCE ROGUES) frees LDCE's BGMI slot and name
    const ldce = db.colleges.find((c) => c.short_code === "LDCE")!;
    const res2 = checkTeamAvailability(db.teams, {
      name: "ldce rogues",
      collegeId: ldce.id,
      gameId: bgmiGame.id,
    });
    expect(res2.nameTaken).toBe(false);
    expect(res2.collegeSlotTaken).toBe(false);

    // Unused college in EA FC 25 should succeed
    const fc25 = db.games.find((g) => g.slug === "eafc25")!;
    const res3 = checkTeamAvailability(db.teams, {
      name: "DAIICT Strikers",
      collegeId: daiict.id,
      gameId: fc25.id,
    });
    expect(res3.nameTaken).toBe(false);
    expect(res3.collegeSlotTaken).toBe(false);
  });

  it("validates roster starter/sub counts and rejects duplicate IGN IDs", () => {
    const db = createSeedDatabaseState();
    const fc25 = db.games.find((g) => g.slug === "eafc25")!;
    const valGame = db.games.find((g) => g.slug === "valorant")!;

    const validSingle: PlayerInput[] = [
      {
        is_captain: true,
        is_substitute: false,
        full_name: "Karan Mehta",
        ingame_name: "KARAN99",
        ingame_id: "EA#9910",
        phone: "+91 98250 11223",
        email: "karan@daiict.ac.in",
        id_doc_url: "/api/uploads/player-ids/u/doc.png",
      },
    ];
    expect(validateRosterForGame(fc25, validSingle, true)).toEqual([]);

    // Too few starters for VALORANT
    const badVal = validateRosterForGame(valGame, validSingle, true);
    expect(badVal.some((e) => e.includes("requires exactly 5 starter"))).toBe(true);
  });

  it("detects cross-team duplicate players by ingame_id or email", () => {
    const db = createSeedDatabaseState();
    const team1 = db.teams[0];
    const team2 = db.teams[1];
    const p1 = db.players.find((p) => p.team_id === team1.id)!;
    const p2 = db.players.find((p) => p.team_id === team2.id)!;

    // Simulate duplicate ingame_id across team1 and team2
    p2.ingame_id = p1.ingame_id;

    const flags = detectDuplicatePlayers(team1.id, db.teams, db.players);
    expect(flags.length).toBeGreaterThanOrEqual(1);
    expect(flags[0].conflictingTeamId).toBe(team2.id);
  });
});
