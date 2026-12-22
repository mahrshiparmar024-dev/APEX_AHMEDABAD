"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, RotateCcw, Zap } from "lucide-react";
import {
  Button,
  Card,
  Modal,
  StatusPill,
  Textarea,
  useToast,
} from "@/components/ui";
import type { Match } from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

function formatCutoffDelta(scheduledAt: string | null, now: number): string {
  if (!scheduledAt) return "NO TIME SET";
  const diff = new Date(scheduledAt).getTime() - now;
  if (diff <= 0) return "CUTOFF PASSED";
  const mins = Math.floor(diff / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")} LEFT`;
}

export function CheckInManagerClient({
  matches,
  teamsMap,
  initialNow,
}: {
  matches: Match[];
  teamsMap: Record<string, string>;
  initialNow: number;
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [now, setNow] = useState(initialNow);
  const [undoTarget, setUndoTarget] = useState<Match | null>(null);
  const [undoReason, setUndoReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const callCheckIn = async (payload: Record<string, unknown>, okTitle: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Action failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: okTitle });
      setUndoTarget(null);
      setUndoReason("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[var(--surface)] border border-[var(--border)] p-4 rounded-[var(--radius-sm)]">
        <div className="flex items-center gap-2 text-[14px] text-[var(--text)]">
          <Clock className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          <span>
            Matches past their kickoff cutoff with missing check-ins are
            auto-forfeited.
          </span>
        </div>
        <Button
          variant="secondary"
          loading={busy}
          onClick={() =>
            callCheckIn({ action: "run_cutoffs" }, "Processed check-in cutoffs")
          }
        >
          <Zap className="w-4 h-4" aria-hidden="true" />
          Run Auto-Forfeit Cutoffs Now
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {matches.map((m) => {
          const teamA = m.team_a_id ? teamsMap[m.team_a_id] ?? "TBD" : "TBD";
          const teamB = m.team_b_id ? teamsMap[m.team_b_id] ?? "TBD" : "TBD";

          return (
            <Card key={m.id} className="flex flex-col gap-4">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div>
                  <span className="font-mono-tabular text-[13px] text-[var(--accent)]">
                    {m.match_code}
                  </span>
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)] ml-3">
                    {formatIstDateTime(m.scheduled_at)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tabular text-[12px] text-[var(--warning)]">
                    {formatCutoffDelta(m.scheduled_at, now)}
                  </span>
                  <StatusPill status={m.status} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] flex flex-col gap-2">
                  <span className="font-display text-[20px] text-[var(--text)] truncate">
                    {teamA}
                  </span>
                  {m.team_a_checked_in_at ? (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-[12px] text-[var(--accent)]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      CHECKED IN
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={!m.team_a_id || m.status === "forfeit"}
                      onClick={() =>
                        callCheckIn(
                          { action: "manual_checkin", matchId: m.id, side: "a" },
                          `${teamA} checked in`
                        )
                      }
                      className="h-9 min-h-[36px] text-[12px]"
                    >
                      Mark Team A Checked In
                    </Button>
                  )}
                </div>

                <div className="p-3 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] flex flex-col gap-2">
                  <span className="font-display text-[20px] text-[var(--text)] truncate">
                    {teamB}
                  </span>
                  {m.team_b_checked_in_at ? (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-[12px] text-[var(--accent)]">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      CHECKED IN
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={!m.team_b_id || m.status === "forfeit"}
                      onClick={() =>
                        callCheckIn(
                          { action: "manual_checkin", matchId: m.id, side: "b" },
                          `${teamB} checked in`
                        )
                      }
                      className="h-9 min-h-[36px] text-[12px]"
                    >
                      Mark Team B Checked In
                    </Button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                {m.status === "scheduled" && (
                  <Button
                    variant="secondary"
                    onClick={() =>
                      callCheckIn(
                        { action: "open_window", matchId: m.id },
                        `Opened check-in for ${m.match_code}`
                      )
                    }
                  >
                    Open Check-In Window
                  </Button>
                )}
                {m.status === "forfeit" && (
                  <Button
                    variant="danger"
                    onClick={() => setUndoTarget(m)}
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    Undo Forfeit (With Reason)
                  </Button>
                )}
                {m.override_reason && (
                  <span className="text-[12px] font-mono-tabular text-[var(--muted)]">
                    {m.override_reason}
                  </span>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={Boolean(undoTarget)}
        onClose={() => setUndoTarget(null)}
        title={`UNDO FORFEIT: ${undoTarget?.match_code ?? ""}`}
        subtitle="AUDITED CHECK-IN RESTORATION"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (undoTarget) {
              callCheckIn(
                { action: "undo_forfeit", matchId: undoTarget.id, reason: undoReason },
                "Forfeit undone & match restored to check-in"
              );
            }
          }}
          className="flex flex-col gap-4"
        >
          <Textarea
            label="Reason for Undoing Forfeit"
            required
            placeholder="e.g. Verified server outage delayed captain login"
            value={undoReason}
            onChange={(e) => setUndoReason(e.target.value)}
          />
          <Button type="submit" loading={busy} fullWidth>
            Restore Match to Check-In
          </Button>
        </form>
      </Modal>
    </div>
  );
}
