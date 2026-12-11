import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import { SettingsManagerClient } from "@/components/admin/SettingsManagerClient";

async function AdminSettingsContent() {
  await connection();
  await requireAdminProfile(["super_admin"]);
  const store = await loadDatabaseState();

  const staff = store.profiles.filter((p) => p.role !== "captain");

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4">
        <p className="label-caps text-[var(--accent)] mb-1">
          PLATFORM CONFIGURATION
        </p>
        <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
          TOURNAMENT SETTINGS & ROLES
        </h1>
      </div>

      <SettingsManagerClient
        settings={store.settings}
        games={store.games}
        colleges={store.colleges}
        staff={staff}
      />
    </div>
  );
}

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminSettingsContent />
    </Suspense>
  );
}
