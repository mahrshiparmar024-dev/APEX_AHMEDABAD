"use client";

import React, { useMemo } from "react";
import { Pin } from "lucide-react";
import { Card, EmptyState } from "@/components/ui";
import {
  useLiveTournamentData,
  type LiveTournamentSnapshot,
} from "@/lib/realtime/useLiveTournamentData";
import { formatIstDateTime } from "@/lib/utils/time";

export function AnnouncementsClient({
  initial,
}: {
  initial: LiveTournamentSnapshot;
}) {
  const { data, liveConnected } = useLiveTournamentData(initial);

  const sorted = useMemo(() => {
    return [...data.announcements].sort((a, b) => {
      if (a.is_pinned !== b.is_pinned) return Number(b.is_pinned) - Number(a.is_pinned);
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [data.announcements]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-2 font-mono-tabular text-[12px] text-[var(--muted)]">
        <span
          className={`w-2 h-2 rounded-full ${
            liveConnected ? "bg-[var(--accent)] animate-live-dot" : "bg-[var(--muted)]"
          }`}
          aria-hidden="true"
        />
        <span>LIVE BROADCAST FEED</span>
      </div>

      {sorted.length === 0 ? (
        <EmptyState message="No tournament announcements posted yet." />
      ) : (
        <div className="flex flex-col gap-4">
          {sorted.map((item) => (
            <Card
              key={item.id}
              className={item.is_pinned ? "border-2 border-[var(--accent)]" : ""}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[var(--border)]">
                <div className="flex items-center gap-2">
                  {item.is_pinned && (
                    <span className="inline-flex items-center gap-1 bg-[var(--accent)] text-[var(--accent-ink)] px-2 py-0.5 rounded-[var(--radius-sm)] font-mono-tabular text-[11px] font-medium">
                      <Pin className="w-3 h-3" aria-hidden="true" />
                      PINNED
                    </span>
                  )}
                  <span className="font-mono-tabular text-[12px] uppercase text-[var(--muted)]">
                    TARGET: {item.scope}
                  </span>
                </div>
                <time
                  dateTime={item.created_at}
                  className="font-mono-tabular text-[12px] text-[var(--muted)]"
                >
                  {formatIstDateTime(item.created_at)}
                </time>
              </div>
              <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
                {item.title}
              </h2>
              <p className="text-[16px] text-[var(--muted)] mt-2">
                {item.body}
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
