"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Megaphone, Pin } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Select,
  StatusPill,
  Tabs,
  Textarea,
  useToast,
} from "@/components/ui";
import type {
  Announcement,
  AnnouncementScope,
  College,
  Game,
  Match,
  SupportTicket,
} from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

export function AnnouncementsManagerClient({
  announcements,
  tickets,
  games,
  colleges,
  matches,
}: {
  announcements: Announcement[];
  tickets: SupportTicket[];
  games: Game[];
  colleges: College[];
  matches: Match[];
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [tab, setTab] = useState("announcements");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [scope, setScope] = useState<AnnouncementScope>("all");
  const [targetId, setTargetId] = useState("");
  const [isPinned, setIsPinned] = useState(false);
  const [sendEmail, setSendEmail] = useState(false);
  const [sendWhatsapp, setSendWhatsapp] = useState(false);
  const [busy, setBusy] = useState(false);

  const [replies, setReplies] = useState<Record<string, string>>({});

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          title,
          body,
          scope,
          targetGameId: scope === "game" ? targetId : null,
          targetCollegeId: scope === "college" ? targetId : null,
          targetMatchId: scope === "match" ? targetId : null,
          isPinned,
          sendEmail,
          sendWhatsappPlaceholder: sendWhatsapp,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Publish failed", description: data.error });
        return;
      }
      pushToast({ type: "success", title: "Announcement published" });
      setTitle("");
      setBody("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const togglePin = async (id: string) => {
    await fetch("/api/admin/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_pin", id }),
    });
    router.refresh();
  };

  const resolveTicket = async (id: string) => {
    await fetch("/api/admin/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reply_ticket",
        id,
        reply: replies[id] ?? "",
        ticketStatus: "resolved",
      }),
    });
    pushToast({ type: "success", title: "Support ticket resolved" });
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-6">
      <Tabs
        ariaLabel="Communications modules"
        activeId={tab}
        onChange={setTab}
        items={[
          { id: "announcements", label: "Announcements", badge: announcements.length },
          { id: "tickets", label: "Support Tickets", badge: tickets.length },
        ]}
      />

      {tab === "announcements" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <Card className="xl:col-span-5">
            <h2 className="font-display text-[length:var(--text-xl)] text-[var(--text)] mb-4">
              COMPOSE BROADCAST
            </h2>
            <form onSubmit={publish} className="flex flex-col gap-4">
              <Input
                label="Headline"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Textarea
                label="Message Body"
                required
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
              />
              <Select
                label="Target Audience"
                value={scope}
                onChange={(e) => {
                  setScope(e.target.value as AnnouncementScope);
                  setTargetId("");
                }}
                options={[
                  { value: "all", label: "All Participants" },
                  { value: "game", label: "One Game" },
                  { value: "college", label: "One College" },
                  { value: "match", label: "One Match" },
                ]}
              />

              {scope === "game" && (
                <Select
                  label="Select Game"
                  required
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="Choose game"
                  options={games.map((g) => ({ value: g.id, label: g.name }))}
                />
              )}
              {scope === "college" && (
                <Select
                  label="Select College"
                  required
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="Choose college"
                  options={colleges.map((c) => ({ value: c.id, label: c.name }))}
                />
              )}
              {scope === "match" && (
                <Select
                  label="Select Match"
                  required
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  placeholder="Choose match"
                  options={matches.map((m) => ({
                    value: m.id,
                    label: m.match_code,
                  }))}
                />
              )}

              <label className="flex items-center gap-2 text-[14px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                Pin to top of public feed
              </label>

              <label className="flex items-center gap-2 text-[14px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(e) => setSendEmail(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                Dispatch transactional email to targeted captains
              </label>

              <label className="flex items-center gap-2 text-[14px] text-[var(--muted)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendWhatsapp}
                  onChange={(e) => setSendWhatsapp(e.target.checked)}
                  className="w-4 h-4 accent-[var(--accent)]"
                />
                Queue WhatsApp webhook (Placeholder integration)
              </label>

              <Button type="submit" loading={busy} fullWidth>
                <Megaphone className="w-4 h-4" aria-hidden="true" />
                Publish Announcement
              </Button>
            </form>
          </Card>

          <div className="xl:col-span-7 flex flex-col gap-3">
            {announcements.map((a) => (
              <Card key={a.id} className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {a.is_pinned && (
                      <span className="font-mono-tabular text-[11px] bg-[var(--accent)] text-[var(--accent-ink)] px-2 py-0.5 rounded-[var(--radius-sm)] font-medium">
                        PINNED
                      </span>
                    )}
                    <span className="font-mono-tabular text-[12px] text-[var(--muted)] uppercase">
                      SCOPE: {a.scope} {"//"} {formatIstDateTime(a.created_at)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePin(a.id)}
                    aria-label="Toggle pin"
                    className="h-8 w-8 inline-flex items-center justify-center border border-[var(--border)] text-[var(--muted)] hover:text-[var(--accent)] rounded-[var(--radius-sm)] cursor-pointer"
                  >
                    <Pin className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <h3 className="font-display text-[24px] text-[var(--text)]">
                  {a.title}
                </h3>
                <p className="text-[14px] text-[var(--muted)]">{a.body}</p>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {tickets.map((t) => (
            <Card key={t.id} className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div>
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                    {t.name} ({t.email}) // {formatIstDateTime(t.created_at)}
                  </span>
                  <h3 className="font-display text-[22px] text-[var(--text)] mt-1">
                    {t.subject}
                  </h3>
                </div>
                <StatusPill status={t.status} />
              </div>
              <p className="text-[14px] text-[var(--text)]">{t.message}</p>
              {t.admin_reply && (
                <p className="text-[13px] font-mono-tabular text-[var(--accent)]">
                  REPLY: {t.admin_reply}
                </p>
              )}
              {t.status !== "resolved" && (
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <Input
                    label="Admin Reply"
                    value={replies[t.id] ?? ""}
                    onChange={(e) =>
                      setReplies((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    placeholder="Write response..."
                  />
                  <div className="sm:self-end">
                    <Button onClick={() => resolveTicket(t.id)}>
                      Resolve Ticket
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
