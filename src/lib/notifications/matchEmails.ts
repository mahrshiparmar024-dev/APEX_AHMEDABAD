import { getSupabaseDbClient } from "@/lib/data/repository";
import { mutateLocalStore } from "@/lib/data/store";
import type { SeedDatabaseState } from "@/lib/data/seedData";
import { decryptSecret } from "@/lib/security/crypto";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatIstDateTime } from "@/lib/utils/time";
import { sendTransactionalEmail } from "./email";
import type { Match, Player, Team, TeamStatus } from "@/types/database";

export function isSquadFullyVerifiedForCredentials(
  team: Team | null | undefined,
  players: Player[]
): boolean {
  if (!team) return false;
  if (team.status !== "approved") return false;
  if (!team.captain_email_verified) return false;
  return (
    players.length > 0 &&
    players.every((p) => Boolean(p.id_doc_url) && Boolean(p.verified))
  );
}

export function buildCaptainDashboardUrl(teamId: string): string {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ?? "";
  return `${base}/status/${teamId}`;
}

export async function sendSquadDecisionEmail(params: {
  captainEmail: string;
  teamId: string;
  teamName: string;
  collegeName: string;
  gameName: string;
  action: "approve" | "reject" | "waitlist" | "request_changes";
  reason?: string;
}): Promise<void> {
  const dashboardUrl = buildCaptainDashboardUrl(params.teamId);

  if (params.action === "approve") {
    await sendTransactionalEmail({
      to: params.captainEmail,
      subject: `[APEX AHMEDABAD '26] Squad Approved — ${params.teamName}`,
      text: [
        `Good news! Your squad ${params.teamName} (${params.collegeName}) for ${params.gameName} has been APPROVED.`,
        "",
        "Next Steps:",
        "- View your matches, check-in timers, and roster on your Captain Dashboard:",
        `  ${dashboardUrl}`,
        "- Once brackets and match slots are scheduled, your match schedule will be emailed to this address.",
        "- Match lobby Room ID & Password unlock on your dashboard and via email after all player College IDs and your captain email are verified.",
      ].join("\n"),
    });
    return;
  }

  if (params.action === "waitlist") {
    await sendTransactionalEmail({
      to: params.captainEmail,
      subject: `[APEX AHMEDABAD '26] Squad Waitlisted — ${params.teamName}`,
      text: [
        `Your squad ${params.teamName} (${params.collegeName}) for ${params.gameName} has been placed on the WAITLIST.`,
        params.reason ? `\nCommittee Note: ${params.reason}` : "",
        `\nTrack status updates at ${dashboardUrl}`,
      ].join(""),
    });
    return;
  }

  const label: Record<TeamStatus | "request_changes", string> = {
    draft: "Draft",
    pending: "Pending Review",
    approved: "Approved",
    waitlisted: "Waitlisted",
    rejected: "Rejected",
    disqualified: "Disqualified",
    request_changes: "Action Required",
  };

  await sendTransactionalEmail({
    to: params.captainEmail,
    subject: `[APEX AHMEDABAD '26] ${
      params.action === "reject" ? "Registration Rejected" : "Action Required"
    }: ${params.teamName}`,
    text: [
      `Update for ${params.teamName} (${params.collegeName} — ${params.gameName}): ${
        params.action === "reject" ? label.rejected : label.request_changes
      }.`,
      params.reason ? `\nReason: ${params.reason}` : "",
      `\nSign in at ${dashboardUrl} to review your submission.`,
    ].join(""),
  });
}

