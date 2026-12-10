"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, RotateCcw } from "lucide-react";
import {
  BracketBoard,
  Button,
  Card,
  Input,
  Modal,
  Select,
  Tabs,
  Textarea,
  useToast,
  type BracketMatchNodeData,
} from "@/components/ui";
import type { Match, MatchStatus, Team, Tournament } from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

export function BracketManagerClient({
  tournaments,
  matches,
  teams,
}: {
  tournaments: Tournament[];
  matches: Match[];
  teams: Team[];
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [activeId, setActiveId] = useState(tournaments[0]?.id ?? "");
  const [dragTeamId, setDragTeamId] = useState<string | null>(null);

  const [overrideMatch, setOverrideMatch] = useState<Match | null>(null);
  const [scoreA, setScoreA] = useState("0");
  const [scoreB, setScoreB] = useState("0");
  const [winnerId, setWinnerId] = useState("");
  const [status, setStatus] = useState<MatchStatus>("completed");
  const [reason, setReason] = useState("");

  const [regenOpen, setRegenOpen] = useState(false);
  const [regenReason, setRegenReason] = useState("");
  const [busy, setBusy] = useState(false);

  const activeTournament = tournaments.find((t) => t.id === activeId);
  const tMatches = useMemo(
    () => matches.filter((m) => m.tournament_id === activeId),
    [matches, activeId]
  );
  const teamsMap = useMemo(() => {
    const map: Record<string, Team> = {};
    teams.forEach((t) => {
      map[t.id] = t;
    });
    return map;
  }, [teams]);

  const seededTeams = useMemo(() => {
    if (!activeTournament) return [];
    return teams
      .filter(
        (t) =>
          t.game_id === activeTournament.game_id && t.status === "approved"
      )
      .sort((a, b) => (a.seed ?? 999) - (b.seed ?? 999));
  }, [teams, activeTournament]);

  const hasStarted = tMatches.some(
    (m) =>
      ["live", "awaiting_confirmation", "disputed"].includes(m.status) ||
      (m.status === "completed" && m.team_a_id && m.team_b_id)
  );

  const rounds = useMemo(() => {
    const roundNums = Array.from(new Set(tMatches.map((m) => m.round))).sort(
      (a, b) => a - b
    );
    return roundNums.map((r) => ({
      round: r,
      title: `ROUND ${String(r).padStart(2, "0")}`,
      matches: tMatches
        .filter((m) => m.round === r)
        .sort((a, b) => a.position - b.position)
        .map<BracketMatchNodeData>((m) => ({
          id: m.id,
          matchCode: m.match_code,
          round: m.round,
          position: m.position,
          teamAName: m.team_a_id ? teamsMap[m.team_a_id]?.name ?? "TBD" : "TBD",
          teamBName: m.team_b_id ? teamsMap[m.team_b_id]?.name ?? "TBD" : "TBD",
          scoreA: m.score_a,
          scoreB: m.score_b,
          winnerSide:
            m.winner_id && m.winner_id === m.team_a_id
              ? "a"
              : m.winner_id && m.winner_id === m.team_b_id
              ? "b"
              : null,
          status: m.status,
          timeLabel: formatIstDateTime(m.scheduled_at),
        })),
    }));
  }, [tMatches, teamsMap]);

  const handleSwapSeeds = async (teamAId: string, teamBId: string) => {
    if (teamAId === teamBId) return;
    const res = await fetch("/api/admin/brackets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "swap_seeds",
        tournamentId: activeId,
        teamAId,
        teamBId,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      pushToast({ type: "error", title: "Swap blocked", description: data.error });
      return;
    }
    pushToast({ type: "success", title: "Seeds swapped in Round 1" });
    router.refresh();
  };

  const openOverride = (node: BracketMatchNodeData) => {
    const found = tMatches.find((m) => m.id === node.id);
    if (!found) return;
    setOverrideMatch(found);
    setScoreA(String(found.score_a));
    setScoreB(String(found.score_b));
    setWinnerId(found.winner_id ?? "");
    setStatus(found.status);
    setReason("");
  };

  const submitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overrideMatch) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/brackets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "override_match",
          matchId: overrideMatch.id,
          winnerId: winnerId || null,
          scoreA: Number(scoreA),
          scoreB: Number(scoreB),
          status,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Override failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: "Match overridden & logged" });
      setOverrideMatch(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const submitRegen = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/brackets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "regenerate",
          tournamentId: activeId,
          reason: regenReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Regenerate failed", description: data.error });
        return;
      }
      pushToast({
        type: "warning",
        title: "Bracket regenerated",
        description: `${data.matchCount} matches rebuilt cleanly.`,
      });
      setRegenOpen(false);
      setRegenReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Tabs
        ariaLabel="Tournament brackets"
        activeId={activeId}
        onChange={setActiveId}
        items={tournaments.map((t) => ({ id: t.id, label: t.name }))}
      />

      {/* Drag-to-reseed bar (Pre-start only) */}
      <Card className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div>
            <p className="label-caps text-[var(--accent)]">
              DRAG-TO-RESEED {hasStarted ? "(LOCKED — MATCHES STARTED)" : "(PRE-START)"}
            </p>
            <p className="text-[13px] text-[var(--muted)]">
              Drag any seed tile onto another to swap Round 1 bracket slots before
              kickoff, or click any match card to apply a manual override.
            </p>
          </div>
          <Button variant="danger" onClick={() => setRegenOpen(true)}>
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Regenerate Bracket
          </Button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
          {seededTeams.map((t, idx) => (
            <div
              key={t.id}
              draggable={!hasStarted}
              onDragStart={() => setDragTeamId(t.id)}
              onDragOver={(e) => {
                if (!hasStarted) e.preventDefault();
              }}
              onDrop={() => {
                if (!hasStarted && dragTeamId) {
                  handleSwapSeeds(dragTeamId, t.id);
                  setDragTeamId(null);
                }
              }}
              className={`bg-[var(--bg)] border rounded-[var(--radius-sm)] p-2.5 flex items-center justify-between gap-2 ${
                hasStarted
                  ? "border-[var(--border)] opacity-75"
                  : "border-[var(--border)] hover:border-[var(--accent)] cursor-grab"
              }`}
            >
              <div className="min-w-0">
                <span className="font-mono-tabular text-[11px] text-[var(--accent)] block">
                  SEED #{String(t.seed ?? idx + 1).padStart(2, "0")}
                </span>
                <span className="font-display text-[17px] text-[var(--text)] truncate block">
                  {t.name}
                </span>
              </div>
              {!hasStarted && (
                <ArrowLeftRight
                  className="w-3.5 h-3.5 text-[var(--muted)] shrink-0"
                  aria-hidden="true"
                />
              )}
            </div>
          ))}
        </div>
      </Card>

      <BracketBoard rounds={rounds} onSelectMatch={openOverride} />

      {/* Manual Match Override Modal */}
      <Modal
        open={Boolean(overrideMatch)}
        onClose={() => setOverrideMatch(null)}
        title={`OVERRIDE ${overrideMatch?.match_code ?? ""}`}
        subtitle="AUDITED BRACKET INTERVENTION"
      >
        {overrideMatch && (
          <form onSubmit={submitOverride} className="flex flex-col gap-4">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label={teamsMap[overrideMatch.team_a_id ?? ""]?.name ?? "Team A"}
                type="number"
                value={scoreA}
                onChange={(e) => setScoreA(e.target.value)}
              />
              <Input
                label={teamsMap[overrideMatch.team_b_id ?? ""]?.name ?? "Team B"}
                type="number"
                value={scoreB}
                onChange={(e) => setScoreB(e.target.value)}
              />
            </div>

            <Select
              label="Advancing Winner"
              value={winnerId}
              onChange={(e) => setWinnerId(e.target.value)}
              placeholder="No Winner / Clear"
              options={[
                ...(overrideMatch.team_a_id
                  ? [
                      {
                        value: overrideMatch.team_a_id,
                        label: teamsMap[overrideMatch.team_a_id]?.name ?? "Team A",
                      },
                    ]
                  : []),
                ...(overrideMatch.team_b_id
                  ? [
                      {
                        value: overrideMatch.team_b_id,
                        label: teamsMap[overrideMatch.team_b_id]?.name ?? "Team B",
                      },
                    ]
                  : []),
              ]}
            />

            <Select
              label="Match Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as MatchStatus)}
              options={[
                { value: "scheduled", label: "SCHEDULED" },
                { value: "check_in", label: "CHECK_IN" },
                { value: "live", label: "LIVE" },
                { value: "completed", label: "COMPLETED" },
                { value: "forfeit", label: "FORFEIT" },
                { value: "disputed", label: "DISPUTED" },
              ]}
            />

            <Textarea
              label="Override Reason"
              required
              placeholder="Explain why the bracket result is being manually overridden..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />

            <Button type="submit" loading={busy} fullWidth>
              Apply Override & Advance Bracket
            </Button>
          </form>
        )}
      </Modal>

      {/* Destructive Regenerate Modal */}
      <Modal
        open={regenOpen}
        onClose={() => setRegenOpen(false)}
        title="REGENERATE BRACKET"
        subtitle="DESTRUCTIVE ACTION WARNING"
      >
        <form onSubmit={submitRegen} className="flex flex-col gap-4">
          <p className="text-[14px] text-[var(--danger)]">
            Regenerating wipes all existing matches, scores, and check-ins for{" "}
            <strong>{activeTournament?.name}</strong> and rebuilds pairings from
            current seeds.
          </p>
          <Textarea
            label="Audit Reason"
            required
            placeholder="e.g. Late withdrawal required 8-team re-seed"
            value={regenReason}
            onChange={(e) => setRegenReason(e.target.value)}
          />
          <Button type="submit" variant="danger" loading={busy} fullWidth>
            Wipe & Regenerate Matches
          </Button>
        </form>
      </Modal>
    </div>
  );
}
