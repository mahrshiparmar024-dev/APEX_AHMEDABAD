"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Lock } from "lucide-react";
import {
  Button,
  Card,
  Input,
  Modal,
  StatusPill,
  useToast,
} from "@/components/ui";
import type { Match } from "@/types/database";
import { formatIstDateTime } from "@/lib/utils/time";

export interface RoomMatchItem {
  match: Match;
  teamAName: string;
  teamBName: string;
  configured: boolean;
  releaseAt: string | null;
}

function toIstInput(iso: string | null): string {
  const base = iso ? new Date(iso) : new Date(Date.now() + 3600 * 1000);
  const ist = new Date(base.getTime() + 5.5 * 3600 * 1000);
  return ist.toISOString().slice(0, 16);
}

export function RoomsManagerClient({ items }: { items: RoomMatchItem[] }) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [editing, setEditing] = useState<RoomMatchItem | null>(null);
  const [roomId, setRoomId] = useState("");
  const [password, setPassword] = useState("");
  const [releaseIst, setReleaseIst] = useState("");
  const [busy, setBusy] = useState(false);

  const openEditor = async (item: RoomMatchItem) => {
    setEditing(item);
    setReleaseIst(toIstInput(item.releaseAt ?? item.match.scheduled_at));
    setRoomId("");
    setPassword("");

    if (item.configured) {
      const res = await fetch(`/api/rooms?matchId=${item.match.id}`);
      if (res.ok) {
        const data = await res.json();
        if (data.roomId) setRoomId(data.roomId);
        if (data.password) setPassword(data.password);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    try {
      const releaseAt = new Date(`${releaseIst}:00+05:30`).toISOString();
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: editing.match.id,
          roomId,
          password,
          releaseAt,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Save failed", description: data.error });
        return;
      }
      pushToast({
        type: "success",
        title: "Encrypted room credentials saved",
        description: `Releases at ${formatIstDateTime(releaseAt)}`,
      });
      setEditing(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {items.map((item) => (
        <Card key={item.match.id} className="flex flex-col gap-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div>
              <span className="font-mono-tabular text-[13px] text-[var(--accent)]">
                {item.match.match_code}
              </span>
              <p className="font-display text-[22px] text-[var(--text)] mt-0.5">
                {item.teamAName} vs {item.teamBName}
              </p>
            </div>
            <StatusPill
              status={item.configured ? "approved" : "pending"}
              label={item.configured ? "ENCRYPTED" : "NOT SET"}
            />
          </div>

          <div className="flex items-center justify-between text-[13px] font-mono-tabular text-[var(--muted)]">
            <span>
              RELEASE:{" "}
              {item.releaseAt ? formatIstDateTime(item.releaseAt) : "UNSCHEDULED"}
            </span>
            <Button variant="secondary" onClick={() => openEditor(item)}>
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              {item.configured ? "Update Lobby" : "Set Room Credentials"}
            </Button>
          </div>
        </Card>
      ))}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`ROOM ACCESS: ${editing?.match.match_code ?? ""}`}
        subtitle="AES-256-GCM ENCRYPTED AT REST"
      >
        <form onSubmit={handleSave} className="flex flex-col gap-4">
          <div className="p-3 bg-[var(--bg)] border border-[var(--border)] rounded-[var(--radius-sm)] text-[12px] font-mono-tabular text-[var(--muted)] flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>
              Visible only to captains of {editing?.teamAName} and{" "}
              {editing?.teamBName} after the scheduled release time.
            </span>
          </div>
          <Input
            label="Lobby / Room ID"
            required
            value={roomId}
            onChange={(e) => setRoomId(e.target.value)}
          />
          <Input
            label="Room Password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Scheduled Release Time (IST)"
            type="datetime-local"
            required
            value={releaseIst}
            onChange={(e) => setReleaseIst(e.target.value)}
          />
          <Button type="submit" loading={busy} fullWidth>
            Encrypt & Schedule Release
          </Button>
        </form>
      </Modal>
    </div>
  );
}
