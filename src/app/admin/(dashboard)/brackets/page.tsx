import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { BracketManagerClient } from "@/components/admin/BracketManagerClient";

async function BracketManagerContent() {
  await connection();
  await requireAdminProfile(["super_admin"]);
  const store = await loadDatabaseState();

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="label-caps text-[var(--accent)] mb-1">
          BRACKET CONTROL
        </p>
        <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
          BRACKET MANAGER
        </h1>
      </div>

      <BracketManagerClient
        tournaments={store.tournaments}
        matches={store.matches}
        teams={store.teams}
      />
    </div>
  );
}

export default function AdminBracketsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <BracketManagerContent />
    </Suspense>
  );
}
