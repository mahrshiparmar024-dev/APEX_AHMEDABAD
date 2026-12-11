"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, RefreshCw } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Modal,
  StatusPill,
  Textarea,
  useToast,
} from "@/components/ui";
import type { College, Game, Player, Team } from "@/types/database";

export interface TeamWithRoster {
  team: Team;
  college: College;
  game: Game;
  players: Player[];
}

export function TeamsManager({ items }: { items: TeamWithRoster[] }) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [replaceTarget, setReplaceTarget] = useState<{
    team: Team;
    player: Player;
  } | null>(null);
  const [dqTarget, setDqTarget] = useState<Team | null>(null);

  const [fullName, setFullName] = useState("");
  const [ign, setIgn] = useState("");
  const [igId, setIgId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const openReplace = (team: Team, player: Player) => {
    setReplaceTarget({ team, player });
    setFullName(player.full_name);
    setIgn(player.ingame_name);
    setIgId(player.ingame_id);
    setPhone(player.phone);
    setEmail(player.email);
    setReason("");
  };

  const submitReplace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "replace_player",
          teamId: replaceTarget.team.id,
          playerId: replaceTarget.player.id,
          full_name: fullName,
          ingame_name: ign,
          ingame_id: igId,
          phone,
          email,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Replace failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: "Player replaced & logged" });
      setReplaceTarget(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const submitDq = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dqTarget) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "disqualify_team",
          teamId: dqTarget.id,
          reason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "DQ failed", description: data.error });
        return;
      }
      pushToast({
        type: "warning",
        title: `${dqTarget.name} disqualified`,
        description: "Active bracket matches auto-forfeited and logged.",
      });
      setDqTarget(null);
      setReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {items.map(({ team, college, game, players }) => (
        <Card key={team.id} className="flex flex-col gap-4">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <p className="label-caps text-[var(--muted)]">
                {college.short_code} {"//"} {game.name}
              </p>
              <h2 className="font-display text-[26px] text-[var(--text)] mt-1">
                {team.name}
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <StatusPill status={team.status} />
              {team.status !== "disqualified" && (
                <Button
                  variant="danger"
                  onClick={() => {
                    setDqTarget(team);
                    setReason("");
                  }}
                  className="h-9 min-h-[36px] px-3 text-[12px]"
                >
                  <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                  DQ
                </Button>
              )}
            </div>
          </div>

          <ul className="divide-y divide-[var(--border)]">
            {players.map((p) => (
              <li
                key={p.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-[14px]"
              >
                <div>
                  <span className="font-medium text-[var(--text)]">
                    {p.full_name}
                  </span>
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)] ml-2">
                    {p.ingame_name} ({p.ingame_id})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => openReplace(team, p)}
                  className="inline-flex items-center gap-1 label-caps text-[var(--accent)] hover:underline cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Replace
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {/* Replace Player Modal */}
      <Modal
        open={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title="REPLACE PLAYER (LOGGED)"
        subtitle={replaceTarget?.team.name}
      >
        <form onSubmit={submitReplace} className="flex flex-col gap-4">
          <Input
            label="Full Name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <Input
            label="In-Game Name"
            required
            value={ign}
            onChange={(e) => setIgn(e.target.value)}
          />
          <Input
            label="In-Game ID"
            required
            value={igId}
            onChange={(e) => setIgId(e.target.value)}
          />
          <Input
            label="Phone"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Input
            label="Email / Gmail"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Textarea
            label="Audit Reason"
            required
            placeholder="e.g. Medical substitution verified via college dean note"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" loading={busy} fullWidth>
            Confirm Replacement
          </Button>
        </form>
      </Modal>

      {/* Disqualify Modal */}
      <Modal
        open={Boolean(dqTarget)}
        onClose={() => setDqTarget(null)}
        title={`DISQUALIFY ${dqTarget?.name ?? ""}`}
        subtitle="BRACKET AUTO-UPDATE & AUDIT LOG"
      >
        <form onSubmit={submitDq} className="flex flex-col gap-4">
          <p className="text-[14px] text-[var(--danger)]">
            Disqualifying this squad immediately forfeits any scheduled or live
            matches and advances opponents in the bracket.
          </p>
          <Textarea
            label="Disqualification Reason"
            required
            placeholder="Provide rule reference and evidence summary..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button type="submit" variant="danger" loading={busy} fullWidth>
            Confirm Disqualification
          </Button>
        </form>
      </Modal>
    </div>
  );
}
