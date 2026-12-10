"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, UserPlus } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Select,
  Textarea,
  useToast,
} from "@/components/ui";
import type {
  College,
  Game,
  Profile,
  TournamentSettings,
  UserRole,
} from "@/types/database";

export function SettingsManagerClient({
  settings,
  games,
  colleges,
  staff,
}: {
  settings: TournamentSettings;
  games: Game[];
  colleges: College[];
  staff: Profile[];
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [form, setForm] = useState({
    name: settings.name,
    organizer: settings.organizer,
    mode: settings.mode,
    venue: settings.venue,
    dates_label: settings.dates_label,
    entry_fee_label: settings.entry_fee_label,
    prize_pool_total: settings.prize_pool_total,
    registration_deadline: settings.registration_deadline,
    event_start_at: settings.event_start_at,
    rules_markdown: settings.rules_markdown,
    contact_email: settings.contact_email,
  });
  const [savingGeneral, setSavingGeneral] = useState(false);

  const [gameEdits, setGameEdits] = useState<Record<string, Game>>(() => {
    const m: Record<string, Game> = {};
    games.forEach((g) => {
      m[g.id] = { ...g };
    });
    return m;
  });

  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newRole, setNewRole] = useState<Exclude<UserRole, "captain">>("referee");
  const [newCollegeId, setNewCollegeId] = useState(colleges[0]?.id ?? "");
  const [tempPassword, setTempPassword] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const saveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingGeneral(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_general", ...form }),
      });
      if (!res.ok) {
        pushToast({ type: "error", title: "Failed to save settings" });
        return;
      }
      pushToast({ type: "success", title: "Tournament settings saved" });
      router.refresh();
    } finally {
      setSavingGeneral(false);
    }
  };

  const saveGame = async (gameId: string) => {
    const g = gameEdits[gameId];
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_game",
        gameId,
        team_size: g.team_size,
        subs_allowed: g.subs_allowed,
        prize_pool: g.prize_pool,
        format_summary: g.format_summary,
      }),
    });
    if (res.ok) {
      pushToast({ type: "success", title: `Updated ${g.name} config` });
      router.refresh();
    }
  };

  const createStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingAdmin(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_admin",
          email: newEmail,
          full_name: newName,
          role: newRole,
          college_id: newRole === "college_coordinator" ? newCollegeId : null,
          tempPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Account creation failed", description: data.error });
        return;
      }
      pushToast({
        type: "success",
        title: `Provisioned ${newRole} account`,
        description: "User will be prompted to change temporary password on first login.",
      });
      setNewEmail("");
      setNewName("");
      setTempPassword("");
      router.refresh();
    } finally {
      setCreatingAdmin(false);
    }
  };

  return (
    <div className="flex flex-col gap-8">
      {/* General Info & Rules Editor */}
      <Card>
        <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)] mb-5">
          TOURNAMENT METADATA & RULEBOOK EDITOR
        </h2>
        <form onSubmit={saveGeneral} className="flex flex-col gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Tournament Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            <Input
              label="Organizer"
              value={form.organizer}
              onChange={(e) => setForm({ ...form, organizer: e.target.value })}
            />
            <Input
              label="Mode"
              value={form.mode}
              onChange={(e) => setForm({ ...form, mode: e.target.value })}
            />
            <Input
              label="Venue"
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
            />
            <Input
              label="Dates Label"
              value={form.dates_label}
              onChange={(e) => setForm({ ...form, dates_label: e.target.value })}
            />
            <Input
              label="Entry Fee"
              value={form.entry_fee_label}
              onChange={(e) =>
                setForm({ ...form, entry_fee_label: e.target.value })
              }
            />
            <Input
              label="Prize Pool Total"
              value={form.prize_pool_total}
              onChange={(e) =>
                setForm({ ...form, prize_pool_total: e.target.value })
              }
            />
            <Input
              label="Contact Email"
              value={form.contact_email}
              onChange={(e) =>
                setForm({ ...form, contact_email: e.target.value })
              }
            />
            <Input
              label="Registration Deadline (ISO)"
              value={form.registration_deadline}
              onChange={(e) =>
                setForm({ ...form, registration_deadline: e.target.value })
              }
            />
            <Input
              label="Event Start (ISO)"
              value={form.event_start_at}
              onChange={(e) =>
                setForm({ ...form, event_start_at: e.target.value })
              }
            />
          </div>
          <Textarea
            label="Rules Markdown"
            rows={8}
            value={form.rules_markdown}
            onChange={(e) =>
              setForm({ ...form, rules_markdown: e.target.value })
            }
          />
          <div>
            <Button type="submit" loading={savingGeneral}>
              <Save className="w-4 h-4" aria-hidden="true" />
              Save Tournament Settings
            </Button>
          </div>
        </form>
      </Card>

      {/* Game Config */}
      <Card>
        <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)] mb-5">
          GAME TITLES & ROSTER LIMITS
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {games.map((g) => {
            const edit = gameEdits[g.id];
            return (
              <div
                key={g.id}
                className="p-4 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] flex flex-col gap-3"
              >
                <span className="font-display text-[24px] text-[var(--accent)]">
                  {g.name}
                </span>
                <div className="grid grid-cols-3 gap-3">
                  <Input
                    label="Team Size"
                    type="number"
                    value={edit.team_size}
                    onChange={(e) =>
                      setGameEdits((prev) => ({
                        ...prev,
                        [g.id]: {
                          ...edit,
                          team_size: Number(e.target.value),
                        },
                      }))
                    }
                  />
                  <Input
                    label="Subs"
                    type="number"
                    value={edit.subs_allowed}
                    onChange={(e) =>
                      setGameEdits((prev) => ({
                        ...prev,
                        [g.id]: {
                          ...edit,
                          subs_allowed: Number(e.target.value),
                        },
                      }))
                    }
                  />
                  <Input
                    label="Prize"
                    value={edit.prize_pool}
                    onChange={(e) =>
                      setGameEdits((prev) => ({
                        ...prev,
                        [g.id]: { ...edit, prize_pool: e.target.value },
                      }))
                    }
                  />
                </div>
                <Input
                  label="Format Summary"
                  value={edit.format_summary}
                  onChange={(e) =>
                    setGameEdits((prev) => ({
                      ...prev,
                      [g.id]: { ...edit, format_summary: e.target.value },
                    }))
                  }
                />
                <Button variant="secondary" onClick={() => saveGame(g.id)}>
                  Save {g.name}
                </Button>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Admin Provisioning */}
      <Card>
        <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)] mb-5">
          OPERATOR ACCOUNTS & ROLE PROVISIONING
        </h2>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={createStaff}
            className="xl:col-span-5 flex flex-col gap-4"
          >
            <Input
              label="Full Name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <Input
              label="Email"
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
            <Select
              label="Role"
              value={newRole}
              onChange={(e) =>
                setNewRole(e.target.value as Exclude<UserRole, "captain">)
              }
              options={[
                { value: "referee", label: "Referee (Assigned Matches Only)" },
                {
                  value: "college_coordinator",
                  label: "College Coordinator (Own College Only)",
                },
                { value: "super_admin", label: "Super Admin" },
              ]}
            />
            {newRole === "college_coordinator" && (
              <Select
                label="Assigned College"
                value={newCollegeId}
                onChange={(e) => setNewCollegeId(e.target.value)}
                options={colleges.map((c) => ({ value: c.id, label: c.name }))}
              />
            )}
            <Input
              label="Temporary Password (Min 10 Chars)"
              type="password"
              required
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
            />
            <Button type="submit" loading={creatingAdmin}>
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              Create Operator Account
            </Button>
          </form>

          <div className="xl:col-span-7 border border-[var(--border)] bg-[var(--bg)] rounded-[var(--radius-sm)] divide-y divide-[var(--border)]">
            {staff.map((s) => (
              <div
                key={s.id}
                className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[14px]"
              >
                <div>
                  <p className="font-semibold text-[var(--text)]">
                    {s.full_name ?? s.email}
                  </p>
                  <p className="font-mono-tabular text-[12px] text-[var(--muted)]">
                    {s.email}
                  </p>
                </div>
                <span className="font-mono-tabular text-[12px] px-2.5 py-0.5 border border-[var(--accent)] text-[var(--accent)] rounded-[var(--radius-pill)]">
                  {s.role.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
