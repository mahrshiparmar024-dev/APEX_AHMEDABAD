import type {
  Announcement,
  AuditLogEntry,
  College,
  Dispute,
  EmailVerificationChallenge,
  Game,
  Match,
  MatchProof,
  Player,
  Profile,
  RoomCredential,
  SupportTicket,
  Team,
  Tournament,
  TournamentSettings,
} from "@/types/database";
import { hashPassword } from "@/lib/security/password";

export interface SeedDatabaseState {
  settings: TournamentSettings;
  colleges: College[];
  profiles: Profile[];
  games: Game[];
  teams: Team[];
  players: Player[];
  tournaments: Tournament[];
  matches: Match[];
  matchProofs: MatchProof[];
  disputes: Dispute[];
  roomCredentials: RoomCredential[];
  announcements: Announcement[];
  auditLog: AuditLogEntry[];
  supportTickets: SupportTicket[];
  emailVerificationChallenges: EmailVerificationChallenge[];
  /** Passwords hashed with scrypt only for local fallback mode when Supabase is unconfigured */
  localPasswords: Record<string, string>;
}

const IDS = {
  settings: "00000000-0000-4000-8000-000000000001",
  colleges: {
    daiict: "10000000-0000-4000-8000-000000000001",
    nirma: "10000000-0000-4000-8000-000000000002",
    pdeu: "10000000-0000-4000-8000-000000000003",
    ldce: "10000000-0000-4000-8000-000000000004",
    au: "10000000-0000-4000-8000-000000000005",
    cept: "10000000-0000-4000-8000-000000000006",
    gls: "10000000-0000-4000-8000-000000000007",
    vgec: "10000000-0000-4000-8000-000000000008",
    sou: "10000000-0000-4000-8000-000000000009",
  },
  games: {
    val: "20000000-0000-4000-8000-000000000001",
    bgmi: "20000000-0000-4000-8000-000000000002",
    cs2: "20000000-0000-4000-8000-000000000003",
    fc25: "20000000-0000-4000-8000-000000000004",
  },
  users: {
    superAdmin: "30000000-0000-4000-8000-000000000001",
    nirmaCoord: "30000000-0000-4000-8000-000000000002",
    refereeOne: "30000000-0000-4000-8000-000000000003",
    capDaiictVal: "30000000-0000-4000-8000-000000000004",
    capNirmaVal: "30000000-0000-4000-8000-000000000005",
    capPdeuVal: "30000000-0000-4000-8000-000000000006",
    capLdceVal: "30000000-0000-4000-8000-000000000007",
    capAuVal: "30000000-0000-4000-8000-000000000008",
    capCeptVal: "30000000-0000-4000-8000-000000000009",
    capGlsVal: "30000000-0000-4000-8000-000000000010",
    capVgecVal: "30000000-0000-4000-8000-000000000011",
    capSouVal: "30000000-0000-4000-8000-000000000012",
  },
  tournaments: {
    val: "40000000-0000-4000-8000-000000000001",
    bgmi: "40000000-0000-4000-8000-000000000002",
    cs2: "40000000-0000-4000-8000-000000000003",
    fc25: "40000000-0000-4000-8000-000000000004",
  },
};

export const SEED_RULES_MARKDOWN = `# 01. Eligibility & College Verification
All participants must be full-time undergraduate or postgraduate students enrolled at one of the nine invited Ahmedabad institutions during the 2026-27 academic session. Each player must upload a valid physical or digital College ID card before roster lock.

# 02. Roster & Substitution Policy
Teams are locked upon approval by the tournament committee. Up to one substitute may be registered per squad title (VALORANT, BGMI, Counter-Strike 2). Emergency roster swaps after approval require Super Admin authorization and are permanently logged.

# 03. Check-In & Forfeit Rules
Check-in opens 30 minutes prior to the scheduled IST match time and closes strictly at match start (00:00). Captains must complete check-in from the Status page. Failure to check in before the cutoff results in an automatic walkover forfeit.

# 04. Match Integrity & Anti-Cheat
Vanguard (VALORANT), VAC/Faceit Anti-Cheat (CS2), and official BGMI tournament lobby rules are mandatory. Any exploit abuse, stream sniping, account sharing, or ringers will result in immediate disqualification of the entire college contingent.

# 05. Disputes & Evidence Submission
Captains have 15 minutes after match conclusion to file a formal dispute with uncropped end-screen screenshots, match replay IDs, or round timestamps. Referee and Super Admin rulings are final and published in the dispute log.`;

