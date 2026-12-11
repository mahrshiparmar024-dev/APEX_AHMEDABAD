"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertOctagon, CheckCheck, CheckCircle2, KeyRound, Lock, Save } from "lucide-react";
import {
  Button,
  Card,
  Input,
  MatchCard,
  Modal,
  StatusPill,
  Textarea,
  useToast,
} from "@/components/ui";
import type { College, Game, Match, Player, Team } from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

export function StatusClient({
  team,
  college,
  game,
  initialPlayers,
  upcomingMatches,
  teamsMap,
}: {
  team: Team;
  college: College;
  game: Game;
  initialPlayers: Player[];
  upcomingMatches: Match[];
  teamsMap: Record<string, string>;
}) {
  const router = useRouter();
  const { pushToast } = useToast();
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const [saving, setSaving] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [roomData, setRoomData] = useState<
    Record<
      string,
      {
        configured: boolean;
        released?: boolean;
        verificationRequired?: boolean;
        verificationReason?: string;
        releaseAt?: string;
        roomId?: string;
        password?: string;
      }
    >
  >({});
  const [disputeMatchId, setDisputeMatchId] = useState<string | null>(null);
  const [disputeText, setDisputeText] = useState("");
  const [disputeBusy, setDisputeBusy] = useState(false);

  const revealRoom = async (matchId: string) => {
    const res = await fetch(`/api/rooms?matchId=${matchId}`);
    const data = await res.json();
    if (!res.ok) {
      pushToast({ type: "error", title: "Room access error", description: data.error });
      return;
    }
    setRoomData((prev) => ({ ...prev, [matchId]: data }));
  };

  const submitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeMatchId) return;
    setDisputeBusy(true);
    try {
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "raise",
          matchId: disputeMatchId,
          teamId: team.id,
          text: disputeText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Dispute failed", description: data.error });
        return;
      }
      pushToast({ type: "warning", title: "Dispute submitted to tournament desk" });
      setDisputeMatchId(null);
      setDisputeText("");
      router.refresh();
    } finally {
      setDisputeBusy(false);
    }
  };

  const canEdit = team.status === "draft" || team.status === "pending";

  const handleCaptainMatchAction = async (
    matchId: string,
    action: "check_in" | "confirm_result"
  ) => {
    setActionLoadingId(`${matchId}:${action}`);
    try {
      const res = await fetch("/api/matches/captain-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, matchId, teamId: team.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Action failed", description: data.error });
        return;
      }
      pushToast({
        type: "success",
        title:
          action === "check_in"
            ? "Squad checked in"
            : "Match score confirmed",
      });
      router.refresh();
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleSaveRoster = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/register/draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: team.id,
          name: team.name,
          tag: team.tag,
          collegeId: team.college_id,
          gameId: team.game_id,
          draftStep: 4,
          consentAccepted: team.consent_accepted,
          players,
          submitFinal: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({
          type: "error",
          title: "Save failed",
          description: data.error,
        });
        return;
      }
      pushToast({ type: "success", title: "Roster updated" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <p className="label-caps text-[var(--muted)]">
              {college.name} {"//"} {game.name}
            </p>
            <h2 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] mt-1">
              {team.name}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {team.seed && (
              <span className="font-mono-tabular text-[13px] border border-[var(--border)] px-3 py-1 rounded-[var(--radius-sm)]">
                SEED #{String(team.seed).padStart(2, "0")}
              </span>
            )}
            <StatusPill status={team.status} />
          </div>
        </div>

        {(team.reject_reason || team.admin_notes) && (
          <div className="mt-4 p-4 bg-[var(--bg)] border border-[var(--warning)] rounded-[var(--radius-sm)]">
            <p className="label-caps text-[var(--warning)] mb-1">
              COMMITTEE NOTE / REASON
            </p>
            <p className="text-[14px] text-[var(--text)]">
              {team.reject_reason || team.admin_notes}
            </p>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-[14px] text-[var(--muted)]">
          <span>
            {canEdit
              ? "Roster edit window is OPEN until admin approval."
              : "Roster is LOCKED following committee decision."}
          </span>
          <Link
            href={`/teams/${team.id}`}
            className="label-caps text-[var(--accent)] hover:underline"
          >
            View Public Team Profile &rarr;
          </Link>
        </div>

        <div className="mt-4 pt-4 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono-tabular text-[12px]">
          <div className="bg-[var(--bg)] border border-[var(--border)] px-3 py-2 rounded-[var(--radius-sm)]">
            <span className="text-[var(--muted)] block">EMAIL VERIFICATION</span>
            <span
              className={
                team.captain_email_verified
                  ? "text-[var(--accent)]"
                  : "text-[var(--warning)]"
              }
            >
              {team.captain_email_verified ? "VERIFIED (GMAIL / EMAIL)" : "PENDING OTP"}
            </span>
          </div>
          <div className="bg-[var(--bg)] border border-[var(--border)] px-3 py-2 rounded-[var(--radius-sm)]">
            <span className="text-[var(--muted)] block">COLLEGE IDS VERIFIED</span>
            <span
              className={
                players.length > 0 &&
                players.every((p) => Boolean(p.id_doc_url) && p.verified)
                  ? "text-[var(--accent)]"
                  : "text-[var(--warning)]"
              }
            >
              {players.filter((p) => Boolean(p.id_doc_url) && p.verified).length}/
              {players.length} PLAYERS VERIFIED
            </span>
          </div>
          <div className="bg-[var(--bg)] border border-[var(--border)] px-3 py-2 rounded-[var(--radius-sm)]">
            <span className="text-[var(--muted)] block">CREDENTIALS DELIVERY</span>
            <span
              className={
                team.status === "approved" &&
                team.captain_email_verified &&
                players.length > 0 &&
                players.every((p) => Boolean(p.id_doc_url) && p.verified)
                  ? "text-[var(--accent)]"
                  : "text-[var(--muted)]"
              }
            >
              {team.status === "approved" &&
              team.captain_email_verified &&
              players.length > 0 &&
              players.every((p) => Boolean(p.id_doc_url) && p.verified)
                ? "UNLOCKED ON RELEASE + EMAIL"
                : "LOCKED UNTIL VERIFIED"}
            </span>
          </div>
        </div>
      </Card>

      {/* Check-in Reminder & Team Matches */}
      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <h3 className="font-display text-[24px] text-[var(--text)]">
            CHECK-IN & MATCH ASSIGNMENTS
          </h3>
          <span className="font-mono-tabular text-[12px] text-[var(--accent)]">
            OPEN 30 MIN PRIOR TO KICKOFF
          </span>
        </div>

        {upcomingMatches.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {upcomingMatches.map((m) => {
              const isSideA = m.team_a_id === team.id;
              const checkedIn = isSideA
                ? Boolean(m.team_a_checked_in_at)
                : Boolean(m.team_b_checked_in_at);
              const confirmed = isSideA ? m.team_a_confirmed : m.team_b_confirmed;

              return (
                <div key={m.id} className="flex flex-col gap-2">
                  <MatchCard
                    matchCode={m.match_code}
                    roundLabel={`${m.bracket_side.toUpperCase().replace("_", " ")} • R${m.round}`}
                    timeLabel={`${formatIstDateTime(m.scheduled_at)} • ${m.venue_label ?? "TBD"}`}
                    status={m.status}
                    teamAName={m.team_a_id ? teamsMap[m.team_a_id] ?? "TBD" : "TBD"}
                    teamBName={m.team_b_id ? teamsMap[m.team_b_id] ?? "TBD" : "TBD"}
                    scoreA={m.score_a}
                    scoreB={m.score_b}
                    winnerSide={
                      m.winner_id === m.team_a_id
                        ? "a"
                        : m.winner_id === m.team_b_id
                        ? "b"
                        : null
                    }
                  />
                  <div className="flex items-center justify-between text-[12px] font-mono-tabular text-[var(--muted)] px-1">
                    <span>VENUE: {m.venue_label ?? "Assigned Lobby"}</span>
                    <a
                      href={`/api/matches/${m.id}/ics`}
                      className="text-[var(--accent)] hover:underline"
                    >
                      ADD TO CALENDAR (.ICS)
                    </a>
                  </div>
                  {["scheduled", "check_in"].includes(m.status) && (
                    <div className="flex items-center justify-between bg-[var(--bg)] border border-[var(--border)] px-3 py-2 rounded-[var(--radius-sm)]">
                      {checkedIn ? (
                        <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[12px] text-[var(--accent)]">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          CHECKED IN
                        </span>
                      ) : (
                        <>
                          <span className="font-mono-tabular text-[12px] text-[var(--warning)]">
                            CHECK-IN REQUIRED
                          </span>
                          <Button
                            loading={actionLoadingId === `${m.id}:check_in`}
                            onClick={() => handleCaptainMatchAction(m.id, "check_in")}
                            className="h-9 min-h-[36px] px-4 text-[12px]"
                          >
                            Check In Now
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                  {m.status === "awaiting_confirmation" && !confirmed && (
                    <Button
                      variant="secondary"
                      loading={actionLoadingId === `${m.id}:confirm_result`}
                      onClick={() =>
                        handleCaptainMatchAction(m.id, "confirm_result")
                      }
                    >
                      <CheckCheck className="w-4 h-4" aria-hidden="true" />
                      Confirm Reported Score ({m.score_a} - {m.score_b})
                    </Button>
                  )}

                  {/* Room Credentials & Dispute Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg)] border border-[var(--border)] px-3 py-2 rounded-[var(--radius-sm)]">
                    <button
                      type="button"
                      onClick={() => revealRoom(m.id)}
                      className="inline-flex items-center gap-1.5 label-caps text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      <KeyRound className="w-4 h-4" aria-hidden="true" />
                      Check Room Credentials
                    </button>
                    {m.status !== "disputed" && (
                      <button
                        type="button"
                        onClick={() => setDisputeMatchId(m.id)}
                        className="inline-flex items-center gap-1.5 label-caps text-[var(--danger)] hover:underline cursor-pointer"
                      >
                        <AlertOctagon className="w-4 h-4" aria-hidden="true" />
                        Raise Dispute
                      </button>
                    )}
                  </div>

                  {roomData[m.id] && (
                    <div className="p-3 bg-[var(--surface-2)] border border-[var(--accent)] rounded-[var(--radius-sm)] font-mono-tabular text-[12px]">
                      {!roomData[m.id].configured ? (
                        <span className="text-[var(--muted)]">
                          Lobby credentials have not been posted yet.
                        </span>
                      ) : roomData[m.id].verificationRequired ? (
                        <span className="text-[var(--warning)]">
                          {roomData[m.id].verificationReason ??
                            "Credentials unlock after email and College ID verification."}
                        </span>
                      ) : !roomData[m.id].released ? (
                        <span className="text-[var(--warning)]">
                          LOCKED UNTIL {formatIstDateTime(roomData[m.id].releaseAt)}
                        </span>
                      ) : (
                        <div className="flex flex-col gap-1 text-[var(--text)]">
                          <span>ROOM ID: {roomData[m.id].roomId}</span>
                          <span>PASSWORD: {roomData[m.id].password}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-[14px] text-[var(--muted)]">
            No scheduled matches yet. Check back once the tournament bracket is
            generated.
          </p>
        )}
      </Card>

      {/* Roster Edit Window */}
      <Card>
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-4 mb-5">
          <h3 className="font-display text-[24px] text-[var(--text)]">
            SUBMITTED ROSTER ({players.length})
          </h3>
          {!canEdit && (
            <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[12px] text-[var(--muted)]">
              <Lock className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              LOCKED
            </span>
          )}
        </div>

        <form onSubmit={handleSaveRoster} className="flex flex-col gap-4">
          {players.map((p, idx) => (
            <div
              key={p.id}
              className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)]"
            >
              <Input
                label={p.is_captain ? "Captain Name" : `Player ${idx + 1}`}
                disabled={!canEdit}
                value={p.full_name}
                onChange={(e) =>
                  setPlayers((prev) =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, full_name: e.target.value } : x
                    )
                  )
                }
              />
              <Input
                label="In-Game Name"
                disabled={!canEdit}
                value={p.ingame_name}
                onChange={(e) =>
                  setPlayers((prev) =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, ingame_name: e.target.value } : x
                    )
                  )
                }
              />
              <Input
                label="In-Game ID"
                disabled={!canEdit}
                value={p.ingame_id}
                onChange={(e) =>
                  setPlayers((prev) =>
                    prev.map((x, i) =>
                      i === idx ? { ...x, ingame_id: e.target.value } : x
                    )
                  )
                }
              />
            </div>
          ))}

          {canEdit && (
            <div className="pt-2">
              <Button type="submit" loading={saving}>
                <Save className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                Save Roster Changes
              </Button>
            </div>
          )}
        </form>
      </Card>

      <Modal
        open={Boolean(disputeMatchId)}
        onClose={() => setDisputeMatchId(null)}
        title="FILE MATCH DISPUTE"
        subtitle={team.name}
      >
        <form onSubmit={submitDispute} className="flex flex-col gap-4">
          <Textarea
            label="Dispute Reason & Round Evidence"
            required
            placeholder="Describe rule violation, round number, or technical issue..."
            value={disputeText}
            onChange={(e) => setDisputeText(e.target.value)}
          />
          <Button type="submit" variant="danger" loading={disputeBusy} fullWidth>
            Submit Formal Dispute
          </Button>
        </form>
      </Modal>
    </div>
  );
}
