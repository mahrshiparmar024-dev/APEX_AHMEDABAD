"use client";

import React, { useMemo, useState } from "react";
import { DataTable, Input, Select, type ColumnDef } from "@/components/ui";
import type { AuditLogEntry } from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

export interface EnrichedAuditRow extends AuditLogEntry {
  actorEmail: string;
}

export function AuditLogClient({ rows }: { rows: EnrichedAuditRow[] }) {
  const [query, setQuery] = useState("");
  const [entityFilter, setEntityFilter] = useState("");

  const entityTypes = useMemo(
    () => Array.from(new Set(rows.map((r) => r.entity_type))).sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (entityFilter && r.entity_type !== entityFilter) return false;
      if (q) {
        const hit =
          r.action.toLowerCase().includes(q) ||
          r.actorEmail.toLowerCase().includes(q) ||
          (r.reason ?? "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [rows, query, entityFilter]);

  const columns: ColumnDef<EnrichedAuditRow>[] = [
    {
      key: "time",
      header: "Timestamp (IST)",
      sortable: true,
      sortValue: (r) => r.created_at,
      render: (r) => (
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {formatIstDateTime(r.created_at)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Actor",
      sortable: true,
      sortValue: (r) => r.actorEmail,
      render: (r) => (
        <span className="font-mono-tabular text-[12px] text-[var(--text)]">
          {r.actorEmail}
        </span>
      ),
    },
    {
      key: "action",
      header: "Action",
      sortable: true,
      sortValue: (r) => r.action,
      render: (r) => (
        <span className="font-mono-tabular text-[12px] text-[var(--accent)]">
          {r.action}
        </span>
      ),
    },
    {
      key: "entity",
      header: "Entity",
      sortable: true,
      sortValue: (r) => r.entity_type,
      render: (r) => (
        <span className="font-mono-tabular text-[12px] uppercase text-[var(--muted)]">
          {r.entity_type}
        </span>
      ),
    },
    {
      key: "reason",
      header: "Reason / Notes",
      render: (r) => (
        <span className="text-[13px] text-[var(--text)]">
          {r.reason ?? "—"}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[var(--surface)] border border-[var(--border)] p-4 rounded-[var(--radius-sm)]">
        <Input
          label="Search Action / Actor / Reason"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. disqualify, approve, override"
        />
        <Select
          label="Entity Type"
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          placeholder="All Entities"
          options={entityTypes.map((e) => ({ value: e, label: e.toUpperCase() }))}
        />
      </div>

      <DataTable
        caption="Immutable tournament audit log"
        rows={filtered}
        columns={columns}
        pageSize={15}
      />
    </div>
  );
}
