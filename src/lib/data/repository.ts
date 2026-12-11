import { readLocalStore } from "./store";
import type { SeedDatabaseState } from "./seedData";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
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
  return createAdminSupabaseClient() ?? (await createServerSupabaseClient());
}

/**
 * Loads full server-side tournament state from Supabase when configured,
 * or from the local persisted JSON store when running without Supabase env vars.
 * Call only inside Server Components or authenticated API Route Handlers.
 */
export async function loadDatabaseState(): Promise<SeedDatabaseState> {
  const localFallback = readLocalStore();
  if (!isSupabaseConfigured()) {
    return localFallback;
  }

  const db = await getSupabaseDbClient();
  if (!db) {
    return localFallback;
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
    db.from("colleges").select("*").order("is_host", { ascending: false }).order("name"),
    db.from("profiles").select("*").order("created_at", { ascending: true }),
    db.from("games").select("*").order("sort_order", { ascending: true }),
    db.from("teams").select("*").order("created_at", { ascending: true }),
    db.from("players").select("*").order("created_at", { ascending: true }),
    db.from("tournaments").select("*").order("created_at", { ascending: true }),
    db.from("matches").select("*").order("round", { ascending: true }).order("position", { ascending: true }),
    db.from("match_proofs").select("*").order("created_at", { ascending: false }),
    db.from("disputes").select("*").order("created_at", { ascending: false }),
    db.from("room_credentials").select("*"),
    db.from("announcements").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }),
    db.from("audit_log").select("*").order("created_at", { ascending: false }).limit(250),
    db.from("support_tickets").select("*").order("created_at", { ascending: false }),
  ]);

  return {
    settings: (settingsRes.data as TournamentSettings | null) ?? localFallback.settings,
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

export async function loadPublicLiveSnapshot(): Promise<LiveTournamentSnapshot> {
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
  if (!db) {
    const store = readLocalStore();
    return {
      games: store.games.filter((g) => g.is_active),
      colleges: store.colleges,
      teams: store.teams.filter((t) => t.status !== "draft"),
      tournaments: store.tournaments.filter((t) => t.status !== "draft"),
      matches: store.matches,
      matchProofs: store.matchProofs,
      announcements: store.announcements,
    };
  }

  const [gamesRes, collegesRes, teamsRes, tournamentsRes, matchesRes, proofsRes, annRes] =
    await Promise.all([
      db.from("games").select("*").eq("is_active", true).order("sort_order"),
      db.from("colleges").select("*").order("is_host", { ascending: false }).order("name"),
      db.from("teams").select("id, college_id, game_id, name, tag, status, seed, created_at").neq("status", "draft"),
      db.from("tournaments").select("*").neq("status", "draft"),
      db.from("matches").select("*").order("round").order("position"),
      db.from("match_proofs").select("*").order("created_at", { ascending: false }),
      db.from("announcements").select("*").in("scope", ["all", "game", "college"]).order("is_pinned", { ascending: false }).order("created_at", { ascending: false }),
    ]);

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
