import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { SeedDatabaseState } from "@/lib/data/seedData";
import type { Profile } from "@/types/database";
import { createSeedDatabaseState } from "@/lib/data/seedData";
import { createLocalSessionToken } from "@/lib/auth/session";
import { encryptSecret } from "@/lib/security/crypto";

const fixture = vi.hoisted(() => ({ db: null as SeedDatabaseState | null, profile: null as Profile | null }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => fixture.profile ? { value: createLocalSessionToken(fixture.profile.id, fixture.profile.role) } : undefined }) }));
vi.mock("@/lib/data/store", () => ({ readLocalStore: () => fixture.db,
  mutateLocalStore: (fn: (state: SeedDatabaseState) => unknown) => fn(fixture.db!) }));
vi.mock("@/lib/data/repository", () => ({ loadDatabaseState: async () => fixture.db, getSupabaseDbClient: async () => null }));
vi.mock("@/lib/security/rateLimit", () => ({ checkRateLimitAsync: async () => ({ allowed: true }) }));
vi.mock("@/lib/notifications/email", () => ({ sendTransactionalEmail: async () => ({ delivered: true }) }));
vi.mock("@/lib/notifications/matchEmails", async (importOriginal) => ({ ...await importOriginal<object>(), dispatchReleasedRoomCredentials: async () => 0 }));
import * as rooms from "@/app/api/rooms/route";
import * as registration from "@/app/api/register/draft/route";
import * as captainAction from "@/app/api/matches/captain-action/route";
import * as results from "@/app/api/admin/results/route";
import * as teams from "@/app/api/admin/teams/route";
import * as registrations from "@/app/api/admin/registrations/route";
import * as tournaments from "@/app/api/admin/tournaments/route";
import * as settings from "@/app/api/admin/settings/route";
import * as brackets from "@/app/api/admin/brackets/route";
import * as checkin from "@/app/api/admin/check-in/route";
import * as schedule from "@/app/api/admin/schedule/route";
import * as announcements from "@/app/api/admin/announcements/route";
import * as cron from "@/app/api/cron/check-in-forfeits/route";