function makeTeamId(n: number): string {
  return `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}
function makePlayerId(n: number): string {
  return `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}
function makeMatchId(n: number): string {
  return `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
}

export function createSeedDatabaseState(): SeedDatabaseState {
  const now = "2026-12-10T17:30:00.000Z";

  const colleges: College[] = [
    { id: IDS.colleges.daiict, name: "Dhirubhai Ambani Institute (DAIICT)", short_code: "DAIICT", slug: "daiict", is_host: true, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.nirma, name: "Nirma University", short_code: "NIRMA", slug: "nirma", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.pdeu, name: "Pandit Deendayal Energy University", short_code: "PDEU", slug: "pdeu", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.ldce, name: "L.D. College of Engineering", short_code: "LDCE", slug: "ldce", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.au, name: "Ahmedabad University", short_code: "AU", slug: "ahmedabad-university", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.cept, name: "CEPT University", short_code: "CEPT", slug: "cept", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.gls, name: "GLS University", short_code: "GLS", slug: "gls", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.vgec, name: "Vishwakarma Govt. Engineering College", short_code: "VGEC", slug: "vgec", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
    { id: IDS.colleges.sou, name: "Silver Oak University", short_code: "SOU", slug: "silver-oak", is_host: false, logo_svg_or_url: null, city: "Ahmedabad", created_at: now },
  ];

  const games: Game[] = [
    {
      id: IDS.games.val,
      slug: "valorant",
      name: "VALORANT",
      team_size: 5,
      subs_allowed: 1,
      format_summary: "5V5 • SINGLE ELIMINATION • BO3 FINALS",
      prize_pool: "₹85,000",
      rules_summary: "Mumbai server, Tournament Mode ON, Overtime ON. Map veto 15 mins prior.",
      sort_order: 1,
      is_active: true,
    },
    {
      id: IDS.games.bgmi,
      slug: "bgmi",
      name: "BGMI",
      team_size: 4,
      subs_allowed: 1,
      format_summary: "4V4 SQUAD • 6-MATCH POINTS CIRCUIT",
      prize_pool: "₹65,000",
      rules_summary: "Erangel / Miramar / Sanhok rotation. Mobile devices only; no triggers or emulators.",
      sort_order: 2,
      is_active: true,
    },
    {
      id: IDS.games.cs2,
      slug: "cs2",
      name: "COUNTER-STRIKE 2",
      team_size: 5,
      subs_allowed: 1,
      format_summary: "5V5 • DOUBLE ELIMINATION • MR12",
      prize_pool: "₹60,000",
      rules_summary: "Active Duty map pool. 128-subtick server hosted in Mumbai.",
      sort_order: 3,
      is_active: true,
    },
    {
      id: IDS.games.fc25,
      slug: "eafc25",
      name: "EA FC 25",
      team_size: 1,
      subs_allowed: 0,
      format_summary: "1V1 • ROUND ROBIN + TOP 4 KNOCKOUT",
      prize_pool: "₹40,000",
      rules_summary: "6-minute halves, Tactical Defending, 95-OVR Kick-Off squads disabled.",
      sort_order: 4,
      is_active: true,
    },
  ];

  const profiles: Profile[] = [
    { id: IDS.users.superAdmin, email: "admin@apexahmedabad.in", full_name: "Rohan Desai", role: "super_admin", college_id: IDS.colleges.daiict, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.nirmaCoord, email: "coordinator.nirma@apexahmedabad.in", full_name: "Kavya Patel", role: "college_coordinator", college_id: IDS.colleges.nirma, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.refereeOne, email: "referee1@apexahmedabad.in", full_name: "Arjun Mehta", role: "referee", college_id: null, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capDaiictVal, email: "aarav.shah@daiict.ac.in", full_name: "Aarav Shah", role: "captain", college_id: IDS.colleges.daiict, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capNirmaVal, email: "dev.joshi@nirmauni.ac.in", full_name: "Dev Joshi", role: "captain", college_id: IDS.colleges.nirma, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capPdeuVal, email: "harsh.trivedi@pdeu.ac.in", full_name: "Harsh Trivedi", role: "captain", college_id: IDS.colleges.pdeu, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capLdceVal, email: "krish.parmar@ldce.ac.in", full_name: "Krish Parmar", role: "captain", college_id: IDS.colleges.ldce, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capAuVal, email: "mihir.deshmukh@ahduni.edu.in", full_name: "Mihir Deshmukh", role: "captain", college_id: IDS.colleges.au, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capCeptVal, email: "neel.bhatt@cept.ac.in", full_name: "Neel Bhatt", role: "captain", college_id: IDS.colleges.cept, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capGlsVal, email: "yash.solanki@glsuniversity.ac.in", full_name: "Yash Solanki", role: "captain", college_id: IDS.colleges.gls, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capVgecVal, email: "pranav.modi@vgec.ac.in", full_name: "Pranav Modi", role: "captain", college_id: IDS.colleges.vgec, must_change_password: false, last_active_at: now, created_at: now },
    { id: IDS.users.capSouVal, email: "dhruv.kothari@silveroakuni.ac.in", full_name: "Dhruv Kothari", role: "captain", college_id: IDS.colleges.sou, must_change_password: false, last_active_at: now, created_at: now },
  ];

  // 18 teams across VALORANT (8 approved + 1 pending), BGMI (4), CS2 (3), EA FC 25 (2)
  const teams: Team[] = [
    { id: makeTeamId(1), college_id: IDS.colleges.daiict, game_id: IDS.games.val, name: "DAIICT SENTINELS", tag: "DAI", captain_id: IDS.users.capDaiictVal, status: "approved", reject_reason: null, admin_notes: "Host seed #1 verified", seed: 1, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(2), college_id: IDS.colleges.nirma, game_id: IDS.games.val, name: "NIRMA VALKYRIES", tag: "NRM", captain_id: IDS.users.capNirmaVal, status: "approved", reject_reason: null, admin_notes: "Verified by coordinator", seed: 2, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(3), college_id: IDS.colleges.pdeu, game_id: IDS.games.val, name: "PDEU IGNITION", tag: "PDU", captain_id: IDS.users.capPdeuVal, status: "approved", reject_reason: null, admin_notes: null, seed: 3, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(4), college_id: IDS.colleges.ldce, game_id: IDS.games.val, name: "LDCE IRONCLAD", tag: "LDC", captain_id: IDS.users.capLdceVal, status: "approved", reject_reason: null, admin_notes: null, seed: 4, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(5), college_id: IDS.colleges.au, game_id: IDS.games.val, name: "AU PHANTOMS", tag: "AU", captain_id: IDS.users.capAuVal, status: "approved", reject_reason: null, admin_notes: null, seed: 5, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(6), college_id: IDS.colleges.cept, game_id: IDS.games.val, name: "CEPT GRIDLOCK", tag: "CPT", captain_id: IDS.users.capCeptVal, status: "approved", reject_reason: null, admin_notes: null, seed: 6, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(7), college_id: IDS.colleges.gls, game_id: IDS.games.val, name: "GLS APEX", tag: "GLS", captain_id: IDS.users.capGlsVal, status: "approved", reject_reason: null, admin_notes: null, seed: 7, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(8), college_id: IDS.colleges.vgec, game_id: IDS.games.val, name: "VGEC VANGUARD", tag: "VGC", captain_id: IDS.users.capVgecVal, status: "approved", reject_reason: null, admin_notes: null, seed: 8, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(9), college_id: IDS.colleges.sou, game_id: IDS.games.val, name: "SOU OVERDRIVE", tag: "SOU", captain_id: IDS.users.capSouVal, status: "pending", reject_reason: null, admin_notes: "Awaiting final ID check on sub player", seed: null, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: null, reviewed_by: null, created_at: now, updated_at: now },

    // BGMI (4 teams)
    { id: makeTeamId(10), college_id: IDS.colleges.daiict, game_id: IDS.games.bgmi, name: "DAIICT REAPERS", tag: "DAI", captain_id: IDS.users.capDaiictVal, status: "approved", reject_reason: null, admin_notes: null, seed: 1, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(11), college_id: IDS.colleges.nirma, game_id: IDS.games.bgmi, name: "NIRMA STORM", tag: "NRM", captain_id: IDS.users.capNirmaVal, status: "approved", reject_reason: null, admin_notes: null, seed: 2, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(12), college_id: IDS.colleges.pdeu, game_id: IDS.games.bgmi, name: "PDEU FALCONS", tag: "PDU", captain_id: IDS.users.capPdeuVal, status: "waitlisted", reject_reason: "Slot cap reached; queued #1 on waitlist", admin_notes: null, seed: null, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(13), college_id: IDS.colleges.ldce, game_id: IDS.games.bgmi, name: "LDCE ROGUES", tag: "LDC", captain_id: IDS.users.capLdceVal, status: "rejected", reject_reason: "Duplicate player ID detected with external alumni squad", admin_notes: null, seed: null, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },

    // CS2 (3 teams)
    { id: makeTeamId(14), college_id: IDS.colleges.daiict, game_id: IDS.games.cs2, name: "DAIICT FLASHPOINT", tag: "DAI", captain_id: IDS.users.capDaiictVal, status: "approved", reject_reason: null, admin_notes: null, seed: 1, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(15), college_id: IDS.colleges.au, game_id: IDS.games.cs2, name: "AU RECOIL", tag: "AU", captain_id: IDS.users.capAuVal, status: "approved", reject_reason: null, admin_notes: null, seed: 2, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(16), college_id: IDS.colleges.gls, game_id: IDS.games.cs2, name: "GLS CROSSHAIR", tag: "GLS", captain_id: IDS.users.capGlsVal, status: "approved", reject_reason: null, admin_notes: null, seed: 3, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },

    // EA FC 25 (2 teams)
    { id: makeTeamId(17), college_id: IDS.colleges.nirma, game_id: IDS.games.fc25, name: "NIRMA STRIKERS", tag: "NRM", captain_id: IDS.users.capNirmaVal, status: "approved", reject_reason: null, admin_notes: null, seed: 1, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
    { id: makeTeamId(18), college_id: IDS.colleges.cept, game_id: IDS.games.fc25, name: "CEPT TEMPO", tag: "CPT", captain_id: IDS.users.capCeptVal, status: "approved", reject_reason: null, admin_notes: null, seed: 2, draft_step: 4, consent_accepted: true, captain_email_verified: true, submitted_at: now, reviewed_at: now, reviewed_by: IDS.users.superAdmin, created_at: now, updated_at: now },
  ];

  // Build realistic rosters for teams
  const playerFirstNames = ["Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Kabir", "Ishaan", "Rohan", "Pranav", "Siddharth", "Karan", "Manav", "Tushar", "Nikhil", "Anirudh"];
  const playerLastNames = ["Shah", "Patel", "Mehta", "Desai", "Joshi", "Trivedi", "Parmar", "Solanki", "Bhatt", "Modi", "Pandya", "Vyas", "Dave", "Raval", "Soni", "Chauhan"];
  const handles = ["KRYPT", "VEX", "ZENITH", "NYX", "DRAKO", "SHARD", "BLITZ", "SPECTRE", "NOVA", "AXIOM", "PULSE", "RAZE", "TITAN", "CIPHER", "EMBER", "VALKYR"];
  const players: Player[] = [];
  let pCounter = 1;

  for (const team of teams) {
    const game = games.find((g) => g.id === team.game_id)!;
    const count = game.team_size;
    for (let i = 0; i < count; i++) {
      const fn = playerFirstNames[(pCounter + i) % playerFirstNames.length];
      const ln = playerLastNames[(pCounter * 3 + i) % playerLastNames.length];
      const handle = `${handles[(pCounter + i) % handles.length]}${10 + pCounter}`;
      players.push({
        id: makePlayerId(pCounter),
        team_id: team.id,
        is_captain: i === 0,
        is_substitute: false,
        full_name: `${fn} ${ln}`,
        ingame_name: handle,
        ingame_id: `${handle}#IND${100 + pCounter}`,
        phone: `+91 98250 ${String(10000 + pCounter * 37).slice(0, 5)}`,
        email: `${fn.toLowerCase()}.${ln.toLowerCase()}${pCounter}@college.edu.in`,
        id_doc_url: "seed-id-verified.png",
        verified: team.status === "approved",
        created_at: now,
      });
      pCounter++;
    }
  }

  const tournaments: Tournament[] = [
    {
      id: IDS.tournaments.val,
      game_id: IDS.games.val,
      name: "VALORANT CHAMPIONSHIP",
      format: "single_elimination",
      best_of: 3,
      team_cap: 8,
      seeding_method: "manual",
      checkin_minutes: 30,
      status: "active",
      starts_at: "2027-01-15T04:30:00.000Z",
      created_at: now,
    },
    {
      id: IDS.tournaments.fc25,
      game_id: IDS.games.fc25,
      name: "EA FC 25 LEAGUE",
      format: "round_robin",
      best_of: 1,
      team_cap: 8,
      seeding_method: "registration_time",
      checkin_minutes: 15,
      status: "registration_open",
      starts_at: "2027-01-16T05:30:00.000Z",
      created_at: now,
    },
  ];

  // Matches covering every required state: completed, live, check_in, scheduled, awaiting_confirmation, disputed, forfeit
  const matches: Match[] = [
    // Finals (M7)
    {
      id: makeMatchId(7),
      match_code: "VAL-GF-01",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 3,
      position: 1,
      team_a_id: makeTeamId(1),
      team_b_id: null,
      score_a: 0,
      score_b: 0,
      map_scores: [],
      winner_id: null,
      status: "scheduled",
      scheduled_at: "2027-01-18T12:30:00.000Z",
      venue_label: "DAIICT Main Auditorium Stage",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: null,
      team_b_checked_in_at: null,
      team_a_confirmed: false,
      team_b_confirmed: false,
      next_match_id: null,
      next_match_slot: null,
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
    // Semifinal 1 (M5) - COMPLETED
    {
      id: makeMatchId(5),
      match_code: "VAL-SF-01",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 2,
      position: 1,
      team_a_id: makeTeamId(1),
      team_b_id: makeTeamId(4),
      score_a: 2,
      score_b: 1,
      map_scores: [
        { map: "Ascent", scoreA: 13, scoreB: 9 },
        { map: "Bind", scoreA: 10, scoreB: 13 },
        { map: "Haven", scoreA: 13, scoreB: 7 },
      ],
      winner_id: makeTeamId(1),
      status: "completed",
      scheduled_at: "2027-01-16T10:30:00.000Z",
      venue_label: "Stage A / Lobby 01",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: now,
      team_a_confirmed: true,
      team_b_confirmed: true,
      next_match_id: makeMatchId(7),
      next_match_slot: "a",
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
    // Semifinal 2 (M6) - LIVE
    {
      id: makeMatchId(6),
      match_code: "VAL-SF-02",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 2,
      position: 2,
      team_a_id: makeTeamId(2),
      team_b_id: makeTeamId(3),
      score_a: 1,
      score_b: 1,
      map_scores: [
        { map: "Lotus", scoreA: 13, scoreB: 11 },
        { map: "Sunset", scoreA: 8, scoreB: 13 },
      ],
      winner_id: null,
      status: "live",
      scheduled_at: "2027-01-16T13:30:00.000Z",
      venue_label: "Stage A / Stream Feed",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: now,
      team_a_confirmed: false,
      team_b_confirmed: false,
      next_match_id: makeMatchId(7),
      next_match_slot: "b",
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
    // QF 1 (M1) - COMPLETED
    {
      id: makeMatchId(1),
      match_code: "VAL-QF-01",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 1,
      position: 1,
      team_a_id: makeTeamId(1),
      team_b_id: makeTeamId(8),
      score_a: 2,
      score_b: 0,
      map_scores: [
        { map: "Ascent", scoreA: 13, scoreB: 5 },
        { map: "Icebox", scoreA: 13, scoreB: 8 },
      ],
      winner_id: makeTeamId(1),
      status: "completed",
      scheduled_at: "2027-01-15T05:30:00.000Z",
      venue_label: "Online / Mumbai 01",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: now,
      team_a_confirmed: true,
      team_b_confirmed: true,
      next_match_id: makeMatchId(5),
      next_match_slot: "a",
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
    // QF 2 (M2) - DISPUTED
    {
      id: makeMatchId(2),
      match_code: "VAL-QF-02",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 1,
      position: 2,
      team_a_id: makeTeamId(4),
      team_b_id: makeTeamId(5),
      score_a: 2,
      score_b: 1,
      map_scores: [
        { map: "Split", scoreA: 13, scoreB: 10 },
        { map: "Ascent", scoreA: 11, scoreB: 13 },
        { map: "Haven", scoreA: 13, scoreB: 11 },
      ],
      winner_id: makeTeamId(4),
      status: "disputed",
      scheduled_at: "2027-01-15T07:30:00.000Z",
      venue_label: "Online / Mumbai 02",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: now,
      team_a_confirmed: true,
      team_b_confirmed: false,
      next_match_id: makeMatchId(5),
      next_match_slot: "b",
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
    // QF 3 (M3) - FORFEIT
    {
      id: makeMatchId(3),
      match_code: "VAL-QF-03",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 1,
      position: 3,
      team_a_id: makeTeamId(2),
      team_b_id: makeTeamId(7),
      score_a: 1,
      score_b: 0,
      map_scores: [],
      winner_id: makeTeamId(2),
      status: "forfeit",
      scheduled_at: "2027-01-15T09:30:00.000Z",
      venue_label: "Online / Mumbai 03",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: null,
      team_a_confirmed: true,
      team_b_confirmed: false,
      next_match_id: makeMatchId(6),
      next_match_slot: "a",
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: "GLS APEX missed 30-min check-in window",
      created_at: now,
      updated_at: now,
    },
    // QF 4 (M4) - AWAITING CONFIRMATION
    {
      id: makeMatchId(4),
      match_code: "VAL-QF-04",
      tournament_id: IDS.tournaments.val,
      bracket_side: "winners",
      round: 1,
      position: 4,
      team_a_id: makeTeamId(3),
      team_b_id: makeTeamId(6),
      score_a: 2,
      score_b: 0,
      map_scores: [
        { map: "Bind", scoreA: 13, scoreB: 6 },
        { map: "Lotus", scoreA: 13, scoreB: 9 },
      ],
      winner_id: makeTeamId(3),
      status: "awaiting_confirmation",
      scheduled_at: "2027-01-15T11:30:00.000Z",
      venue_label: "Online / Mumbai 04",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: now,
      team_a_confirmed: true,
      team_b_confirmed: false,
      next_match_id: makeMatchId(6),
      next_match_slot: "b",
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
    // EA FC 25 Round Robin Match - CHECK_IN
    {
      id: makeMatchId(8),
      match_code: "FC25-RR-01",
      tournament_id: IDS.tournaments.fc25,
      bracket_side: "round_robin",
      round: 1,
      position: 1,
      team_a_id: makeTeamId(17),
      team_b_id: makeTeamId(18),
      score_a: 0,
      score_b: 0,
      map_scores: [],
      winner_id: null,
      status: "check_in",
      scheduled_at: "2027-01-16T06:00:00.000Z",
      venue_label: "DAIICT Arena Pod 02",
      referee_id: IDS.users.refereeOne,
      team_a_checked_in_at: now,
      team_b_checked_in_at: null,
      team_a_confirmed: false,
      team_b_confirmed: false,
      next_match_id: null,
      next_match_slot: null,
      loser_next_match_id: null,
      loser_next_match_slot: null,
      override_reason: null,
      created_at: now,
      updated_at: now,
    },
  ];

  const disputes: Dispute[] = [
    {
      id: "80000000-0000-4000-8000-000000000001",
      match_id: makeMatchId(2),
      raised_by_team_id: makeTeamId(5),
      raised_by_user_id: IDS.users.capAuVal,
      reason: "LDCE IRONCLAD requested a technical pause during round 22 while spike was planted; claims coach voice comms remained active.",
      evidence_urls: [],
      counter_claim: "Pause was invoked due to ISP packet loss spike (38%) on Mumbai routing; voice comms were muted immediately.",
      counter_evidence_urls: [],
      status: "open",
      resolution_notes: null,
      resolved_by: null,
      resolved_at: null,
      created_at: now,
    },
  ];

  const announcements: Announcement[] = [
    {
      id: "90000000-0000-4000-8000-000000000001",
      title: "VALORANT SEMIFINAL 02 LIVE ON MAIN BROADCAST",
      body: "Nirma Valkyries vs PDEU Ignition is tied 1-1 heading into decider map. Captains report to lobby check-in 15 minutes before map 3.",
      is_pinned: true,
      scope: "all",
      target_game_id: IDS.games.val,
      target_college_id: null,
      target_match_id: null,
      send_email: false,
      whatsapp_status: "placeholder_skipped",
      author_id: IDS.users.superAdmin,
      created_at: "2026-12-10T16:45:00.000Z",
    },
    {
      id: "90000000-0000-4000-8000-000000000002",
      title: "ON-CAMPUS FINALS ACCESS & COLLEGE ID MANDATE",
      body: "All qualifying squads entering the DAIICT Main Auditorium on 18 Jan 2027 must carry physical College ID cards matching the verified tournament roster.",
      is_pinned: false,
      scope: "all",
      target_game_id: null,
      target_college_id: null,
      target_match_id: null,
      send_email: true,
      whatsapp_status: "placeholder_skipped",
      author_id: IDS.users.superAdmin,
      created_at: "2026-12-10T12:00:00.000Z",
    },
  ];

  const settings: TournamentSettings = {
    id: IDS.settings,
    name: "APEX AHMEDABAD '26",
    organizer: "DAIICT ESPORTS GUILD",
    mode: "HYBRID — ONLINE QUALIFIERS / ON-CAMPUS FINALS",
    venue: "DAIICT MAIN AUDITORIUM, GANDHINAGAR-AHMEDABAD",
    dates_label: "15–18 JAN 2027",
    entry_fee_label: "FREE ENTRY (INVITED COLLEGES)",
    prize_pool_total: "₹2,50,000",
    prize_breakdown: [
      { place: "01 / CHAMPIONS", amount: "₹1,25,000", percentage: "50%" },
      { place: "02 / RUNNERS-UP", amount: "₹75,000", percentage: "30%" },
      { place: "03 / THIRD PLACE", amount: "₹35,000", percentage: "14%" },
      { place: "04 / MVP BONUS", amount: "₹15,000", percentage: "06%" },
    ],
    registration_deadline: "2027-01-10T18:29:59.000Z",
    event_start_at: "2027-01-15T04:30:00.000Z",
    rules_markdown: SEED_RULES_MARKDOWN,
    rules_pdf_url: "/api/rules/pdf",
    schedule_phases: [
      { id: "p1", day: "DAY 01 — 15 JAN", timeIst: "10:00 IST", title: "ONLINE QUALIFIERS & ROUND OF 16", detail: "Mumbai dedicated servers. Captain check-in opens 30m before slot.", venue: "ONLINE / DISCORD LOBBIES" },
      { id: "p2", day: "DAY 02 — 16 JAN", timeIst: "11:00 IST", title: "QUARTERFINALS & BGMI GROUP STAGE", detail: "Best-of-3 series begin for VALORANT and CS2; 3 BGMI lobbies.", venue: "ONLINE / BROADCAST FEED" },
      { id: "p3", day: "DAY 03 — 17 JAN", timeIst: "12:00 IST", title: "SEMIFINALS & LOSERS BRACKET FINALS", detail: "Top 4 college rosters lock in LAN seeding for campus finals.", venue: "HYBRID / STREAM ARENA" },
      { id: "p4", day: "DAY 04 — 18 JAN", timeIst: "14:00 IST", title: "LAN GRAND FINALS & TROPHY CEREMONY", detail: "Live stage broadcast, referee desk, hardware check, prize distribution.", venue: "DAIICT MAIN AUDITORIUM" },
    ],
    faqs: [
      { id: "f1", question: "WHO IS ELIGIBLE TO COMPETE IN APEX AHMEDABAD '26?", answer: "Only currently enrolled students from the 9 invited Ahmedabad colleges (host DAIICT plus 8 partner campuses) may compete. Multi-college mix rosters are not permitted." },
      { id: "f2", question: "HOW MANY TEAMS CAN EACH COLLEGE REGISTER PER GAME?", answer: "Each college is permitted one official varsity squad per game title. Once a team is pending or approved for a college and game, duplicate entries for that slot are blocked automatically." },
      { id: "f3", question: "WHAT HAPPENS IF OUR CAPTAIN MISSES CHECK-IN?", answer: "Check-in opens 30 minutes before match time and locks strictly at the scheduled IST kickoff. Teams without captain check-in at cutoff receive an automatic walkover forfeit." },
      { id: "f4", question: "HOW ARE ROOM CREDENTIALS DISTRIBUTED?", answer: "Match lobby IDs and passwords are encrypted at rest and unlocked exclusively to the two competing rosters on the Captain Status page at the scheduled release time." },
      { id: "f5", question: "CAN WE EDIT OUR ROSTER AFTER SUBMITTING?", answer: "Captains can edit players and upload updated College IDs while registration is PENDING. Once an admin approves the squad, rosters lock and require coordinator/admin intervention." },
    ],
    sponsors: [
      { id: "s1", name: "VOLTIX HARDWARE", tier: "TITLE PARTNER", tagline: "240Hz LAN Stage Displays" },
      { id: "s2", name: "PINGZERO FIBER", tier: "NETWORK PARTNER", tagline: "Dedicated Mumbai Routing" },
      { id: "s3", name: "KINETIC GEAR", tier: "PERIPHERAL PARTNER", tagline: "Pro Arena Mice & Audio" },
      { id: "s4", name: "AHMEDABAD TECH GUILD", tier: "COMMUNITY HOST", tagline: "Inter-Campus Broadcast" },
    ],
    contact_email: "esports@daiict.ac.in",
    updated_at: now,
  };

  return {
    settings,
    colleges,
    profiles,
    games,
    teams,
    players,
    tournaments,
    matches,
    matchProofs: [],
    disputes,
    roomCredentials: [],
    emailVerificationChallenges: [],
    announcements,
    auditLog: [
      {
        id: "a0000000-0000-4000-8000-000000000001",
        actor_id: IDS.users.superAdmin,
        actor_role: "super_admin",
        action: "tournament.bracket_published",
        entity_type: "tournament",
        entity_id: IDS.tournaments.val,
        reason: "Initial 8-team VALORANT single-elimination bracket published",
        metadata: { game: "VALORANT", teams: 8 },
        created_at: now,
      },
    ],
    supportTickets: [
      {
        id: "b0000000-0000-4000-8000-000000000001",
        name: "Yash Solanki",
        email: "yash.solanki@glsuniversity.ac.in",
        college_id: IDS.colleges.gls,
        subject: "Substitute player ID card re-upload",
        message: "Our sixth player received his renewed semester ID card today. Can we update the document before QF check-in?",
        status: "open",
        admin_reply: null,
        created_at: now,
      },
    ],
    localPasswords: {
      "admin@apexahmedabad.in": hashPassword("ApexAdmin#2026"),
      "coordinator.nirma@apexahmedabad.in": hashPassword("NirmaCoord#2026"),
      "referee1@apexahmedabad.in": hashPassword("ApexRef#2026"),
    },
  };
}
