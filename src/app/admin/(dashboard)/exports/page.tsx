import React, { Suspense } from "react";
import { connection } from "next/server";
import { Download } from "lucide-react";
import { Card } from "@/components/ui";
import { requireAdminProfile } from "@/lib/auth/guards";

async function AdminExportsContent() {
  await connection();
  const profile = await requireAdminProfile([
    "super_admin",
    "college_coordinator",
  ]);

  const exportsList = [
    {
      type: "registrations",
      title: "TEAM REGISTRATIONS CSV",
      description:
        profile.role === "college_coordinator"
          ? "Export your college's registered squads, status, and seed."
          : "All 9 colleges' squad registrations, status, seeds, and timestamps.",
      allowed: true,
    },
    {
      type: "rosters",
      title: "PLAYER ROSTERS CSV",
      description:
        profile.role === "college_coordinator"
          ? "Complete player contact and IGN/ID list for your college."
          : "Full player directory across all registered squads.",
      allowed: true,
    },
    {
      type: "results",
      title: "MATCH RESULTS CSV",
      description: "All match codes, scores, winners, statuses, and timestamps.",
      allowed: profile.role === "super_admin",
    },
    {
      type: "leaderboard",
      title: "LEADERBOARD STANDINGS CSV",
      description: "Per-game rankings, played/won/lost records, and points.",
      allowed: profile.role === "super_admin",
    },
  ].filter((x) => x.allowed);

  return (
    <div className="flex flex-col gap-6">
      <div className="border-b border-[var(--border)] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps text-[var(--accent)] mb-1">DATA EXPORTS</p>
          <h1 className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)]">
            CSV REPORTS & ARCHIVES
          </h1>
        </div>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          EVERY EXPORT IS AUDIT-LOGGED
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {exportsList.map((item) => (
          <Card key={item.type} className="flex flex-col justify-between gap-4">
            <div>
              <h2 className="font-display text-[26px] text-[var(--text)]">
                {item.title}
              </h2>
              <p className="text-[14px] text-[var(--muted)] mt-2">
                {item.description}
              </p>
            </div>
            <div>
              <a
                href={`/api/admin/exports/${item.type}`}
                download={`apex-${item.type}.csv`}
                className="inline-flex items-center gap-2 h-12 px-6 bg-[var(--accent)] text-[var(--accent-ink)] font-[var(--font-sans)] font-bold text-[14px] uppercase tracking-[0.06em] rounded-[var(--radius-sm)] border-2 border-[var(--accent)] hover:shadow-[var(--shadow-hard)]"
              >
                <Download className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
                Download {item.type}.csv
              </a>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function AdminExportsPage() {
  return (
    <Suspense
      fallback={
        <div className="h-48 bg-[var(--surface-2)] animate-skeleton rounded-[var(--radius-sm)]" />
      }
    >
      <AdminExportsContent />
    </Suspense>
  );
}
