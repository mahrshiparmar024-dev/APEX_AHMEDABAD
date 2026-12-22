import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { apiSchemas, isSameOriginRequest, readValidatedJson } from "../input";
import { canReadTeam, captainActionError, ownedDocument, resultError } from "../access";
import { csvEscape, icsEscape } from "../export";
import { publicSnapshot } from "@/lib/data/publicProjection";
import { createSeedDatabaseState } from "@/lib/data/seedData";
import { checkRateLimit } from "../rateLimit";
import { isLocalFallbackAllowed, requireSupabaseProductionResponse } from "@/lib/supabase/config";

let db: ReturnType<typeof createSeedDatabaseState>;
beforeAll(() => { db = createSeedDatabaseState(); });
afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); });
const req = (body: unknown, headers = {}) => new NextRequest("https://apex.test/api/register/draft", {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
});
describe("Request boundaries", () => {
  it.each([null, [], 1, "text", {}, { email: [] }, { email: 99, password: {} }, { email: "x@y.test", password: true }])("rejects malformed login payload %#", async (body) => {
    expect(await readValidatedJson(req(body), "auth/admin-login")).toBeNull();
  });
  it.each(Object.keys(apiSchemas))("rejects empty body for %s", (key) => { expect(apiSchemas[key].safeParse({}).success).toBe(false); });
  it.each(["https://evil.test", "null", "https://sub.apex.test", "http://apex.test"])("rejects browser origin %s", (origin) => {
    expect(isSameOriginRequest(req({}, { origin }))).toBe(false);
  });
  it("accepts exact origin", () => { expect(isSameOriginRequest(req({}, { origin: "https://apex.test" }))).toBe(true); });
  it("rejects cross-site fetch metadata with no Origin", () => { expect(isSameOriginRequest(req({}, { "sec-fetch-site": "cross-site" }))).toBe(false); });
  it("accepts server clients without browser origin", () => { expect(isSameOriginRequest(req({}))).toBe(true); });
  it("rejects malformed JSON", async () => { expect(await readValidatedJson(new Request("https://apex.test", { method: "POST", headers: { "content-type": "application/json" }, body: "{" }), "support")).toBeNull(); });
  it("rejects form encoded JSON", async () => { expect(await readValidatedJson(req({}, { "content-type": "text/plain" }), "support")).toBeNull(); });
  it("bounds streamed JSON bodies without Content-Length", async () => { expect(await readValidatedJson(req({ message: "a".repeat(131073) }), "support")).toBeNull(); });
  it.each([-1, 0.5, 10001, "2", null])("rejects invalid result score %s", (scoreA) => {
    expect(apiSchemas["admin/results"].safeParse({ matchId: "m", scoreA, scoreB: 1, winnerId: "a" }).success).toBe(false);
  });
  it.each(["99999", "1234567", "abcdef", "", 123456])("requires a six digit OTP: %s", (code) => {
    expect(apiSchemas["auth/captain-otp"].safeParse({ action: "verify", email: "a@b.test", code }).success).toBe(false);
  });
  it("strips untrusted server fields", () => {
    const parsed = apiSchemas["admin/teams"].parse({ action: "toggle_verify", teamId: "t", playerId: "p", verified: false, role: "super_admin" });
    expect(parsed).not.toHaveProperty("role");
  });
});
describe("Team scope and workflow boundaries", () => {
  it.each([
    ["captain", "owner", null, true], ["captain", "other", null, false], ["super_admin", "other", null, true],
    ["referee", "other", null, false], ["college_coordinator", "other", "college", true],
    ["college_coordinator", "other", "different", false], ["college_coordinator", "other", null, false],
  ])("team scope %s %s %s", (role, id, college_id, allowed) => {
    expect(canReadTeam({ ...db.profiles[0], role, id, college_id } as never, { ...db.teams[0], captain_id: "owner", college_id: "college" })).toBe(allowed);
  });
  it.each(["https://evil.test/a.pdf", "/api/uploads/player-ids/other/id.pdf", "/api/uploads/player-ids/owner/../other/id.pdf", "/api/uploads/player-ids/owner/a.svg", "/api/uploads/player-ids/owner/a.pdf?x=1"])("rejects unowned/invalid document %s", (url) => { expect(ownedDocument(url, "owner")).toBe(false); });
  it.each([null, "/api/uploads/player-ids/owner/a.pdf", "/api/uploads/player-ids/owner/a.png", "/api/uploads/player-ids/owner/a.jpg"])("accepts document boundary %s", (url) => { expect(ownedDocument(url, "owner")).toBe(true); });
  it.each(["completed", "forfeit", "disputed", "live", "awaiting_confirmation"])("cannot reopen %s by captain check-in", (status) => {
    const match = { ...db.matches[0], status, scheduled_at: new Date(Date.now() + 60000).toISOString() };
    expect(captainActionError(match as never, undefined, "check_in")).not.toBeNull();
  });
  it.each([-1, 0, 60000, 900000, 900001])("enforces check-in boundary offset %d", (ms) => {
    const now = 2000000000000;
    const match = { ...db.matches[0], status: "scheduled", scheduled_at: new Date(now + ms).toISOString() };
    expect(captainActionError(match as never, undefined, "check_in", now) === null).toBe(ms > 0 && ms <= 900000);
  });
  it("cannot confirm a result before an official submits it", () => { expect(captainActionError({ ...db.matches[0], status: "live" }, undefined, "confirm_result")).not.toBeNull(); });
  it("cannot confirm an empty result", () => { expect(captainActionError({ ...db.matches[0], status: "awaiting_confirmation", winner_id: null }, undefined, "confirm_result")).not.toBeNull(); });
  it("accepts a valid pending result", () => { const m = db.matches.find((m) => m.team_a_id && m.team_b_id)!; expect(captainActionError({ ...m, status: "awaiting_confirmation", winner_id: m.team_a_id }, undefined, "confirm_result")).toBeNull(); });
  it.each([[2, 1, "a", true], [1, 2, "b", true], [2, 2, "a", false], [2, 1, "b", false], [2, 1, "other", false], [-1, 2, "b", false], [0.1, 2, "b", false]])("result integrity %s/%s/%s", (scoreA, scoreB, winner, allowed) => {
    expect(resultError({ ...db.matches[0], team_a_id: "a", team_b_id: "b" }, scoreA as number, scoreB as number, winner as string) === null).toBe(allowed);
  });
  it("excludes drafts and private data from every public snapshot", () => {
    const draft = { ...db.tournaments[0], id: "private-tournament", status: "draft" as const };
    const secret = { ...db.matches[0], id: "private-match", tournament_id: draft.id };
    const data = publicSnapshot({ ...db, tournaments: [...db.tournaments, draft], matches: [...db.matches, secret] });
    expect(data.matches.some((m) => m.id === secret.id)).toBe(false);
    expect(data.teams.every((t) => t.status === "approved" && !t.captain_id && !t.admin_notes)).toBe(true);
    expect(data.announcements.every((a) => a.scope !== "match")).toBe(true);
    expect(data.matches.every((m) => !m.referee_id && !m.override_reason)).toBe(true);
  });
});
describe("Exports and availability", () => {
  it.each(["=SUM(1,2)", "+cmd", "-cmd", "@cmd", "  =cmd", "\tcmd", "\rcmd"])("neutralizes spreadsheet expression %s", (value) => { expect(csvEscape(value).startsWith('"\'')).toBe(true); });
  it("escapes CSV quotes and line breaks", () => { expect(csvEscape('a,"b"\nc')).toBe('"a,""b""\nc"'); });
  it("escapes calendar property injection", () => { expect(icsEscape("A\r\nATTENDEE:bad;one,two\\x")).toBe("A\\nATTENDEE:bad\\;one\\,two\\\\x"); });
  it("expires rate limits at the exact boundary", () => {
    vi.useFakeTimers(); vi.setSystemTime(100000);
    const key = crypto.randomUUID();
    expect(checkRateLimit(key, 1, 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 1, 1000).allowed).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(checkRateLimit(key, 1, 1000).allowed).toBe(true);
  });
  it("never permits production demo mode", () => { vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("ALLOW_LOCAL_FALLBACK", "true"); expect(isLocalFallbackAllowed()).toBe(false); });
  it("blocks production without the service role", () => {
    vi.stubEnv("NODE_ENV", "production"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test"); vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    expect(requireSupabaseProductionResponse()?.status).toBe(503);
  });
});
