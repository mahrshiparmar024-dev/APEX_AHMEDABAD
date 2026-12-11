"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Eye, Mail, ZoomIn } from "lucide-react";
import {
  Button,
  DataTable,
  Drawer,
  Input,
  Modal,
  Select,
  StatusPill,
  Textarea,
  useToast,
  type ColumnDef,
} from "@/components/ui";
import type { College, Game, Player, Team, UserRole } from "@/types/database";
import type { DuplicateFlag } from "@/lib/registration/validation";

export interface RegistrationRow {
  id: string;
  team: Team;
  college: College;
  game: Game;
  players: Player[];
  duplicates: DuplicateFlag[];
}

export function RegistrationsManager({
  rows,
  colleges,
  games,
  role,
  initialQuery = "",
}: {
  rows: RegistrationRow[];
  colleges: College[];
  games: Game[];
  role: UserRole;
  initialQuery?: string;
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [query, setQuery] = useState(initialQuery);
  const [gameFilter, setGameFilter] = useState("");
  const [collegeFilter, setCollegeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeRow, setActiveRow] = useState<RegistrationRow | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  const [reason, setReason] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (gameFilter && r.game.id !== gameFilter) return false;
      if (collegeFilter && r.college.id !== collegeFilter) return false;
      if (statusFilter && r.team.status !== statusFilter) return false;
      if (q) {
        const hitTeam = r.team.name.toLowerCase().includes(q);
        const hitPlayer = r.players.some(
          (p) =>
            p.full_name.toLowerCase().includes(q) ||
            p.ingame_name.toLowerCase().includes(q) ||
            p.ingame_id.toLowerCase().includes(q)
        );
        if (!hitTeam && !hitPlayer) return false;
      }
      return true;
    });
  }, [rows, query, gameFilter, collegeFilter, statusFilter]);

  const runAction = async (
    teamIds: string[],
    action: "approve" | "reject" | "waitlist" | "request_changes"
  ) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamIds,
          action,
          reason: reason.trim() || undefined,
          adminNotes: activeRow ? adminNotes : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({
          type: "error",
          title: "Action failed",
          description: data.error,
        });
        return;
      }
      pushToast({
        type: "success",
        title: `Updated ${data.updated} registration(s)`,
      });
      setSelectedIds([]);
      setReason("");
      setActiveRow(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const togglePlayerVerify = async (
    teamId: string,
    playerId: string,
    verified: boolean
  ) => {
    const res = await fetch("/api/admin/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_verify",
        teamId,
        playerId,
        verified,
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      pushToast({
        type: "error",
        title: "Verification update failed",
        description: data.error ?? "Could not update player verification.",
      });
      return;
    }
    setActiveRow((prev) =>
      prev && prev.id === teamId
        ? {
            ...prev,
            players: prev.players.map((p) =>
              p.id === playerId ? { ...p, verified } : p
            ),
          }
        : prev
    );
    pushToast({ type: "info", title: "Player verification updated" });
    router.refresh();
  };

  const verifyAllUploaded = async (teamId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_all_uploaded",
          teamId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pushToast({
          type: "error",
          title: "Verification failed",
          description: data.error ?? "Could not verify uploaded College IDs.",
        });
        return;
      }
      setActiveRow((prev) =>
        prev && prev.id === teamId
          ? {
              ...prev,
              players: prev.players.map((p) =>
                p.id_doc_url ? { ...p, verified: true } : p
              ),
            }
          : prev
      );
      pushToast({
        type: "success",
        title: "Uploaded College IDs verified",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const columns: ColumnDef<RegistrationRow>[] = [
    {
      key: "name",
      header: "Squad",
      sortable: true,
      sortValue: (r) => r.team.name,
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-display text-[20px] text-[var(--text)]">
            {r.team.name}
          </span>
          {r.duplicates.length > 0 && (
            <span
              title={`${r.duplicates.length} duplicate player flag(s)`}
              className="inline-flex items-center gap-1 px-2 py-0.5 bg-[var(--warning)] text-[var(--accent-ink)] font-mono-tabular text-[11px] font-medium rounded-[var(--radius-sm)]"
            >
              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
              DUP
            </span>
          )}
        </div>
      ),
    },
    {
      key: "college",
      header: "College",
      sortable: true,
      sortValue: (r) => r.college.short_code,
      render: (r) => (
        <span className="font-mono-tabular text-[12px] text-[var(--text)]">
          {r.college.short_code}
        </span>
      ),
    },
    {
      key: "game",
      header: "Game",
      sortable: true,
      sortValue: (r) => r.game.name,
      render: (r) => (
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {r.game.name}
        </span>
      ),
    },
    {
      key: "players",
      header: "Roster",
      align: "right",
      sortable: true,
      sortValue: (r) => r.players.length,
      render: (r) => (
        <span className="font-mono-tabular">
          {r.players.filter((p) => p.verified).length}/{r.players.length}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      sortable: true,
      sortValue: (r) => r.team.status,
      render: (r) => <StatusPill status={r.team.status} />,
    },
    {
      key: "inspect",
      header: "Inspect",
      align: "right",
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setActiveRow(r);
            setAdminNotes(r.team.admin_notes ?? "");
            setReason(r.team.reject_reason ?? "");
          }}
          className="inline-flex items-center gap-1 label-caps text-[var(--accent)] hover:underline cursor-pointer"
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
          Open
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[var(--surface)] border border-[var(--border)] p-4 rounded-[var(--radius-sm)]">
        <Input
          label="Search Team / Player"
          placeholder="Name, IGN, ID..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select
          label="Game"
          value={gameFilter}
          onChange={(e) => setGameFilter(e.target.value)}
          placeholder="All Games"
          options={games.map((g) => ({ value: g.id, label: g.name }))}
        />
        {role === "super_admin" && (
          <Select
            label="College"
            value={collegeFilter}
            onChange={(e) => setCollegeFilter(e.target.value)}
            placeholder="All 9 Colleges"
            options={colleges.map((c) => ({
              value: c.id,
              label: `${c.short_code} — ${c.name}`,
            }))}
          />
        )}
        <Select
          label="Status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          placeholder="All Statuses"
          options={[
            { value: "pending", label: "PENDING" },
            { value: "approved", label: "APPROVED" },
            { value: "waitlisted", label: "WAITLISTED" },
            { value: "rejected", label: "REJECTED" },
            { value: "disqualified", label: "DISQUALIFIED" },
          ]}
        />
      </div>

      <DataTable
        caption="Tournament team registrations"
        rows={filteredRows}
        columns={columns}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        onRowClick={(r) => {
          setActiveRow(r);
          setAdminNotes(r.team.admin_notes ?? "");
          setReason(r.team.reject_reason ?? "");
        }}
        bulkActions={
          <>
            <Button
              loading={busy}
              onClick={() => runAction(selectedIds, "approve")}
            >
              Approve Selected
            </Button>
            <Button
              variant="secondary"
              loading={busy}
              onClick={() => runAction(selectedIds, "waitlist")}
            >
              Waitlist
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => {
                if (!reason.trim()) {
                  pushToast({
                    type: "warning",
                    title: "Reason required",
                    description:
                      "Open a row or provide a rejection reason before bulk rejecting.",
                  });
                  return;
                }
                runAction(selectedIds, "reject");
              }}
            >
              Reject
            </Button>
          </>
        }
      />

      {/* Row Inspection Drawer */}
      <Drawer
        open={Boolean(activeRow)}
        onClose={() => setActiveRow(null)}
        title={activeRow?.team.name ?? ""}
        subtitle={
          activeRow
            ? `${activeRow.college.name} // ${activeRow.game.name}`
            : undefined
        }
      >
        {activeRow && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <StatusPill status={activeRow.team.status} />
              <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                TAG: {activeRow.team.tag ?? activeRow.college.short_code}
              </span>
            </div>

            {activeRow.duplicates.length > 0 && (
              <div className="bg-[var(--bg)] border border-[var(--warning)] p-4 rounded-[var(--radius-sm)]">
                <p className="label-caps text-[var(--warning)] mb-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  DUPLICATE PLAYER ALERT
                </p>
                <ul className="text-[13px] text-[var(--text)] flex flex-col gap-1">
                  {activeRow.duplicates.map((d, i) => (
                    <li key={i}>
                      {d.reason} — also listed on{" "}
                      <strong>{d.conflictingTeamName}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Roster + ID Preview */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <p className="label-caps text-[var(--muted)]">
                  ROSTER & ID DOCUMENTS (
                  {activeRow.players.filter((p) => Boolean(p.id_doc_url) && p.verified).length}
                  /{activeRow.players.length} VERIFIED)
                </p>
                {activeRow.players.some((p) => Boolean(p.id_doc_url) && !p.verified) && (
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-[12px]"
                    loading={busy}
                    onClick={() => verifyAllUploaded(activeRow.team.id)}
                  >
                    Verify All Uploaded IDs
                  </Button>
                )}
              </div>
              <div className="flex flex-col gap-3">
                {activeRow.players.map((p) => (
                  <div
                    key={p.id}
                    className="bg-[var(--bg)] border border-[var(--border)] p-4 rounded-[var(--radius-sm)] flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[14px] text-[var(--text)]">
                          {p.full_name}
                          {p.is_captain ? " (CAPTAIN)" : p.is_substitute ? " (SUB)" : ""}
                        </p>
                        <p className="font-mono-tabular text-[12px] text-[var(--muted)]">
                          {p.ingame_name} • {p.ingame_id}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          togglePlayerVerify(activeRow.team.id, p.id, !p.verified)
                        }
                        className={`px-2.5 py-1 rounded-[var(--radius-sm)] font-mono-tabular text-[11px] border cursor-pointer ${
                          p.verified
                            ? "border-[var(--accent)] text-[var(--accent)]"
                            : "border-[var(--border)] text-[var(--muted)]"
                        }`}
                      >
                        <Check className="w-3 h-3 inline mr-1" aria-hidden="true" />
                        {p.verified ? "VERIFIED" : "MARK VERIFIED"}
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-[12px] font-mono-tabular text-[var(--muted)]">
                      <span>{p.email}</span>
                      <span>{p.phone}</span>
                    </div>
                    {p.id_doc_url && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setZoomUrl(p.id_doc_url)}
                          className="inline-flex items-center gap-1.5 label-caps text-[var(--accent)] hover:underline cursor-pointer"
                        >
                          <ZoomIn className="w-4 h-4" aria-hidden="true" />
                          Inspect College ID Document
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <Textarea
              label="Admin Notes (Internal)"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              rows={2}
            />

            <Textarea
              label="Decision / Rejection / Change Request Reason"
              helperText="Required when rejecting or requesting changes from the captain."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />

            {!activeRow.players.every((p) => Boolean(p.id_doc_url) && p.verified) && (
              <div
                role="status"
                className="bg-[var(--surface-2)] border border-[var(--warning)] rounded-[var(--radius-sm)] px-3 py-2.5 text-[12px] text-[var(--warning)]"
              >
                All {activeRow.players.length} players must have an uploaded College ID and be marked verified before approving this squad.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)]">
              <Button
                loading={busy}
                disabled={
                  !activeRow.players.every(
                    (p) => Boolean(p.id_doc_url) && p.verified
                  )
                }
                onClick={() => runAction([activeRow.team.id], "approve")}
              >
                Approve Squad
              </Button>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() =>
                  runAction([activeRow.team.id], "request_changes")
                }
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                Request Changes
              </Button>
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => runAction([activeRow.team.id], "waitlist")}
              >
                Move to Waitlist
              </Button>
              <Button
                variant="danger"
                loading={busy}
                onClick={() => runAction([activeRow.team.id], "reject")}
              >
                Reject Squad
              </Button>
            </div>
          </div>
        )}
      </Drawer>

      {/* ID Zoom Modal */}
      <Modal
        open={Boolean(zoomUrl)}
        onClose={() => setZoomUrl(null)}
        title="COLLEGE ID INSPECTION"
        maxWidthClass="max-w-[760px]"
      >
        {zoomUrl && (
          <div className="flex flex-col gap-4">
            {zoomUrl.endsWith(".pdf") ? (
              <iframe
                src={zoomUrl}
                title="Uploaded College ID PDF"
                className="w-full h-[60dvh] border border-[var(--border)] bg-[var(--bg)]"
              />
            ) : zoomUrl.startsWith("/api/") ? (
              <Image
                src={zoomUrl}
                alt="Uploaded student College ID card"
                width={900}
                height={620}
                unoptimized
                className="w-full max-h-[65dvh] object-contain border border-[var(--border)] bg-[var(--bg)]"
              />
            ) : (
              <div className="p-6 bg-[var(--bg)] border border-[var(--border)] font-mono-tabular text-[13px] text-[var(--muted)]">
                Seed placeholder document: {zoomUrl}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
