"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Calendar, List } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Modal,
  Select,
  StatusPill,
  useToast,
} from "@/components/ui";
import type { Match, Profile, Team } from "@/types/database";
import { formatIstDate, formatIstDateTime } from "@/lib/utils/time";

function toIstInputValue(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  // Shift to +05:30 for datetime-local display
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 16);
}

export function ScheduleManagerClient({
  matches,
  teams,
  referees,
}: {
  matches: Match[];
  teams: Team[];
  referees: Profile[];
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [view, setView] = useState<"list" | "calendar">("list");
  const [editing, setEditing] = useState<Match | null>(null);
  const [scheduledIst, setScheduledIst] = useState("");
  const [venue, setVenue] = useState("");
  const [refereeId, setRefereeId] = useState("");
  const [conflicts, setConflicts] = useState<
    Array<{ type: string; conflictingMatchCode: string; detail: string }>
  >([]);
  const [busy, setBusy] = useState(false);

  const teamsMap = useMemo(() => {
    const m: Record<string, string> = {};
    teams.forEach((t) => {
      m[t.id] = t.name;
    });
    return m;
  }, [teams]);

  const refMap = useMemo(() => {
    const m: Record<string, string> = {};
    referees.forEach((r) => {
      m[r.id] = r.full_name ?? r.email;
    });
    return m;
  }, [referees]);

  const openEdit = (m: Match) => {
    setEditing(m);
    setScheduledIst(toIstInputValue(m.scheduled_at));
    setVenue(m.venue_label ?? "");
    setRefereeId(m.referee_id ?? "");
    setConflicts([]);
  };

  const saveSchedule = async (force: boolean) => {
    if (!editing) return;
    setBusy(true);
    try {
      const scheduledAt = scheduledIst
        ? new Date(`${scheduledIst}:00+05:30`).toISOString()
        : null;
      const res = await fetch("/api/admin/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: editing.id,
          scheduledAt,
          venueLabel: venue,
          refereeId: refereeId || null,
          force,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setConflicts(data.conflicts ?? []);
        pushToast({
          type: "warning",
          title: "Schedule conflict detected",
          description: data.error,
        });
        return;
      }
      if (!res.ok) {
        pushToast({ type: "error", title: "Save failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: "Match slot saved" });
      setEditing(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const groupedByDay = useMemo(() => {
    const map = new Map<string, Match[]>();
    for (const m of matches) {
      const day = m.scheduled_at ? formatIstDate(m.scheduled_at) : "UNSCHEDULED";
      const list = map.get(day) ?? [];
      list.push(m);
      map.set(day, list);
    }
    return Array.from(map.entries());
  }, [matches]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-end gap-2">
        <Button
          variant={view === "list" ? "primary" : "secondary"}
          onClick={() => setView("list")}
        >
          <List className="w-4 h-4" aria-hidden="true" />
          List View
        </Button>
        <Button
          variant={view === "calendar" ? "primary" : "secondary"}
          onClick={() => setView("calendar")}
        >
          <Calendar className="w-4 h-4" aria-hidden="true" />
          Calendar Days
        </Button>
      </div>

      {view === "list" ? (
        <div className="border border-[var(--border)] bg-[var(--surface)] rounded-[var(--radius-sm)] divide-y divide-[var(--border)]">
          {matches.map((m) => (
            <div
              key={m.id}
              className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-[13px] text-[var(--accent)]">
                    {m.match_code}
                  </span>
                  <StatusPill status={m.status} />
                </div>
                <p className="font-display text-[22px] text-[var(--text)]">
                  {m.team_a_id ? teamsMap[m.team_a_id] ?? "TBD" : "TBD"} VS{" "}
                  {m.team_b_id ? teamsMap[m.team_b_id] ?? "TBD" : "TBD"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[13px] font-mono-tabular text-[var(--muted)]">
                <span>{formatIstDateTime(m.scheduled_at)}</span>
                <span>{m.venue_label ?? "TBD VENUE"}</span>
                <span>
                  REF: {m.referee_id ? refMap[m.referee_id] ?? "ASSIGNED" : "NONE"}
                </span>
                <Button variant="secondary" onClick={() => openEdit(m)}>
                  Assign Slot
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {groupedByDay.map(([day, dayMatches]) => (
            <Card key={day} className="flex flex-col gap-3">
              <div className="border-b border-[var(--border)] pb-2 flex items-center justify-between">
                <h2 className="font-display text-[24px] text-[var(--accent)]">
                  {day}
                </h2>
                <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                  {dayMatches.length} MATCHES
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {dayMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openEdit(m)}
                    className="text-left p-3 bg-[var(--bg)] border border-[var(--border)] hover:border-[var(--text)] rounded-[var(--radius-sm)] cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-[12px] font-mono-tabular mb-1">
                      <span className="text-[var(--accent)]">{m.match_code}</span>
                      <span className="text-[var(--muted)]">
                        {formatIstDateTime(m.scheduled_at)}
                      </span>
                    </div>
                    <p className="font-display text-[18px] text-[var(--text)]">
                      {m.team_a_id ? teamsMap[m.team_a_id] : "TBD"} vs{" "}
                      {m.team_b_id ? teamsMap[m.team_b_id] : "TBD"}
                    </p>
                  </button>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`ASSIGN SLOT: ${editing?.match_code ?? ""}`}
        subtitle="CONFLICT CHECKING ACTIVE (60-MIN WINDOW)"
      >
        <div className="flex flex-col gap-4">
          {conflicts.length > 0 && (
            <div className="p-4 bg-[var(--bg)] border border-[var(--danger)] rounded-[var(--radius-sm)]">
              <p className="label-caps text-[var(--danger)] mb-1 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                OVERLAP CONFLICT DETECTED
              </p>
              <ul className="text-[13px] text-[var(--text)] list-disc pl-4">
                {conflicts.map((c, idx) => (
                  <li key={idx}>{c.detail}</li>
                ))}
              </ul>
            </div>
          )}

          <Input
            label="Scheduled Time (IST)"
            type="datetime-local"
            value={scheduledIst}
            onChange={(e) => setScheduledIst(e.target.value)}
          />
          <Input
            label="Venue / Lobby Room"
            value={venue}
            onChange={(e) => setVenue(e.target.value)}
          />
          <Select
            label="Assigned Referee"
            value={refereeId}
            onChange={(e) => setRefereeId(e.target.value)}
            placeholder="Unassigned"
            options={referees.map((r) => ({
              value: r.id,
              label: r.full_name ?? r.email,
            }))}
          />

          <div className="flex flex-wrap gap-3 pt-2">
            <Button onClick={() => saveSchedule(false)} loading={busy} fullWidth>
              Save & Validate Conflicts
            </Button>
            {conflicts.length > 0 && (
              <Button
                variant="danger"
                onClick={() => saveSchedule(true)}
                loading={busy}
                fullWidth
              >
                Override Conflict & Save Anyway
              </Button>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
