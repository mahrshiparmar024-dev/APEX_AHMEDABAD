import { icsEscape } from "@/lib/security/export";
import { NextRequest, NextResponse } from "next/server";
import { loadDatabaseState } from "@/lib/data/repository";

function toIcsUtc(iso: string): string {
  const d = new Date(iso);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = await loadDatabaseState();
  const match = store.matches.find((m) => m.id === id);
  if (!match || !match.scheduled_at || !store.tournaments.some((t) => t.id === match.tournament_id && t.status !== "draft")) {
    return NextResponse.json({ error: "Match schedule not found." }, { status: 404 });
  }

  const teamA = store.teams.find((t) => t.id === match.team_a_id)?.name ?? "TBD";
  const teamB = store.teams.find((t) => t.id === match.team_b_id)?.name ?? "TBD";
  const tournament = store.tournaments.find((t) => t.id === match.tournament_id);
  const start = new Date(match.scheduled_at);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//APEX AHMEDABAD//TOURNAMENT//EN",
    "BEGIN:VEVENT",
    `UID:${match.id}@apexahmedabad.in`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(start.toISOString())}`,
    `DTEND:${toIcsUtc(end.toISOString())}`,
    `SUMMARY:${icsEscape(match.match_code)}: ${icsEscape(teamA)} vs ${icsEscape(teamB)}`,
    `DESCRIPTION:${icsEscape(tournament?.name ?? store.settings.name)} — Round ${match.round}`,
    `LOCATION:${icsEscape(match.venue_label ?? store.settings.venue)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${match.id}.ics"`,
    },
  });
}
