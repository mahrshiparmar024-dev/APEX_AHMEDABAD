import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { publicTeam } from "./publicProjection";
import { readLocalStore } from "@/lib/data/store";
import { loadDatabaseState } from "@/lib/data/repository";
import type {
  Announcement,
  College,
  Game,
  Match,
  Profile,
  Team,
  Tournament,
  TournamentSettings,
} from "@/types/database";

export interface CollegeWithCount extends College {
  registeredCount: number;
}

export async function getPublicHomeData(): Promise<{
  settings: TournamentSettings;
  games: Game[];
  colleges: CollegeWithCount[];
  featuredMatches: Array<{
    match: Match;
    teamA: Team | null;
    teamB: Team | null;
    game: Game | null;
  }>;
  announcements: Announcement[];
}> {
  if (isSupabaseConfigured()) {
    const supabase = createAdminSupabaseClient();
    if (supabase) {
      const [settingsRes, gamesRes, collegesRes, teamsRes, tournamentsRes, matchesRes, annRes] =
        await Promise.all([
          supabase.from("tournament_settings").select("*").limit(1).single(),
          supabase.from("games").select("*").eq("is_active", true).order("sort_order"),
          supabase.from("colleges").select("*").order("is_host", { ascending: false }).order("name"),
          supabase.from("teams").select("*").in("status", ["approved", "pending", "waitlisted"]),
          supabase.from("tournaments").select("id, game_id").neq("status", "draft"),
          supabase.from("matches").select("*").in("status", ["live", "check_in", "scheduled"]).limit(4),
          supabase.from("announcements").select("*").neq("scope", "match").order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(3),
        ]);

      if (settingsRes.data && gamesRes.data && collegesRes.data) {
        const teams = ((teamsRes.data ?? []) as Team[]).map(publicTeam);
        const games = gamesRes.data as Game[];
        const tournaments = (tournamentsRes.data ?? []) as Pick<Tournament, "id" | "game_id">[];
        const colleges = (collegesRes.data as College[]).map((c) => ({
          ...c,
          registeredCount: teams.filter((t) => t.college_id === c.id).length,
        }));
        const featuredMatches = ((matchesRes.data ?? []) as Match[]).filter((m) => tournaments.some((t) => t.id === m.tournament_id)).map((m) => {
          const tournament = tournaments.find((tr) => tr.id === m.tournament_id);
          const game = games.find((g) => g.id === tournament?.game_id) ?? games[0] ?? null;
          return {
            match: m,
            teamA: teams.find((t) => t.id === m.team_a_id) ?? null,
            teamB: teams.find((t) => t.id === m.team_b_id) ?? null,
            game,
          };
        });

        return {
          settings: settingsRes.data as TournamentSettings,
          games,
          colleges,
          featuredMatches,
          announcements: (annRes.data ?? []) as Announcement[],
        };
      }
    }
  }

  if (isSupabaseConfigured()) throw new Error("Public database unavailable");
  const store = readLocalStore();
  const activeStatuses = new Set(["approved", "pending", "waitlisted"]);
  const colleges: CollegeWithCount[] = store.colleges.map((c) => ({
    ...c,
    registeredCount: store.teams.filter(
      (t) => t.college_id === c.id && activeStatuses.has(t.status)
    ).length,
  }));

  const featuredMatches = store.matches
    .filter((m) => ["live", "check_in", "scheduled"].includes(m.status) && store.tournaments.some((t) => t.id === m.tournament_id && t.status !== "draft"))
    .slice(0, 3)
    .map((match) => {
      const tournament = store.tournaments.find((tr) => tr.id === match.tournament_id);
      const game = store.games.find((g) => g.id === tournament?.game_id) ?? null;
      return {
        match,
        teamA: store.teams.find((t) => t.id === match.team_a_id) ? publicTeam(store.teams.find((t) => t.id === match.team_a_id)!) : null,
        teamB: store.teams.find((t) => t.id === match.team_b_id) ? publicTeam(store.teams.find((t) => t.id === match.team_b_id)!) : null,
        game,
      };
    });

  return {
    settings: store.settings,
    games: store.games.filter((g) => g.is_active).sort((a, b) => a.sort_order - b.sort_order),
    colleges,
    featuredMatches,
    announcements: [...store.announcements]
      .filter((a) => a.scope !== "match")
      .sort((a, b) => Number(b.is_pinned) - Number(a.is_pinned))
      .slice(0, 3),
  };
}

