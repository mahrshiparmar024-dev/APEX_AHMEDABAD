import React from "react";
import Link from "next/link";
import { Users } from "lucide-react";
import { Card } from "./Card";
import { StatusPill, type PillStatus } from "./StatusPill";

export interface TeamCardProps {
  id: string;
  name: string;
  collegeName: string;
  gameName: string;
  rosterCount: number;
  status: PillStatus;
  seed?: number | null;
  href?: string;
}

export function TeamCard({
  id,
  name,
  collegeName,
  gameName,
  rosterCount,
  status,
  seed,
  href,
}: TeamCardProps) {
  const target = href ?? `/teams/${id}`;

  return (
    <Link
      href={target}
      className="block group focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 rounded-[var(--radius-sm)]"
    >
      <Card interactive className="h-full flex flex-col justify-between gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label-caps text-[var(--muted)] truncate">{collegeName}</p>
            <h3 className="font-display text-[length:var(--text-xl)] text-[var(--text)] mt-1 group-hover:text-[var(--accent)] transition-colors">
              {name}
            </h3>
          </div>
          <span className="font-mono-tabular text-[12px] text-[var(--muted)] border border-[var(--border)] px-2 py-0.5 rounded-[var(--radius-sm)] shrink-0">
            {seed ? `#${String(seed).padStart(2, "0")}` : "UNSEEDED"}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border)]">
          <div className="flex items-center gap-3 text-[12px] font-mono-tabular text-[var(--muted)]">
            <span className="uppercase text-[var(--text)] font-medium">{gameName}</span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              {rosterCount}
            </span>
          </div>
          <StatusPill status={status} />
        </div>
      </Card>
    </Link>
  );
}
