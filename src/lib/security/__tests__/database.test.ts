import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSeedDatabaseState } from "@/lib/data/seedData";

const ids = {
  a: "a0000000-0000-4000-8000-000000000001", b: "a0000000-0000-4000-8000-000000000002", outsider: "a0000000-0000-4000-8000-000000000003",
  college: "b0000000-0000-4000-8000-000000000001", otherCollege: "b0000000-0000-4000-8000-000000000002",
  game: "c0000000-0000-4000-8000-000000000001", ta: "d0000000-0000-4000-8000-000000000001", tb: "d0000000-0000-4000-8000-000000000002",
  tournament: "e0000000-0000-4000-8000-000000000001", match: "f0000000-0000-4000-8000-000000000001",
};
let db: PGlite;
const body = () => ({ name: "NEW TEAM", collegeId: ids.college, gameId: ids.game, draftStep: 4, consentAccepted: true, submitFinal: true,
  players: [{ is_captain: true, is_substitute: false, full_name: "Player", ingame_name: "IGN", ingame_id: "ID-1", phone: "9876543210", email: "player@example.test", id_doc_url: `/api/uploads/player-ids/${ids.a}/id.pdf` }] });
const save = (payload: unknown, actor = ids.a) => db.query("select save_registration($1,$2::jsonb) as result", [actor, JSON.stringify(payload)]);
const action = (actor: string, team: string, action: string) => db.query("select captain_match_action($1,$2,$3,$4)", [actor, ids.match, team, action]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    CREATE SCHEMA storage;
    CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    CREATE TABLE storage.objects(id uuid DEFAULT gen_random_uuid() PRIMARY KEY,bucket_id text,name text);
    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
    CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
    GRANT USAGE ON SCHEMA public,auth,storage TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
    GRANT SELECT,INSERT ON storage.objects TO anon,authenticated,service_role;
  `);
  for (const file of readdirSync(path.join(process.cwd(), "supabase/migrations")).sort()) {
    const sql = readFileSync(path.join(process.cwd(), "supabase/migrations", file), "utf8")
      // PGlite does not implement Supabase's replication or pgcrypto extension.
      // gen_random_uuid is built into PostgreSQL. Everything else runs unchanged.
      .replace(/CREATE EXTENSION IF NOT EXISTS pgcrypto;/g, "")
      .replace(/ALTER PUBLICATION[^;]+;/g, "");
    await db.exec(sql);
  }
  const settings = createSeedDatabaseState().settings;
  await db.query(`INSERT INTO tournament_settings(id,name,organizer,mode,venue,dates_label,entry_fee_label,prize_pool_total,prize_breakdown,registration_deadline,event_start_at,rules_markdown,schedule_phases,faqs,sponsors,contact_email)
    VALUES($1,'Test','Test','Online','Test','Test','Free','0','[]',now()+interval '1 day',now()+interval '2 days','','[]','[]','[]','test@example.test')`, [settings.id]);
  await db.exec(`
    INSERT INTO auth.users(id) VALUES('${ids.a}'),('${ids.b}'),('${ids.outsider}');
    INSERT INTO colleges(id,name,short_code,slug,city) VALUES('${ids.college}','One','ONE','one','Test'),('${ids.otherCollege}','Two','TWO','two','Test');
    INSERT INTO profiles(id,email,role) VALUES('${ids.a}','a@example.test','captain'),('${ids.b}','b@example.test','captain'),('${ids.outsider}','outsider@example.test','captain');
    INSERT INTO games(id,slug,name,team_size,subs_allowed,format_summary,prize_pool) VALUES('${ids.game}','test','Test',1,0,'Test','0');
    INSERT INTO tournaments(id,game_id,name,format,status) VALUES('${ids.tournament}','${ids.game}','Test','single_elimination','active');
    INSERT INTO teams(id,college_id,game_id,name,captain_id,status) VALUES
      ('${ids.ta}','${ids.college}','${ids.game}','TEAM A','${ids.a}','approved'),
      ('${ids.tb}','${ids.otherCollege}','${ids.game}','TEAM B','${ids.b}','approved');
    INSERT INTO matches(id,match_code,tournament_id,bracket_side,round,position,team_a_id,team_b_id,scheduled_at)
      VALUES('${ids.match}','TEST-01','${ids.tournament}','winners',1,1,'${ids.ta}','${ids.tb}',now()+interval '5 minutes');
    INSERT INTO storage.objects(bucket_id,name) VALUES('player-ids','${ids.a}/id.pdf');
  `);
}, 60000);
beforeEach(async () => { await db.exec("BEGIN"); });
afterEach(async () => { await db.exec("ROLLBACK"); });
afterAll(async () => { await db?.close(); });

describe("Database permissions: actual PostgreSQL execution", () => {
  it.each(["anon", "authenticated"])("%s cannot execute privileged RPCs", async (role) => {
    for (const fn of ["advance_match_winner(uuid,uuid,int,int,jsonb,match_status,uuid,text)", "process_checkin_cutoffs()", "consume_rate_limit(text,int,int)", "save_registration(uuid,jsonb)", "captain_match_action(uuid,uuid,uuid,text)", "submit_match_result(uuid,jsonb)", "replace_tournament_bracket(uuid,uuid,jsonb,jsonb,text,seeding_method)", "dispute_action(uuid,jsonb)", "official_checkin_action(uuid,jsonb)", "registration_decision(uuid,jsonb)", "swap_bracket_seeds(uuid,jsonb)", "save_match_schedule(uuid,jsonb)", "team_admin_action(uuid,jsonb)"]) {
      const result = await db.query<{ allowed: boolean }>("select has_function_privilege($1,$2,'EXECUTE') as allowed", [role, fn]);
      expect(result.rows[0].allowed, `${role}: ${fn}`).toBe(false);
    }
  });
  it.each(["profiles", "teams", "players", "matches", "disputes", "room_credentials", "support_tickets", "rate_limits"])("browser role cannot write %s", async (table) => {
    const result = await db.query<{ allowed: boolean }>("select has_table_privilege('authenticated',$1,'UPDATE') as allowed", [table]);
    expect(result.rows[0].allowed).toBe(false);
  });
  it("does not expose internal team notes via the database", async () => {
    await db.exec("SET LOCAL ROLE anon");
    await expect(db.query("select admin_notes,captain_id from teams")).rejects.toThrow(/permission denied/);
  });
  it("allows a public safe team projection", async () => {
    await db.exec("SET LOCAL ROLE anon");
    expect((await db.query("select id,name,status from teams")).rows).toHaveLength(2);
  });
  it("prevents direct self promotion", async () => {
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [ids.a]);
    await db.exec("SET LOCAL ROLE authenticated");
    await expect(db.query("update profiles set role='super_admin' where id=$1", [ids.a])).rejects.toThrow(/permission denied/);
  });
  it("permits participant proof uploads after column privileges are restricted", async () => {
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [ids.a]);
    await db.exec("SET LOCAL ROLE authenticated");
    await db.query("insert into storage.objects(bucket_id,name) values('match-proofs',$1)", [`${ids.match}/proof.png`]);
  });
  it("rejects outsider proof uploads", async () => {
    await db.query("select set_config('request.jwt.claim.sub',$1,true)", [ids.outsider]);
    await db.exec("SET LOCAL ROLE authenticated");
    await expect(db.query("insert into storage.objects(bucket_id,name) values('match-proofs',$1)", [`${ids.match}/proof.png`])).rejects.toThrow(/row-level security/);
  });
});
describe("Atomic registration", () => {
  beforeEach(async () => { await db.exec("UPDATE teams SET status='rejected'"); });
  it("saves a complete roster and team together", async () => {
    const result = await save(body()) as { rows: { result: { team: { id: string } } }[] };
    expect(result.rows).toHaveLength(1);
    const players = await db.query("select * from players"); expect(players.rows).toHaveLength(1);
    const teamId = result.rows[0].result.team.id;
    await db.query("update profiles set role='super_admin' where id=$1", [ids.outsider]);
    await db.exec("update players set verified=true");
    await db.query("select registration_decision($1,$2::jsonb)", [ids.outsider, JSON.stringify({ teamIds: [teamId], action: "approve" })]);
    expect((await db.query<{ status: string }>("select status from teams where id=$1", [teamId])).rows[0].status).toBe("approved");
    const playerId = (players.rows[0] as { id: string }).id;
    await db.query("select team_admin_action($1,$2::jsonb)", [ids.outsider, JSON.stringify({ action: "replace_player", teamId, playerId, full_name: "Replacement", ingame_name: "New", ingame_id: "NEW", phone: "9876543210", email: "new@example.test", reason: "Roster change" })]);
    expect((await db.query<{ verified: boolean; id_doc_url: string | null }>("select verified,id_doc_url from players")).rows[0]).toEqual({ verified: false, id_doc_url: null });
  });
  it("rolls back team creation on a player constraint failure", async () => {
    const payload = { ...body(), submitFinal: false, players: [{ ...body().players[0], full_name: null }] };
    await expect(save(payload)).rejects.toThrow();
    await db.exec("ROLLBACK; BEGIN");
    expect((await db.query("select * from teams where name='NEW TEAM'")).rows).toHaveLength(0);
  });
  it("rejects nonexistent uploads", async () => {
    const payload = body(); payload.players[0].id_doc_url = `/api/uploads/player-ids/${ids.a}/missing.pdf`;
    await expect(save(payload)).rejects.toThrow(/Document/);
  });
  it("rejects another captain's uploads", async () => { await expect(save(body(), ids.outsider)).rejects.toThrow(/Document/); });
  it("rejects editing another captain's team", async () => {
    await db.exec("update teams set status='draft'");
    await expect(save({ ...body(), teamId: ids.tb })).rejects.toThrow(/editable/);
  });
  it("rejects editing approved teams", async () => { await db.query("update teams set status='approved' where id=$1", [ids.ta]); await expect(save({ ...body(), teamId: ids.ta })).rejects.toThrow(/editable/); });
  it("rejects registration at deadline", async () => { await db.exec("update tournament_settings set registration_deadline=now()"); await expect(save(body())).rejects.toThrow(/closed/); });
  it("rejects inactive games", async () => { await db.exec("update games set is_active=false"); await expect(save(body())).rejects.toThrow(/Inactive/); });
  it("rejects final submission without consent", async () => { await expect(save({ ...body(), consentAccepted: false })).rejects.toThrow(/consent/); });
  it("rejects invalid starter count", async () => { await expect(save({ ...body(), players: [] })).rejects.toThrow(/roster/); });
  it("prevents duplicate active college slots", async () => {
    await save(body());
    await db.exec("SAVEPOINT duplicate_player");
    await expect(save({ ...body(), name: "OTHER NAME", collegeId: ids.otherCollege })).rejects.toThrow(/already registered/);
    await db.exec("ROLLBACK TO SAVEPOINT duplicate_player");
    const payload = body(); payload.name = "OTHER NAME"; payload.players[0].email = "different@example.test"; payload.players[0].ingame_id = "DIFFERENT";
    await expect(save(payload)).rejects.toThrow(/unique/);
  });
  it("keeps pending status on an autosave and resets verification", async () => {
    const result = await save(body()) as { rows: { result: { team: { id: string } } }[] };
    const teamId = result.rows[0].result.team.id;
    await db.exec("update players set verified=true");
    await save({ ...body(), teamId, submitFinal: false });
    const team = await db.query<{ status: string }>("select status from teams where id=$1", [teamId]);
    expect(team.rows[0].status).toBe("pending");
    expect((await db.query<{ verified: boolean }>("select verified from players")).rows[0].verified).toBe(false);
  });
});
describe("Atomic captain actions and result integrity", () => {
  it("retains both check-ins and becomes live", async () => {
    await Promise.all([action(ids.a, ids.ta, "check_in"), action(ids.b, ids.tb, "check_in")]);
    const match = (await db.query<{ status: string; team_a_checked_in_at: string; team_b_checked_in_at: string }>("select * from matches where id=$1", [ids.match])).rows[0];
    expect(match.status).toBe("live"); expect(match.team_a_checked_in_at).toBeTruthy(); expect(match.team_b_checked_in_at).toBeTruthy();
    await db.exec("update matches set status='scheduled',team_a_checked_in_at=null,team_b_checked_in_at=null");
    await db.query("update profiles set role='super_admin' where id=$1", [ids.outsider]);
    await Promise.all([
      db.query("select official_checkin_action($1,$2::jsonb)", [ids.outsider, JSON.stringify({ action: "manual_checkin", matchId: ids.match, side: "a" })]),
      action(ids.b, ids.tb, "check_in"),
    ]);
    expect((await db.query<{ status: string }>("select status from matches where id=$1", [ids.match])).rows[0].status).toBe("live");
  });
  it("rejects check-in after kickoff", async () => { await db.exec("update matches set scheduled_at=now()-interval '1 second'"); await expect(action(ids.a, ids.ta, "check_in")).rejects.toThrow(/window/); });
  it("rejects check-in before the window", async () => { await db.exec("update matches set scheduled_at=now()+interval '1 day'"); await expect(action(ids.a, ids.ta, "check_in")).rejects.toThrow(/window/); });
  it("rejects outsider match actions", async () => { await expect(action(ids.outsider, ids.ta, "check_in")).rejects.toThrow(/captain/); });
  it("rejects unsubmitted result confirmation", async () => { await expect(action(ids.a, ids.ta, "confirm_result")).rejects.toThrow(/awaiting/); });
  it("retains both confirmations and finalizes once", async () => {
    await db.query("update profiles set role='super_admin' where id=$1", [ids.outsider]);
    await db.query("select submit_match_result($1,$2::jsonb)", [ids.outsider, JSON.stringify({ matchId: ids.match, scoreA: 2, scoreB: 1, winnerId: ids.ta })]);
    await Promise.all([action(ids.a, ids.ta, "confirm_result"), action(ids.b, ids.tb, "confirm_result")]);
    expect((await db.query<{ status: string }>("select status from matches where id=$1", [ids.match])).rows[0].status).toBe("completed");
    expect((await db.query("select * from audit_log where action='match.advance_winner'")).rows).toHaveLength(1);
    const dispute = await db.query<{ result: { dispute: { id: string } } }>("select dispute_action($1,$2::jsonb) as result", [ids.a, JSON.stringify({ action: "raise", matchId: ids.match, teamId: ids.ta, text: "Review score" })]);
    await db.query("select dispute_action($1,$2::jsonb)", [ids.b, JSON.stringify({ action: "counter", matchId: ids.match, teamId: ids.tb, text: "Score is correct" })]);
    await db.query("select dispute_action($1,$2::jsonb)", [ids.outsider, JSON.stringify({ action: "resolve", disputeId: dispute.rows[0].result.dispute.id, resolution: "upheld", resolutionNotes: "Reviewed evidence" })]);
    expect((await db.query<{ status: string }>("select status from matches where id=$1", [ids.match])).rows[0].status).toBe("completed");
  });
  it("rejects an unrelated winner even with an empty participant slot", async () => {
    await db.query("update matches set team_b_id=null where id=$1", [ids.match]);
    await expect(db.query("select advance_match_winner($1,$2,2,1,'[]','completed',$3,null)", [ids.match, ids.tb, ids.a])).rejects.toThrow(/Winner/);
  });
  it("rejects negative scores at the database boundary", async () => {
    await db.query("update profiles set role='super_admin' where id=$1", [ids.outsider]);
    const matches = (await db.query("select * from matches")).rows;
    await db.query("select replace_tournament_bracket($1,$2,$3::jsonb,$4::jsonb,$5)", [ids.outsider, ids.tournament, JSON.stringify(matches), JSON.stringify([{ id: ids.ta, seed: 1 }, { id: ids.tb, seed: 2 }]), "Verify transaction"]);
    expect((await db.query("select * from matches")).rows).toHaveLength(1);
    await db.query("select swap_bracket_seeds($1,$2::jsonb)", [ids.outsider, JSON.stringify({ tournamentId: ids.tournament, teamAId: ids.ta, teamBId: ids.tb })]);
    expect((await db.query<{ team_a_id: string }>("select team_a_id from matches where id=$1", [ids.match])).rows[0].team_a_id).toBe(ids.tb);
    await db.query("select save_match_schedule($1,$2::jsonb)", [ids.outsider, JSON.stringify({ matchId: ids.match, scheduledAt: new Date(Date.now() + 600000).toISOString(), refereeId: null, venueLabel: "Test" })]);
    await db.query("select team_admin_action($1,$2::jsonb)", [ids.outsider, JSON.stringify({ action: "disqualify_team", teamId: ids.ta, reason: "Test disqualification" })]);
    expect((await db.query<{ status: string; winner_id: string }>("select status,winner_id from matches where id=$1", [ids.match])).rows[0]).toEqual({ status: "forfeit", winner_id: ids.tb });
    await expect(db.query("update matches set score_a=-1 where id=$1", [ids.match])).rejects.toThrow(/scores/);
  });
});
