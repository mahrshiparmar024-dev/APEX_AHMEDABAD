import React, { Suspense } from "react";
import { connection } from "next/server";
import { readLocalStore } from "@/lib/data/store";
import { LeaderboardClient } from "@/components/public/LeaderboardClient";

async function LeaderboardContent() {
  await connection();
  const store = readLocalStore();

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public flex flex-col gap-8">
        <div className="border-b border-[var(--border)] pb-6">
          <p className="label-caps text-[var(--accent)] mb-2">
            POINTS TABLE & STANDINGS
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            INTER-COLLEGE LEADERBOARD
          </h1>
        </div>

        <LeaderboardClient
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

export default function LeaderboardPage() {
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-64 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <LeaderboardContent />
    </Suspense>
  );
}