let seed: SeedDatabaseState;
beforeAll(() => { seed = createSeedDatabaseState(); });
beforeEach(() => {
  fixture.db = structuredClone(seed); fixture.profile = null;
  vi.stubEnv("NODE_ENV", "test"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", ""); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "");
});
const request = (payload: unknown = {}, url = "https://apex.test/api/test") => new NextRequest(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
function asRole(role: Profile["role"]) {
  fixture.profile = fixture.db!.profiles.find((p) => p.role === role)!;
  fixture.profile.must_change_password = false;
  return fixture.profile;
}
const privileged = { results, teams, registrations, tournaments, settings, brackets, checkin, schedule, announcements, rooms };

describe("Direct route authorization", () => {
  it.each(Object.entries(privileged))("unauthenticated POST cannot reach %s", async (_name, route) => {
    expect([401,403]).toContain((await route.POST(request())).status);
  });
  it.each(Object.entries(privileged))("captain cannot invoke %s", async (_name, route) => {
    asRole("captain"); expect([401,403]).toContain((await route.POST(request())).status);
  });
  it.each(Object.entries(privileged))("temporary-password admin cannot invoke %s", async (_name, route) => {
    asRole("super_admin").must_change_password = true;
    expect([401,403]).toContain((await route.POST(request())).status);
  });
  it.each(Object.entries(privileged))("malformed JSON values return 400 in %s", async (_name, route) => {
    asRole("super_admin"); expect((await route.POST(request({ action: {}, name: [], roomId: [] }))).status).toBe(400);
  });
  it("requires verified captain session for registration", async () => { expect((await registration.POST(request())).status).toBe(401); });
  it("denies cron GET with only an admin cookie", async () => { asRole("super_admin"); expect((await cron.GET(new NextRequest("https://apex.test/api/cron/check-in-forfeits"))).status).toBe(401); });
});
describe("Room release route", () => {
  function setup() {
    const db = fixture.db!;
    const team = db.teams.find((t) => t.status === "approved")!;
    fixture.profile = db.profiles.find((p) => p.id === team.captain_id)!;
    const match = db.matches.find((m) => m.team_a_id === team.id || m.team_b_id === team.id)!;
    const roster = db.players.filter((p) => p.team_id === team.id);
    roster.forEach((p) => { p.verified = true; p.id_doc_url = `/api/uploads/player-ids/${team.captain_id}/id.pdf`; });
    team.captain_email_verified = true;
    db.roomCredentials = [{ id: "cred", match_id: match.id, room_id_enc: encryptSecret("TEST-ROOM"), password_enc: encryptSecret("TEST-PASSWORD"), release_at: new Date(Date.now() - 1000).toISOString(), created_by: null, updated_at: "" }];
    return { team, match, roster, get: () => rooms.GET(new NextRequest(`https://apex.test/api/rooms?matchId=${match.id}`)) };
  }
  it("denies anonymous room reads", async () => { expect((await rooms.GET(new NextRequest("https://apex.test/api/rooms?matchId=x"))).status).toBe(401); });
  it("denies unrelated captain room reads", async () => { const s = setup(); fixture.profile = fixture.db!.profiles.find((p) => p.role === "captain" && p.id !== s.team.captain_id)!; expect((await s.get()).status).toBe(403); });
  it("withholds credentials before release time", async () => { const s = setup(); fixture.db!.roomCredentials[0].release_at = new Date(Date.now() + 60000).toISOString(); const body = await (await s.get()).json(); expect(body.released).toBe(false); expect(body.password).toBeUndefined(); });
  it("withholds credentials for unverified IDs", async () => { const s = setup(); s.roster[0].verified = false; const body = await (await s.get()).json(); expect(body.verificationRequired).toBe(true); expect(body.password).toBeUndefined(); });
  it("withholds credentials for unapproved teams", async () => { const s = setup(); s.team.status = "pending"; expect((await (await s.get()).json()).released).toBe(false); });
  it("releases credentials to an eligible captain", async () => { const s = setup(); const body = await (await s.get()).json(); expect(body.password).toBe("TEST-PASSWORD"); expect(body.roomId).toBe("TEST-ROOM"); });
  it("denies unassigned referee reads", async () => { const s = setup(); const p = asRole("referee"); s.match.referee_id = "other"; expect(p).toBeTruthy(); expect((await s.get()).status).toBe(403); });
});
describe("Registration and result route regressions", () => {
  it("prevents a captain editing another team's registration", async () => {
    const profile = asRole("captain"); const team = fixture.db!.teams.find((t) => t.captain_id !== profile.id)!;
    fixture.db!.settings.registration_deadline = new Date(Date.now() + 60000).toISOString();
    const response = await registration.POST(request({ teamId: team.id, name: "UNIQUE", collegeId: team.college_id, gameId: team.game_id, draftStep: 1, consentAccepted: false, players: [] }));
    expect(response.status).toBe(403);
  });
  it("rejects string booleans on verification requests", async () => { asRole("super_admin"); expect((await teams.POST(request({ action: "toggle_verify", teamId: "t", playerId: "p", verified: "false" }))).status).toBe(400); });
  it("resets ID verification and document on player replacement", async () => {
    asRole("super_admin"); const p = fixture.db!.players[0]; p.verified = true;
    const response = await teams.POST(request({ action: "replace_player", teamId: p.team_id, playerId: p.id, full_name: "Replacement", ingame_name: "New", ingame_id: "NEW", phone: "9876543210", email: "new@example.test", reason: "Replacement approved" }));
    expect(response.status).toBe(200); expect(p.verified).toBe(false); expect(p.id_doc_url).toBeNull();
  });
  it("rejects a result winner inconsistent with scores", async () => {
    asRole("super_admin"); const m = fixture.db!.matches.find((m) => m.team_a_id && m.team_b_id)!;
    expect((await results.POST(request({ matchId: m.id, scoreA: 2, scoreB: 1, winnerId: m.team_b_id }))).status).toBe(400);
  });
  it("cannot check in a finished match", async () => {
    const p = asRole("captain"); const t = fixture.db!.teams.find((t) => t.captain_id === p.id)!; t.status = "approved";
    const m = fixture.db!.matches.find((m) => m.team_a_id === t.id || m.team_b_id === t.id)!; m.status = "completed";
    expect((await captainAction.POST(request({ action: "check_in", matchId: m.id, teamId: t.id }))).status).toBe(409);
  });
});
