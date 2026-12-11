import React, { Suspense } from "react";
import { connection } from "next/server";
import { loadPublicLiveSnapshot } from "@/lib/data/repository";
import { BracketClient } from "@/components/public/BracketClient";

async function BracketContent({
  searchParams,
}: {
  searchParams: Promise<{ game?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const initial = await loadPublicLiveSnapshot();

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

        <BracketClient initialGameSlug={sp.game} initial={initial} />
      </div>
    </section>
  );
}

export default function BracketPage({
  searchParams,
}: {
  searchParams: Promise<{ game?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="container-public py-16">
          <div className="h-64 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
        </div>
      }
    >
      <BracketContent searchParams={searchParams} />
    </Suspense>
  );
}
