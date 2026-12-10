import React, { Suspense } from "react";
import { connection } from "next/server";
import { readLocalStore } from "@/lib/data/store";
import { ScheduleClient } from "@/components/public/ScheduleClient";

async function ScheduleContent() {
  await connection();
  const store = readLocalStore();

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public flex flex-col gap-8">
        <div className="border-b border-[var(--border)] pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="label-caps text-[var(--accent)] mb-2">
              MATCH CALENDAR // IST (UTC+05:30)
            </p>
            <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
              TOURNAMENT SCHEDULE
            </h1>
          </div>
          <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
            DOWNLOAD .ICS PER MATCH
          </span>
        </div>

        <ScheduleClient
          initial={{
            games: store.games
              .filter((g) => g.is_active)
              .sort((a, b) => a.sort_order - b.sort_order),
            colleges: store.colleges,
            teams: store.teams.filter((t) => t.status !== "draft"),
            tournaments: store.tournaments,
            matches: store.matches,
            matchProofs: store.matchProofs,
            announcements: store.announcements,
          }}
        />
      </div>
    </section>
  );
}

export default function SchedulePage() {
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-64 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <ScheduleContent />
    </Suspense>
  );
}
