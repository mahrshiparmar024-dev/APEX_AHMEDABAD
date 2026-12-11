import React, { Suspense } from "react";
import { connection } from "next/server";
import { requireAdminProfile } from "@/lib/auth/guards";
import { loadDatabaseState } from "@/lib/data/repository";
import {
  AuditLogClient,
  type EnrichedAuditRow,
} from "@/components/admin/AuditLogClient";

async function AuditLogContent() {
  await connection();
  await requireAdminProfile(["super_admin"]);
  const store = await loadDatabaseState();

  const profileMap: Record<string, string> = {};
  store.profiles.forEach((p) => {
    profileMap[p.id] = p.email;
  });

  const rows: EnrichedAuditRow[] = store.auditLog.map((entry) => ({
    ...entry,
    actorEmail: entry.actor_id ? profileMap[entry.actor_id] ?? "system" : "system",
  }));

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">
            APPEND-ONLY LEDGER
          </p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            AUDIT LOG
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {rows.length} IMMUTABLE ENTRIES
        </span>
      </div>

      <AuditLogClient rows={rows} />
    </div>
  );
}

export default function AdminAuditLogPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AuditLogContent />
    </Suspense>
  );
}
