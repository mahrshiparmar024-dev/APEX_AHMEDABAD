import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { AnnouncementsManagerClient } from "@/components/admin/AnnouncementsManagerClient";

async function AdminAnnouncementsContent() {
  await connection();
  await requireAdminProfile(["super_admin"]);
  const store = await loadDatabaseState();

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="label-caps text-[var(--accent)] mb-1">
          BROADCAST & SUPPORT
        </p>
        <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
          ANNOUNCEMENTS & TICKETS
        </h1>
      </div>

      <AnnouncementsManagerClient
        announcements={store.announcements}
        tickets={store.supportTickets}
        games={store.games}
        colleges={store.colleges}
        matches={store.matches}
      />
    </div>
  );
}

export default function AdminAnnouncementsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminAnnouncementsContent />
    </Suspense>
  );
}
