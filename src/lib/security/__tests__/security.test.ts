import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { hashPassword, verifyPassword } from "../password";
import { getClientAddress } from "../request";
import { checkRateLimitAsync } from "../rateLimit";
import { validateRosterForGame } from "@/lib/registration/validation";
import { isSquadFullyVerifiedForCredentials } from "@/lib/notifications/matchEmails";
import { isLocalFallbackAllowed } from "@/lib/supabase/config";
import type { Game, Player, Team } from "@/types/database";

const ORIG_TRUST_PROXY = process.env.TRUST_PROXY;

afterEach(() => {
  if (ORIG_TRUST_PROXY === undefined) {
    delete process.env.TRUST_PROXY;
  } else {
    process.env.TRUST_PROXY = ORIG_TRUST_PROXY;
  }
});

describe("Security Helpers & Roster Verification", () => {
  it("hashes passwords with unique salts and verifies correctly", () => {
    const h1 = hashPassword("Apex#2026!Strong");
    const h2 = hashPassword("Apex#2026!Strong");
    expect(h1).not.toBe(h2);
    expect(verifyPassword("Apex#2026!Strong", h1)).toBe(true);
    expect(verifyPassword("WrongPassword", h1)).toBe(false);
    expect(verifyPassword("Apex#2026!Strong", "invalid-format")).toBe(false);
  });

  it("ignores proxy IP headers unless TRUST_PROXY=true", () => {
    delete process.env.TRUST_PROXY;
    const reqUntrusted = new NextRequest("http://localhost:3000/api/auth/admin-login", {
      headers: {
        "x-forwarded-for": "203.0.113.42, 10.0.0.1",
        "x-real-ip": "198.51.100.7",
      },
    });
    expect(getClientAddress(reqUntrusted)).not.toBe("203.0.113.42");

    process.env.TRUST_PROXY = "true";
    expect(getClientAddress(reqUntrusted)).toBe("203.0.113.42");

    const reqRealIp = new NextRequest("http://localhost:3000/api/auth/admin-login", {
      headers: { "x-real-ip": "198.51.100.7" },
    });
    expect(getClientAddress(reqRealIp)).toBe("198.51.100.7");
  });

  it("enforces rate limits asynchronously via local fallback when Supabase is unset", async () => {
    const key = `test-rate-limit-${Date.now()}-${Math.random()}`;
    const first = await checkRateLimitAsync(key, 2, 60_000);
    const second = await checkRateLimitAsync(key, 2, 60_000);
    const third = await checkRateLimitAsync(key, 2, 60_000);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
  });

  it("requires College ID documents for every player when requireDocs is true", () => {
    const game: Game = {
      id: "game-test",
      slug: "valorant",
      name: "Valorant",
      team_size: 2,
      subs_allowed: 1,
      format_summary: "5v5 Single Elimination",
      prize_pool: "₹50,000",
      rules_summary: null,
      sort_order: 1,
      is_active: true,
    };

    const playersMissingDoc = [
      {
        is_captain: true,
        is_substitute: false,
        full_name: "Aarav Shah",
        ingame_name: "ACE#IND",
        ingame_id: "ACE#1111",
        phone: "9876543210",
        email: "aarav@daiict.ac.in",
        id_doc_url: "/api/uploads/player-ids/u1/id1.png",
      },
      {
        is_captain: false,
        is_substitute: false,
        full_name: "Vihaan Patel",
        ingame_name: "VIPER#IND",
        ingame_id: "VIPER#2222",
        phone: "9876543211",
        email: "vihaan@daiict.ac.in",
        id_doc_url: null,
      },
    ];

    const docErrors = validateRosterForGame(game, playersMissingDoc, true);
    expect(docErrors.some((e) => e.toLowerCase().includes("college id"))).toBe(true);

    const playersComplete = playersMissingDoc.map((p, idx) => ({
      ...p,
      id_doc_url: `/api/uploads/player-ids/u1/id${idx + 1}.png`,
    }));
    expect(validateRosterForGame(game, playersComplete, true)).toEqual([]);
  });

  it("gates room credentials behind approval, Gmail/email verification, and College ID verification", () => {
    const baseTeam: Team = {
      id: "team-1",
      college_id: "col-1",
      game_id: "game-1",
      name: "APEX SQUAD",
      tag: "APX",
      captain_id: "cap-1",
      status: "approved",
      reject_reason: null,
      admin_notes: null,
      seed: 1,
      draft_step: 4,
      consent_accepted: true,
      captain_email_verified: true,
      submitted_at: null,
      reviewed_at: null,
      reviewed_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    const basePlayers: Player[] = [
      {
        id: "p-1",
        team_id: "team-1",
        is_captain: true,
        is_substitute: false,
        full_name: "Aarav Shah",
        ingame_name: "ACE",
        ingame_id: "ACE#1111",
        phone: "9876543210",
        email: "aarav.personal@gmail.com",
        id_doc_url: "/api/uploads/player-ids/cap-1/id1.png",
        verified: true,
        created_at: new Date().toISOString(),
      },
    ];

    expect(isSquadFullyVerifiedForCredentials(baseTeam, basePlayers)).toBe(true);
    expect(
      isSquadFullyVerifiedForCredentials(
        { ...baseTeam, captain_email_verified: false },
        basePlayers
      )
    ).toBe(false);
    expect(
      isSquadFullyVerifiedForCredentials(
        { ...baseTeam, status: "pending" },
        basePlayers
      )
    ).toBe(false);
    expect(
      isSquadFullyVerifiedForCredentials(baseTeam, [
        { ...basePlayers[0], verified: false },
      ])
    ).toBe(false);
  });

  it("fails closed for local fallback in production unless explicitly enabled", () => {
    const origNodeEnv = process.env.NODE_ENV;
    const origAllow = process.env.ALLOW_LOCAL_FALLBACK;
    try {
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      delete process.env.ALLOW_LOCAL_FALLBACK;
      expect(isLocalFallbackAllowed()).toBe(false);

      process.env.ALLOW_LOCAL_FALLBACK = "true";
      expect(isLocalFallbackAllowed()).toBe(true);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
      if (origAllow === undefined) delete process.env.ALLOW_LOCAL_FALLBACK;
      else process.env.ALLOW_LOCAL_FALLBACK = origAllow;
    }
  });
});
