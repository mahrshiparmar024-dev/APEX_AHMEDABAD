import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import {
  RoomsManagerClient,
  type RoomMatchItem,
} from "@/components/admin/RoomsManagerClient";

async function AdminRoomsContent() {
  await connection();
  const profile = await requireAdminProfile(["super_admin", "referee"]);
  const store = await loadDatabaseState();

  const scopedMatches =
    profile.role === "referee"
      ? store.matches.filter((m) => m.referee_id === profile.id)
      : store.matches;

  const teamsMap: Record<string, string> = {};
  store.teams.forEach((t) => {
    teamsMap[t.id] = t.name;
  });

  const items: RoomMatchItem[] = scopedMatches.map((match) => {
    const cred = store.roomCredentials.find((r) => r.match_id === match.id);
    return {
      match,
      teamAName: match.team_a_id ? teamsMap[match.team_a_id] ?? "TBD" : "TBD",
      teamBName: match.team_b_id ? teamsMap[match.team_b_id] ?? "TBD" : "TBD",
      configured: Boolean(cred),
      releaseAt: cred?.release_at ?? null,
    };
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="label-caps text-[var(--accent)] mb-1">
          LOBBY SECURITY
        </p>
        <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
          ROOM ACCESS & TIMED DROPS
        </h1>
      </div>

      <RoomsManagerClient items={items} />
    </div>
  );
}

export default function AdminRoomsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminRoomsContent />
    </Suspense>
  );
}
