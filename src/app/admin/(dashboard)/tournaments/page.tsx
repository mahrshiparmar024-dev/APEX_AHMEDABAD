import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { readLocalStore } from "@/lib/data/store";
import { TournamentsManager } from "@/components/admin/TournamentsManager";

async function TournamentsContent() {
  await connection();
  await requireAdminProfile(["super_admin"]);
  const store = readLocalStore();

  const approvedCountsByGame: Record<string, number> = {};
  store.games.forEach((g) => {
    approvedCountsByGame[g.id] = store.teams.filter(
      (t) => t.game_id === g.id && t.status === "approved"
    ).length;
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="label-caps text-[var(--accent)] mb-1">
          BRACKET CONFIGURATION
        </p>
        <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
          TOURNAMENTS & FORMATS
        </h1>
      </div>

      <TournamentsManager
        tournaments={store.tournaments}
        games={store.games}
        approvedCountsByGame={approvedCountsByGame}
      />
    </div>
  );
}

export default function AdminTournamentsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <TournamentsContent />
    </Suspense>
  );
}