export async function sendMatchAssignmentEmails(params: {
  matches: Match[];
  store: SeedDatabaseState;
  headerNote?: string;
}): Promise<number> {
  let sent = 0;
  for (const match of params.matches) {
    // Skip automatic bye wins with only one participant
    if (match.status === "completed" && (!match.team_a_id || !match.team_b_id)) {
      continue;
    }

    const tournament = params.store.tournaments.find(
      (t) => t.id === match.tournament_id
    );
    const game = tournament
      ? params.store.games.find((g) => g.id === tournament.game_id)
      : null;

    const participants = [
      { teamId: match.team_a_id, opponentId: match.team_b_id },
      { teamId: match.team_b_id, opponentId: match.team_a_id },
    ];

    const timeLabel = formatIstDateTime(match.scheduled_at);
    const venue = match.venue_label ?? "Online / Assigned Lobby";

    for (const side of participants) {
      if (!side.teamId) continue;
      const team = params.store.teams.find((t) => t.id === side.teamId);
      if (!team || team.status !== "approved") continue;
      const captain = params.store.profiles.find(
        (p) => p.id === team.captain_id
      );
      if (!captain?.email) continue;

      const opponent = side.opponentId
        ? params.store.teams.find((t) => t.id === side.opponentId)
        : null;
      const opponentCollege = opponent
        ? params.store.colleges.find((c) => c.id === opponent.college_id)
        : null;

      const res = await sendTransactionalEmail({
        to: captain.email,
        subject: `[APEX AHMEDABAD '26] Match Scheduled — ${match.match_code} (${game?.name ?? "Esports"})`,
        text: [
          params.headerNote ??
            `Your squad ${team.name} has an upcoming match in ${tournament?.name ?? "APEX AHMEDABAD '26"}.`,
          "",
          `Match Code : ${match.match_code}`,
          `Game       : ${game?.name ?? "Esports"}`,
          `Stage      : ${match.bracket_side.toUpperCase()} — ROUND ${match.round}`,
          `Opponent   : ${
            opponent
              ? `${opponent.name}${opponentCollege ? ` (${opponentCollege.short_code})` : ""}`
              : "Winner / TBD"
          }`,
          `Kickoff    : ${timeLabel}`,
          `Venue      : ${venue}`,
          "",
          `View match details, check in, and unlock lobby credentials after verification:`,
          buildCaptainDashboardUrl(team.id),
        ].join("\n"),
      });

      if (res.delivered) sent += 1;
    }
  }
  return sent;
}

export async function dispatchReleasedRoomCredentials(params: {
  store: SeedDatabaseState;
  matchIds?: string[];
  onlyTeamId?: string;
}): Promise<number> {
  const now = new Date();
  const nowIso = now.toISOString();
  let roomEmailsSent = 0;

  const dueCredentials = params.store.roomCredentials.filter(
    (c) =>
      (!params.matchIds || params.matchIds.includes(c.match_id)) &&
      (!params.onlyTeamId ? !c.credentials_email_sent_at : true) &&
      new Date(c.release_at).getTime() <= now.getTime()
  );

  for (const cred of dueCredentials) {
    const match = params.store.matches.find((m) => m.id === cred.match_id);
    if (!match) continue;

    const assignedTeamIds = [match.team_a_id, match.team_b_id].filter(
      Boolean
    ) as string[];
    if (assignedTeamIds.length === 0) continue;

    if (params.onlyTeamId && !assignedTeamIds.includes(params.onlyTeamId)) {
      continue;
    }

    const roomId = decryptSecret(cred.room_id_enc);
    const password = decryptSecret(cred.password_enc);

    let allAssignedVerified = true;
    const eligibleRecipients: { email: string; team: Team }[] = [];

    for (const tid of assignedTeamIds) {
      const team = params.store.teams.find((t) => t.id === tid);
      const players = params.store.players.filter((p) => p.team_id === tid);
      const verified = isSquadFullyVerifiedForCredentials(team, players);
      if (!verified) {
        allAssignedVerified = false;
        continue;
      }
      if (params.onlyTeamId && tid !== params.onlyTeamId) continue;

      const cap = params.store.profiles.find((p) => p.id === team!.captain_id);
      if (cap?.email && team) {
        eligibleRecipients.push({ email: cap.email, team });
      }
    }

    if (eligibleRecipients.length === 0) continue;

    const results = await Promise.all(
      eligibleRecipients.map(({ email, team }) =>
        sendTransactionalEmail({
          to: email,
          subject: `[APEX AHMEDABAD '26] Match Room Credentials — ${match.match_code}`,
          text: [
            `Your captain email and squad College IDs for ${team.name} are verified, and lobby credentials for ${match.match_code} are now open.`,
            "",
            `Room ID  : ${roomId}`,
            `Password : ${password}`,
            `Kickoff  : ${formatIstDateTime(match.scheduled_at)}`,
            `Venue    : ${match.venue_label ?? "Online / Assigned Lobby"}`,
            "",
            `Dashboard: ${buildCaptainDashboardUrl(team.id)}`,
          ].join("\n"),
        })
      )
    );

    const sentCount = results.filter((r) => r.delivered).length;
    roomEmailsSent += sentCount;

    if (sentCount === eligibleRecipients.length && allAssignedVerified) {
      if (isSupabaseConfigured()) {
        const db = await getSupabaseDbClient();
        await db
          ?.from("room_credentials")
          .update({ credentials_email_sent_at: nowIso })
          .eq("id", cred.id);
      } else {
        mutateLocalStore((draft) => {
          const target = draft.roomCredentials.find((r) => r.id === cred.id);
          if (target) target.credentials_email_sent_at = nowIso;
        });
      }
    }
  }

  return roomEmailsSent;
}
