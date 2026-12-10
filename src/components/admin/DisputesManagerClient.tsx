"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Scale } from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  Input,
  Modal,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from "@/components/ui";
import type { Dispute, Match, UserRole } from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

export interface DisputeWithMatch {
  dispute: Dispute;
  match: Match;
  raisedByTeamName: string;
  teamAName: string;
  teamBName: string;
}

export function DisputesManagerClient({
  items,
  role,
}: {
  items: DisputeWithMatch[];
  role: UserRole;
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [resolving, setResolving] = useState<DisputeWithMatch | null>(null);
  const [resolution, setResolution] = useState<
    "upheld" | "overridden" | "replay_ordered"
  >("upheld");
  const [notes, setNotes] = useState("");
  const [scoreA, setScoreA] = useState("0");
  const [scoreB, setScoreB] = useState("0");
  const [winnerId, setWinnerId] = useState("");
  const [busy, setBusy] = useState(false);

  const openResolve = (item: DisputeWithMatch) => {
    setResolving(item);
    setResolution("upheld");
    setNotes("");
    setScoreA(String(item.match.score_a));
    setScoreB(String(item.match.score_b));
    setWinnerId(item.match.winner_id ?? "");
  };

  const submitResolve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    setBusy(true);
    try {
      const res = await fetch("/api/disputes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "resolve",
          disputeId: resolving.dispute.id,
          resolution,
          resolutionNotes: notes,
          scoreA: Number(scoreA),
          scoreB: Number(scoreB),
          winnerId: winnerId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Resolution failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: "Dispute resolved & logged" });
      setResolving(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  if (items.length === 0) {
    return <EmptyState message="No match disputes in your queue." />;
  }

  return (
    <div className="flex flex-col gap-4">
      {items.map((item) => (
        <Card key={item.dispute.id} className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div>
              <span className="font-mono-tabular text-[13px] text-[var(--accent)]">
                {item.match.match_code}
              </span>
              <span className="font-mono-tabular text-[12px] text-[var(--muted)] ml-3">
                {formatIstDateTime(item.dispute.created_at)}
              </span>
              <h2 className="font-display text-[26px] text-[var(--text)] mt-1">
                {item.teamAName} vs {item.teamBName}
              </h2>
            </div>
            <StatusPill status={item.dispute.status} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)]">
              <p className="label-caps text-[var(--danger)] mb-1">
                CLAIM BY {item.raisedByTeamName}
              </p>
              <p className="text-[14px] text-[var(--text)]">
                {item.dispute.reason}
              </p>
            </div>
            <div className="p-4 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)]">
              <p className="label-caps text-[var(--info)] mb-1">
                OPPONENT COUNTER-STATEMENT
              </p>
              <p className="text-[14px] text-[var(--text)]">
                {item.dispute.counter_claim ?? "No counter-statement submitted yet."}
              </p>
            </div>
          </div>

          {item.dispute.resolution_notes && (
            <div className="p-4 bg-[var(--surface-2)] border border-[var(--accent)] rounded-[var(--radius-sm)]">
              <p className="label-caps text-[var(--accent)] mb-1">
                OFFICIAL RESOLUTION ({item.dispute.status.toUpperCase()})
              </p>
              <p className="text-[14px] text-[var(--text)]">
                {item.dispute.resolution_notes}
              </p>
            </div>
          )}

          {role === "super_admin" && item.dispute.status === "open" && (
            <div className="flex justify-end pt-2 border-t border-[var(--border)]">
              <Button onClick={() => openResolve(item)}>
                <Scale className="w-4 h-4" aria-hidden="true" />
                Adjudicate Dispute
              </Button>
            </div>
          )}
        </Card>
      ))}

      <Modal
        open={Boolean(resolving)}
        onClose={() => setResolving(null)}
        title={`RESOLVE DISPUTE: ${resolving?.match.match_code ?? ""}`}
        subtitle="VISIBLE TO BOTH CAPTAINS & AUDIT LOG"
      >
        {resolving && (
          <form onSubmit={submitResolve} className="flex flex-col gap-4">
            <Select
              label="Ruling"
              value={resolution}
              onChange={(e) =>
                setResolution(
                  e.target.value as "upheld" | "overridden" | "replay_ordered"
                )
              }
              options={[
                { value: "upheld", label: "Uphold Posted Result" },
                { value: "overridden", label: "Override Match Score / Winner" },
                { value: "replay_ordered", label: "Order Match Replay" },
              ]}
            />

            {resolution === "overridden" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label={resolving.teamAName}
                    type="number"
                    value={scoreA}
                    onChange={(e) => setScoreA(e.target.value)}
                  />
                  <Input
                    label={resolving.teamBName}
                    type="number"
                    value={scoreB}
                    onChange={(e) => setScoreB(e.target.value)}
                  />
                </div>
                <Select
                  label="New Winner"
                  value={winnerId}
                  onChange={(e) => setWinnerId(e.target.value)}
                  options={[
                    ...(resolving.match.team_a_id
                      ? [
                          {
                            value: resolving.match.team_a_id,
                            label: resolving.teamAName,
                          },
                        ]
                      : []),
                    ...(resolving.match.team_b_id
                      ? [
                          {
                            value: resolving.match.team_b_id,
                            label: resolving.teamBName,
                          },
                        ]
                      : []),
                  ]}
                />
              </>
            )}

            <Textarea
              label="Resolution Ruling & Reason"
              required
              placeholder="Explain ruling clearly; visible to both team captains..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <Button type="submit" loading={busy} fullWidth>
              Publish Ruling & Update Bracket
            </Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
