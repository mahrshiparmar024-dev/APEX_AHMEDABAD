import React, { Suspense } from "react";
import { connection } from "next/server";
import { readLocalStore } from "@/lib/data/store";
import { BracketClient } from "@/components/public/BracketClient";

async function BracketContent({ gameSlug }: { gameSlug?: string }) {
  await connection();
  const store = readLocalStore();

  return (
    <section className="section-pad bg-[var(--bg)]">
      <div className="container-public flex flex-col gap-8">
        <div className="border-b border-[var(--border)] pb-6">
          <p className="label-caps text-[var(--accent)] mb-2">
            LIVE TOURNAMENT TREE
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            OFFICIAL BRACKETS & MATCH RESULTS
          </h1>
        </div>

        <BracketClient
          initialGameSlug={gameSlug}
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

export default async function BracketPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string }>;
}) {
  const sp = await searchParams;
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-64 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <BracketContent gameSlug={sp.game} />
    </Suspense>
  );
}
