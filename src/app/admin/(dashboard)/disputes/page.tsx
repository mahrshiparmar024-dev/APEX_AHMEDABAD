import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import {
  DisputesManagerClient,
  type DisputeWithMatch,
} from "@/components/admin/DisputesManagerClient";

async function AdminDisputesContent() {
  await connection();
  const profile = await requireAdminProfile(["super_admin", "referee"]);
  const store = await loadDatabaseState();

  const items: DisputeWithMatch[] = store.disputes
    .map((dispute) => {
      const match = store.matches.find((m) => m.id === dispute.match_id);
      if (!match) return null;
      if (profile.role === "referee" && match.referee_id !== profile.id) {
        return null;
      }
      const raised = store.teams.find((t) => t.id === dispute.raised_by_team_id);
      const teamA = store.teams.find((t) => t.id === match.team_a_id);
      const teamB = store.teams.find((t) => t.id === match.team_b_id);
      return {
        dispute,
        match,
        raisedByTeamName: raised?.name ?? "Unknown",
        teamAName: teamA?.name ?? "TBD",
        teamBName: teamB?.name ?? "TBD",
      };
    })
    .filter(Boolean) as DisputeWithMatch[];

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">
            ADJUDICATION QUEUE
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            MATCH DISPUTES & RULINGS
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {items.filter((i) => i.dispute.status === "open").length} OPEN
        </span>
      </div>

      <DisputesManagerClient items={items} role={profile.role} />
    </div>
  );
}

export default function AdminDisputesPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminDisputesContent />
    </Suspense>
  );
}