export async function getTournamentSettings(): Promise<TournamentSettings> {
  if (isSupabaseConfigured()) {
    const supabase = createAdminSupabaseClient();
    if (supabase) {
      const { data } = await supabase
        .from("tournament_settings")
        .select("*")
        .limit(1)
        .single();
      if (data) return data as TournamentSettings;
    }
  }
  if (isSupabaseConfigured()) throw new Error("Settings unavailable");
  return readLocalStore().settings;
}

export async function getAdminOverviewMetrics(profile: Profile) {
  const store = await loadDatabaseState();
  if (profile.role === "college_coordinator" && !profile.college_id) {
    return {
      totalRegistrations: 0,
      approvedTeams: 0,
      pendingTeams: 0,
      checkinsDone: 0,
      matchesPlayed: 0,
      openDisputes: 0,
      pendingTeamRows: [],
      openDisputeRows: [],
      upcomingMatches: [],
      colleges: store.colleges,
      games: store.games,
    };
  }
  const scopedTeams =
    profile.role === "college_coordinator" && profile.college_id
      ? store.teams.filter((t) => t.college_id === profile.college_id)
      : profile.role === "referee" ? [] : store.teams;

  const scopedMatches =
    profile.role === "referee"
      ? store.matches.filter((m) => m.referee_id === profile.id)
      : profile.role === "college_coordinator" ? store.matches.filter((m) => scopedTeams.some((t) => t.id === m.team_a_id || t.id === m.team_b_id)) : store.matches;

  const checkinsDone = scopedMatches.filter(
    (m) => m.team_a_checked_in_at || m.team_b_checked_in_at
  ).length;

  const openDisputes =
    profile.role === "college_coordinator" && profile.college_id
      ? store.disputes.filter((d) => {
          const m = store.matches.find((x) => x.id === d.match_id);
          const ta = store.teams.find((t) => t.id === m?.team_a_id);
          const tb = store.teams.find((t) => t.id === m?.team_b_id);
          return (
            d.status === "open" &&
            (ta?.college_id === profile.college_id ||
              tb?.college_id === profile.college_id)
          );
        })
      : profile.role === "referee"
      ? store.disputes.filter((d) => {
          const m = store.matches.find((x) => x.id === d.match_id);
          return d.status === "open" && m?.referee_id === profile.id;
        })
      : store.disputes.filter((d) => d.status === "open");

  return {
    totalRegistrations: scopedTeams.filter((t) => t.status !== "draft").length,
    approvedTeams: scopedTeams.filter((t) => t.status === "approved").length,
    pendingTeams: scopedTeams.filter((t) => t.status === "pending").length,
    checkinsDone,
    matchesPlayed: scopedMatches.filter((m) =>
      ["completed", "forfeit"].includes(m.status)
    ).length,
    openDisputes: openDisputes.length,
    pendingTeamRows: scopedTeams.filter((t) => t.status === "pending"),
    openDisputeRows: openDisputes,
    upcomingMatches: scopedMatches
      .filter((m) => ["live", "check_in", "scheduled"].includes(m.status) && store.tournaments.some((t) => t.id === m.tournament_id && t.status !== "draft"))
      .slice(0, 5)
      .map((m) => ({
        match: m,
        teamA: store.teams.find((t) => t.id === m.team_a_id) ?? null,
        teamB: store.teams.find((t) => t.id === m.team_b_id) ?? null,
      })),
    colleges: store.colleges,
    games: store.games,
  };
}
