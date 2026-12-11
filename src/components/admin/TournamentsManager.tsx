"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { GitBranch, Plus } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  StatusPill,
  useToast,
} from "@/components/ui";
import type {
  Game,
  SeedingMethod,
  Tournament,
  TournamentFormat,
} from "@/types/database";

interface PreviewMatch {
  match_code: string;
  bracket_side: string;
  round: number;
  position: number;
  teamA: string;
  teamB: string;
  status: string;
}

export function TournamentsManager({
  tournaments,
  games,
  approvedCountsByGame,
}: {
  tournaments: Tournament[];
  games: Game[];
  approvedCountsByGame: Record<string, number>;
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [name, setName] = useState("");
  const [gameId, setGameId] = useState(games[0]?.id ?? "");
  const [format, setFormat] = useState<TournamentFormat>("single_elimination");
  const [bestOf, setBestOf] = useState<"1" | "3" | "5">("3");
  const [teamCap, setTeamCap] = useState("16");
  const [seedingMethod, setSeedingMethod] =
    useState<SeedingMethod>("registration_time");
  const [checkinMinutes, setCheckinMinutes] = useState("30");
  const [startsAt, setStartsAt] = useState("2027-01-15T10:00");
  const [creating, setCreating] = useState(false);

  const [previewTarget, setPreviewTarget] = useState<Tournament | null>(null);
  const [previewMatches, setPreviewMatches] = useState<PreviewMatch[]>([]);
  const [previewSeeds, setPreviewSeeds] = useState<
    Array<{ id: string; name: string; seed: number }>
  >([]);
  const [generating, setGenerating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          gameId,
          name,
          format,
          bestOf: Number(bestOf),
          teamCap: Number(teamCap),
          seedingMethod,
          checkinMinutes: Number(checkinMinutes),
          startsAt: startsAt ? new Date(`${startsAt}:00+05:30`).toISOString() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Create failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: "Tournament created" });
      setName("");
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const openBracketPreview = async (t: Tournament) => {
    const res = await fetch("/api/admin/tournaments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview_bracket", tournamentId: t.id }),
    });
    const data = await res.json();
    if (!res.ok) {
      pushToast({ type: "error", title: "Preview failed", description: data.error });
      return;
    }
    setPreviewSeeds(data.seededTeams);
    setPreviewMatches(data.previewMatches);
    setPreviewTarget(t);
  };

  const confirmGenerate = async () => {
    if (!previewTarget) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_bracket",
          tournamentId: previewTarget.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Generation failed", description: data.error });
        return;
      }
      pushToast({
        type: "success",
        title: `Generated ${data.matchCount} bracket matches`,
      });
      setPreviewTarget(null);
      router.refresh();
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <Card className="xl:col-span-5">
        <p className="label-caps text-[var(--accent)] mb-1">NEW BRACKET</p>
        <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)] mb-5">
          CREATE TOURNAMENT
        </h2>
        <form onSubmit={handleCreate} className="flex flex-col gap-4">
          <Input
            label="Tournament Name"
            required
            placeholder="e.g. BGMI LAN CIRCUIT"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Select
            label="Game Title"
            value={gameId}
            onChange={(e) => setGameId(e.target.value)}
            options={games.map((g) => ({ value: g.id, label: g.name }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Format"
              value={format}
              onChange={(e) => setFormat(e.target.value as TournamentFormat)}
              options={[
                { value: "single_elimination", label: "Single Elimination" },
                { value: "double_elimination", label: "Double Elimination" },
                { value: "round_robin", label: "Round Robin" },
              ]}
            />
            <Select
              label="Best Of"
              value={bestOf}
              onChange={(e) => setBestOf(e.target.value as "1" | "3" | "5")}
              options={[
                { value: "1", label: "Best of 1" },
                { value: "3", label: "Best of 3" },
                { value: "5", label: "Best of 5" },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Team Cap"
              type="number"
              min={2}
              value={teamCap}
              onChange={(e) => setTeamCap(e.target.value)}
            />
            <Input
              label="Check-In (Min)"
              type="number"
              min={5}
              value={checkinMinutes}
              onChange={(e) => setCheckinMinutes(e.target.value)}
            />
            <Select
              label="Seeding"
              value={seedingMethod}
              onChange={(e) => setSeedingMethod(e.target.value as SeedingMethod)}
              options={[
                { value: "registration_time", label: "Reg Time" },
                { value: "manual", label: "Manual" },
                { value: "random", label: "Random" },
              ]}
            />
          </div>
          <Input
            label="Start Date & Time (IST)"
            type="datetime-local"
            value={startsAt}
            onChange={(e) => setStartsAt(e.target.value)}
          />
          <Button type="submit" loading={creating} fullWidth>
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create Tournament
          </Button>
        </form>
      </Card>

      <div className="xl:col-span-7 flex flex-col gap-4">
        {tournaments.map((t) => {
          const game = games.find((g) => g.id === t.game_id);
          const approvedCount = approvedCountsByGame[t.game_id] ?? 0;
          return (
            <Card key={t.id} className="flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
                <div>
                  <p className="label-caps text-[var(--muted)]">
                    {game?.name} {"//"} {t.format.replace("_", " ").toUpperCase()}
                  </p>
                  <h2 className="font-display text-[28px] text-[var(--text)] mt-1">
                    {t.name}
                  </h2>
                </div>
                <StatusPill
                  status={t.status === "active" ? "live" : "scheduled"}
                  label={t.status.toUpperCase()}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-tabular text-[13px]">
                <div>
                  <span className="label-caps text-[var(--muted)] block">BEST OF</span>
                  <span>BO{t.best_of}</span>
                </div>
                <div>
                  <span className="label-caps text-[var(--muted)] block">APPROVED</span>
                  <span>
                    {approvedCount} / {t.team_cap}
                  </span>
                </div>
                <div>
                  <span className="label-caps text-[var(--muted)] block">SEEDING</span>
                  <span className="uppercase">{t.seeding_method.replace("_", " ")}</span>
                </div>
                <div>
                  <span className="label-caps text-[var(--muted)] block">CHECK-IN</span>
                  <span>{t.checkin_minutes} MIN</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[var(--border)]">
                <Button
                  variant="secondary"
                  onClick={() => openBracketPreview(t)}
                >
                  <GitBranch className="w-4 h-4" aria-hidden="true" />
                  Generate Bracket (Preview)
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Bracket Preview & Confirm Modal */}
      <Modal
        open={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        title={`PREVIEW BRACKET: ${previewTarget?.name ?? ""}`}
        subtitle="CONFIRM SEEDING & ROUND 1 PAIRINGS"
        maxWidthClass="max-w-[720px]"
      >
        <div className="flex flex-col gap-5">
          <div>
            <p className="label-caps text-[var(--muted)] mb-2">
              SEEDED PARTICIPANTS ({previewSeeds.length})
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {previewSeeds.map((s) => (
                <div
                  key={s.id}
                  className="bg-[var(--bg)] border border-[var(--border)] p-2 rounded-[var(--radius-sm)] text-[12px] font-mono-tabular"
                >
                  <span className="text-[var(--accent)] mr-1">
                    #{String(s.seed).padStart(2, "0")}
                  </span>
                  <span className="truncate">{s.name}</span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="label-caps text-[var(--muted)] mb-2">
              GENERATED MATCHES ({previewMatches.length})
            </p>
            <div className="border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--bg)] max-h-64 overflow-y-auto">
              {previewMatches.map((m) => (
                <div
                  key={m.match_code}
                  className="px-3 py-2 flex items-center justify-between gap-3 text-[13px] font-mono-tabular"
                >
                  <span className="text-[var(--muted)]">{m.match_code}</span>
                  <span className="text-[var(--text)]">
                    {m.teamA} <span className="text-[var(--muted)]">VS</span>{" "}
                    {m.teamB}
                  </span>
                  <span className="text-[var(--accent)] uppercase">{m.status}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[var(--border)]">
            <Button variant="secondary" onClick={() => setPreviewTarget(null)}>
              Cancel
            </Button>
            <Button onClick={confirmGenerate} loading={generating}>
              Confirm & Publish Bracket
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
