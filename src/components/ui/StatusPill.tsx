import React from "react";

export type PillStatus =
  | "pending"
  | "approved"
  | "waitlisted"
  | "rejected"
  | "disqualified"
  | "draft"
  | "live"
  | "completed"
  | "disputed"
  | "scheduled"
  | "check_in"
  | "awaiting_confirmation"
  | "forfeit"
  | "open"
  | "upheld"
  | "overridden"
  | "replay_ordered"
  | "in_progress"
  | "resolved";

const STATUS_STYLE: Record<PillStatus, string> = {
  pending: "bg-[var(--warning)] text-[var(--accent-ink)] border border-[var(--warning)]",
  approved: "bg-[var(--accent)] text-[var(--accent-ink)] border border-[var(--accent)]",
  waitlisted: "bg-[var(--info)] text-[var(--accent-ink)] border border-[var(--info)]",
  rejected: "bg-[var(--danger)] text-[var(--bg)] border border-[var(--danger)]",
  disqualified: "bg-[var(--danger)] text-[var(--bg)] border border-[var(--danger)]",
  draft: "bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]",
  live: "bg-[var(--accent)] text-[var(--accent-ink)] border border-[var(--accent)]",
  completed: "bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]",
  disputed: "bg-transparent text-[var(--danger)] border border-[var(--danger)]",
  scheduled: "bg-[var(--surface-2)] text-[var(--text)] border border-[var(--border)]",
  check_in: "bg-[var(--warning)] text-[var(--accent-ink)] border border-[var(--warning)]",
  awaiting_confirmation: "bg-[var(--info)] text-[var(--accent-ink)] border border-[var(--info)]",
  forfeit: "bg-transparent text-[var(--danger)] border border-[var(--danger)]",
  open: "bg-transparent text-[var(--danger)] border border-[var(--danger)]",
  upheld: "bg-[var(--accent)] text-[var(--accent-ink)] border border-[var(--accent)]",
  overridden: "bg-[var(--warning)] text-[var(--accent-ink)] border border-[var(--warning)]",
  replay_ordered: "bg-[var(--info)] text-[var(--accent-ink)] border border-[var(--info)]",
  in_progress: "bg-[var(--info)] text-[var(--accent-ink)] border border-[var(--info)]",
  resolved: "bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]",
};

const LABELS: Partial<Record<PillStatus, string>> = {
  check_in: "CHECK-IN",
  awaiting_confirmation: "CONFIRM",
  replay_ordered: "REPLAY",
  in_progress: "IN PROGRESS",
};

export interface StatusPillProps {
  status: PillStatus;
  label?: string;
  className?: string;
}

export function StatusPill({ status, label, className = "" }: StatusPillProps) {
  const display = label ?? LABELS[status] ?? status.toUpperCase();

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[var(--radius-pill)] font-mono-tabular text-[12px] font-medium uppercase tracking-[0.04em] leading-tight whitespace-nowrap ${STATUS_STYLE[status]} ${className}`}
    >
      {status === "live" && (
        <span
          className="w-2 h-2 rounded-full bg-[var(--accent-ink)] animate-live-dot"
          aria-hidden="true"
        />
      )}
      {display}
    </span>
  );
}
