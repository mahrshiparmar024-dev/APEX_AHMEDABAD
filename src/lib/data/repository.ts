import { readAllRows } from "./pagination";
import { publicSnapshot } from "./publicProjection";
import { readLocalStore } from "./store";
import type { SeedDatabaseState } from "./seedData";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import type {
  Announcement,
  AuditLogEntry,
  College,
  Dispute,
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
import type { LiveTournamentSnapshot } from "@/lib/realtime/useLiveTournamentData";

export async function getSupabaseDbClient() {
  return createAdminSupabaseClient();
}

/**
 * Loads full server-side tournament state from Supabase when configured,
 * or from the local persisted JSON store when running without Supabase env vars.
 * Call only inside Server Components or authenticated API Route Handlers.
 */
export async function loadDatabaseState(): Promise<SeedDatabaseState> {
  if (!isSupabaseConfigured()) {
    return readLocalStore();
  }

  const db = await getSupabaseDbClient();
  if (!db) {
    throw new Error("Database unavailable");
  }

  const [
    settingsRes,
    collegesRes,
    profilesRes,
    gamesRes,
    teamsRes,
    playersRes,
    tournamentsRes,
    matchesRes,
    proofsRes,
    disputesRes,
    roomsRes,
    announcementsRes,
    auditRes,
    ticketsRes,
  ] = await Promise.all([
    db.from("tournament_settings").select("*").limit(1).maybeSingle(),
    readAllRows(db.from("colleges").select("*").order("is_host", { ascending: false }).order("name").order("id")),
    readAllRows(db.from("profiles").select("*").order("created_at", { ascending: true }).order("id")),
    readAllRows(db.from("games").select("*").order("sort_order", { ascending: true }).order("id")),
    readAllRows(db.from("teams").select("*").order("created_at", { ascending: true }).order("id")),
    readAllRows(db.from("players").select("*").order("created_at", { ascending: true }).order("id")),
    readAllRows(db.from("tournaments").select("*").order("created_at", { ascending: true }).order("id")),
    readAllRows(db.from("matches").select("*").order("round", { ascending: true }).order("position", { ascending: true }).order("id")),
    readAllRows(db.from("match_proofs").select("*").order("created_at", { ascending: false }).order("id")),
    readAllRows(db.from("disputes").select("*").order("created_at", { ascending: false }).order("id")),
    readAllRows(db.from("room_credentials").select("*").order("id")),
    readAllRows(db.from("announcements").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).order("id")),
    db.from("audit_log").select("*").order("created_at", { ascending: false }).limit(250),
    readAllRows(db.from("support_tickets").select("*").order("created_at", { ascending: false }).order("id")),
  ]);

  const results = [settingsRes, collegesRes, profilesRes, gamesRes, teamsRes, playersRes, tournamentsRes, matchesRes, proofsRes, disputesRes, roomsRes, announcementsRes, auditRes, ticketsRes];
  if (results.some((result) => result.error) || !settingsRes.data) throw new Error("Database state unavailable");

  return {
    settings: settingsRes.data as TournamentSettings,
    colleges: (collegesRes.data as College[] | null) ?? [],
    profiles: (profilesRes.data as Profile[] | null) ?? [],
    games: (gamesRes.data as Game[] | null) ?? [],
    teams: (teamsRes.data as Team[] | null) ?? [],
    players: (playersRes.data as Player[] | null) ?? [],
    tournaments: (tournamentsRes.data as Tournament[] | null) ?? [],
    matches: (matchesRes.data as Match[] | null) ?? [],
    matchProofs: (proofsRes.data as MatchProof[] | null) ?? [],
    disputes: (disputesRes.data as Dispute[] | null) ?? [],
    roomCredentials: (roomsRes.data as RoomCredential[] | null) ?? [],
    announcements: (announcementsRes.data as Announcement[] | null) ?? [],
    auditLog: (auditRes.data as AuditLogEntry[] | null) ?? [],
    supportTickets: (ticketsRes.data as SupportTicket[] | null) ?? [],
    emailVerificationChallenges: [],
    localPasswords: {},
  };
}

async function loadRawPublicLiveSnapshot(): Promise<LiveTournamentSnapshot> {
  if (!isSupabaseConfigured()) {
    const store = readLocalStore();
    return {
      games: store.games
        .filter((g) => g.is_active)
        .sort((a, b) => a.sort_order - b.sort_order),
      colleges: store.colleges,
      teams: store.teams.filter((t) => t.status !== "draft"),
      tournaments: store.tournaments.filter((t) => t.status !== "draft"),
      matches: store.matches,
      matchProofs: store.matchProofs,
      announcements: store.announcements,
    };
  }

  const db = await getSupabaseDbClient();
  if (!db) throw new Error("Public database unavailable");

  const [gamesRes, collegesRes, teamsRes, tournamentsRes, matchesRes, proofsRes, annRes] =
    await Promise.all([
      readAllRows(db.from("games").select("*").eq("is_active", true).order("sort_order").order("id")),
      readAllRows(db.from("colleges").select("*").order("is_host", { ascending: false }).order("name").order("id")),
      readAllRows(db.from("teams").select("id, college_id, game_id, name, tag, status, seed, created_at").neq("status", "draft").order("id")),
      readAllRows(db.from("tournaments").select("*").neq("status", "draft").order("id")),
      readAllRows(db.from("matches").select("*").order("round").order("position").order("id")),
      readAllRows(db.from("match_proofs").select("*").order("created_at", { ascending: false }).order("id")),
      readAllRows(db.from("announcements").select("*").in("scope", ["all", "game", "college"]).order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).order("id")),
    ]);

  if ([gamesRes, collegesRes, teamsRes, tournamentsRes, matchesRes, proofsRes, annRes].some((result) => result.error)) throw new Error("Public data unavailable");
  return {
    games: (gamesRes.data as Game[] | null) ?? [],
    colleges: (collegesRes.data as College[] | null) ?? [],
    teams: (teamsRes.data as Team[] | null) ?? [],
    tournaments: (tournamentsRes.data as Tournament[] | null) ?? [],
    matches: (matchesRes.data as Match[] | null) ?? [],
    matchProofs: (proofsRes.data as MatchProof[] | null) ?? [],
    announcements: (annRes.data as Announcement[] | null) ?? [],
  };
}

export async function loadPublicLiveSnapshot(): Promise<LiveTournamentSnapshot> {
  return publicSnapshot(await loadRawPublicLiveSnapshot());
}
