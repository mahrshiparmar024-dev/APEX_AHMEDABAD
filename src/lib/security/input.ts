import { z } from "zod";

const text = z.string().trim().max(200);
const id = z.string().min(1).max(100).regex(/^[a-zA-Z0-9_-]+$/);
const email = z.string().trim().email().max(254);
const date = z.string().max(50).refine((s) => Number.isFinite(Date.parse(s)));
const score = z.number().int().min(0).max(10000);
const reason = z.string().trim().min(1).max(4000);
const player = z.object({
  id: id.optional(), is_captain: z.boolean(), is_substitute: z.boolean(),
  full_name: text, ingame_name: text, ingame_id: text,
  phone: z.string().max(30), email: z.string().max(254),
  id_doc_url: z.string().max(300).nullable(),
});
const mapScores = z.array(z.object({ map: text, scoreA: score, scoreB: score })).max(10);
const nullableId = id.nullable();

export const apiSchemas: Record<string, z.ZodType> = {
  "auth/admin-login": z.object({ email, password: z.string().min(1).max(256) }),
  "auth/captain-otp": z.discriminatedUnion("action", [
    z.object({ action: z.literal("send"), email }),
    z.object({ action: z.literal("verify"), email, code: z.string().regex(/^\d{6}$/) }),
  ]),
  "auth/change-password": z.object({ newPassword: z.string().min(10).max(256) }),
  "register/draft": z.object({ teamId: id.optional(), name: text.min(1).max(80),
    tag: text.max(16).optional(), collegeId: id, gameId: id,
    draftStep: z.number().int().min(1).max(4), consentAccepted: z.boolean(),
    players: z.array(player).max(20), submitFinal: z.boolean().optional() }),
  rooms: z.object({ matchId: id, roomId: text.min(1), password: text.min(1), releaseAt: date }),
  "matches/captain-action": z.object({ action: z.enum(["check_in", "confirm_result"]), matchId: id, teamId: id }),
  support: z.object({ name: text.min(1), email, collegeId: nullableId.optional(), subject: text.min(1), message: reason }),
  "admin/results": z.object({ matchId: id, scoreA: score, scoreB: score, winnerId: nullableId,
    mapScores: mapScores.optional(), proofImageUrl: z.string().max(300).nullable().optional(),
    proofNotes: text.optional(), finalize: z.boolean().optional() }),
  "admin/schedule": z.object({ matchId: id, scheduledAt: date.nullable(), venueLabel: text,
    refereeId: nullableId, force: z.boolean().optional() }),
  "admin/check-in": z.discriminatedUnion("action", [
    z.object({ action: z.literal("open_window"), matchId: id }),
    z.object({ action: z.literal("run_cutoffs") }),
    z.object({ action: z.literal("manual_checkin"), matchId: id, side: z.enum(["a", "b"]) }),
    z.object({ action: z.literal("undo_forfeit"), matchId: id, reason }),
  ]),
  "admin/registrations": z.object({ teamIds: z.array(id).min(1).max(100),
    action: z.enum(["approve", "reject", "waitlist", "request_changes"]),
    reason: reason.optional(), adminNotes: z.string().max(4000).optional() }),
  "admin/teams": z.discriminatedUnion("action", [
    z.object({ action: z.literal("replace_player"), teamId: id, playerId: id,
      full_name: text.min(1), ingame_name: text.min(1), ingame_id: text.min(1), phone: text.min(1), email, reason }),
    z.object({ action: z.literal("toggle_verify"), teamId: id, playerId: id, verified: z.boolean() }),
    z.object({ action: z.literal("verify_all_uploaded"), teamId: id }),
    z.object({ action: z.literal("disqualify_team"), teamId: id, reason }),
  ]),
  "admin/tournaments": z.discriminatedUnion("action", [
    z.object({ action: z.literal("create"), gameId: id, name: text.min(1),
      format: z.enum(["single_elimination", "double_elimination", "round_robin"]),
      bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]), teamCap: z.number().int().min(2).max(256),
      seedingMethod: z.enum(["random", "manual", "registration_time"]), checkinMinutes: z.number().int().min(5).max(120), startsAt: date.optional() }),
    z.object({ action: z.enum(["preview_bracket", "generate_bracket"]), tournamentId: id, seedingMethod: z.enum(["random", "manual", "registration_time"]).optional() }),
  ]),
  "admin/brackets": z.discriminatedUnion("action", [
    z.object({ action: z.literal("swap_seeds"), tournamentId: id, teamAId: id, teamBId: id }),
    z.object({ action: z.literal("regenerate"), tournamentId: id, reason }),
    z.object({ action: z.literal("override_match"), matchId: id, winnerId: nullableId,
      scoreA: score, scoreB: score, status: z.enum(["completed", "forfeit"]), reason }),
  ]),
  disputes: z.discriminatedUnion("action", [
    z.object({ action: z.enum(["raise", "counter"]), matchId: id, teamId: id, text: reason,
      evidenceUrls: z.array(z.string().max(300).regex(/^\/api\/uploads\/match-proofs\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\.(png|jpg)$/)).max(5).optional() }),
    z.object({ action: z.literal("resolve"), disputeId: id,
      resolution: z.enum(["upheld", "overridden", "replay_ordered"]), resolutionNotes: reason,
      scoreA: score.optional(), scoreB: score.optional(), winnerId: nullableId.optional() }),
  ]),
  "admin/settings": z.discriminatedUnion("action", [
    z.object({ action: z.literal("update_general"), name: text.min(1), organizer: text, mode: text,
      venue: text, dates_label: text, entry_fee_label: text, prize_pool_total: text,
      registration_deadline: date, event_start_at: date, rules_markdown: z.string().max(100000), contact_email: email }),
    z.object({ action: z.literal("update_game"), gameId: id, team_size: z.number().int().min(1).max(16),
      subs_allowed: z.number().int().min(0).max(4), prize_pool: text, format_summary: text }),
    z.object({ action: z.literal("create_admin"), email, full_name: text.min(1),
      role: z.enum(["super_admin", "referee", "college_coordinator"]), college_id: nullableId, tempPassword: z.string().min(10).max(256) }),
  ]),
  "admin/announcements": z.discriminatedUnion("action", [
    z.object({ action: z.literal("toggle_pin"), id }),
    z.object({ action: z.literal("reply_ticket"), id, reply: reason.optional(), ticketStatus: z.enum(["open", "in_progress", "resolved"]).optional() }),
    z.object({ action: z.literal("create"), title: text.min(1), body: reason, isPinned: z.boolean().optional(),
      scope: z.enum(["all", "game", "college", "match"]), targetGameId: nullableId.optional(),
      targetCollegeId: nullableId.optional(), targetMatchId: nullableId.optional(),
      sendEmail: z.boolean().optional(), sendWhatsappPlaceholder: z.boolean().optional() }),
  ]),
};

export function isSameOriginRequest(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser API clients do not carry ambient browser authority.
  try { return new URL(origin).origin === new URL(request.url).origin; } catch { return false; }
}

/** Bounded streaming read; malformed values never reach type assertions in handlers. */
export async function readValidatedJson(request: Request, key: string): Promise<unknown | null> {
  if (!isSameOriginRequest(request) || !request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 128 * 1024) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const result = apiSchemas[key]?.safeParse(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    return result?.success ? result.data : null;
  } catch { return null; }
  finally { reader.releaseLock(); }
}
