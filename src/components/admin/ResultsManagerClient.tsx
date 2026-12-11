"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck, Plus, Send } from "lucide-react";
import {
  Button,
  Card,
  FileUploader,
  Input,
  Modal,
  Select,
  StatusPill,
  useToast,
  type UploadedFileMeta,
} from "@/components/ui";
import type { MapScore, Match } from "@/types/database";

export function ResultsManagerClient({
  matches,
  teamsMap,
}: {
  matches: Match[];
  teamsMap: Record<string, string>;
}) {
  const router = useRouter();
  const { pushToast } = useToast();

  const [activeMatch, setActiveMatch] = useState<Match | null>(null);
  const [scoreA, setScoreA] = useState("0");
  const [scoreB, setScoreB] = useState("0");
  const [winnerId, setWinnerId] = useState("");
  const [maps, setMaps] = useState<MapScore[]>([]);
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofMeta, setProofMeta] = useState<UploadedFileMeta | null>(null);
  const [proofNotes, setProofNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const openEditor = (m: Match) => {
    setActiveMatch(m);
    setScoreA(String(m.score_a));
    setScoreB(String(m.score_b));
    setWinnerId(m.winner_id ?? "");
    setMaps(
      m.map_scores?.length
        ? m.map_scores
        : [{ map: "Map 1", scoreA: 0, scoreB: 0 }]
    );
    setProofUrl(null);
    setProofMeta(null);
    setProofNotes("");
  };

  const uploadProof = async (file: File, previewUrl?: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("bucket", "match-proofs");
    if (activeMatch) form.append("matchId", activeMatch.id);
    const res = await fetch("/api/upload", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok) {
      pushToast({ type: "error", title: "Proof upload failed", description: data.error });
      return;
    }
    setProofUrl(data.url);
    setProofMeta({
      name: file.name,
      size: file.size,
      type: file.type,
      previewUrl,
    });
    pushToast({ type: "success", title: "Proof screenshot uploaded" });
  };

  const submitResult = async (finalize: boolean) => {
    if (!activeMatch) return;
    setBusy(true);
    try {
      const res = await fetch("/api/admin/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: activeMatch.id,
          scoreA: Number(scoreA),
          scoreB: Number(scoreB),
          winnerId: winnerId || null,
          mapScores: maps,
          proofImageUrl: proofUrl,
          proofNotes,
          finalize,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ type: "error", title: "Save failed", description: data.error });
        return;
      }
      pushToast({
        type: "success",
        title: finalize
          ? "Result finalized & bracket updated"
          : "Submitted for captain confirmation",
      });
      setActiveMatch(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {matches.map((m) => {
        const teamA = m.team_a_id ? teamsMap[m.team_a_id] ?? "TBD" : "TBD";
        const teamB = m.team_b_id ? teamsMap[m.team_b_id] ?? "TBD" : "TBD";

        return (
          <Card key={m.id} className="flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <span className="font-mono-tabular text-[13px] text-[var(--accent)]">
                {m.match_code}
              </span>
              <StatusPill status={m.status} />
            </div>

            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-display text-[24px] text-[var(--text)] truncate">
                  {teamA} <span className="text-[var(--muted)]">vs</span> {teamB}
                </p>
                <p className="font-mono-tabular text-[12px] text-[var(--muted)] mt-1">
                  CAPTAIN CONFIRMS: A={m.team_a_confirmed ? "YES" : "NO"} / B=
                  {m.team_b_confirmed ? "YES" : "NO"}
                </p>
              </div>
              <span className="font-mono-tabular text-[22px] font-medium text-[var(--text)] shrink-0">
                {m.score_a} - {m.score_b}
              </span>
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--border)]">
              <Button
                variant="secondary"
                disabled={!m.team_a_id || !m.team_b_id}
                onClick={() => openEditor(m)}
              >
                Enter / Finalize Score
              </Button>
            </div>
          </Card>
        );
      })}

      <Modal
        open={Boolean(activeMatch)}
        onClose={() => setActiveMatch(null)}
        title={`MATCH RESULT: ${activeMatch?.match_code ?? ""}`}
        subtitle="ENTER SCORES & UPLOAD PROOF"
        maxWidthClass="max-w-[640px]"
      >
        {activeMatch && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-4">
              <Input
                label={teamsMap[activeMatch.team_a_id ?? ""] ?? "Team A"}
                type="number"
                min={0}
                value={scoreA}
                onChange={(e) => setScoreA(e.target.value)}
              />
              <Input
                label={teamsMap[activeMatch.team_b_id ?? ""] ?? "Team B"}
                type="number"
                min={0}
                value={scoreB}
                onChange={(e) => setScoreB(e.target.value)}
              />
            </div>

            <Select
              label="Match Winner (Auto-inferred if blank)"
              value={winnerId}
              onChange={(e) => setWinnerId(e.target.value)}
              placeholder="Auto from series score"
              options={[
                ...(activeMatch.team_a_id
                  ? [
                      {
                        value: activeMatch.team_a_id,
                        label: teamsMap[activeMatch.team_a_id] ?? "Team A",
                      },
                    ]
                  : []),
                ...(activeMatch.team_b_id
                  ? [
                      {
                        value: activeMatch.team_b_id,
                        label: teamsMap[activeMatch.team_b_id] ?? "Team B",
                      },
                    ]
                  : []),
              ]}
            />

            {/* Per-Map Breakdown */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="label-caps text-[var(--muted)]">
                  MAP / GAME SCORES
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setMaps((prev) => [
                      ...prev,
                      { map: `Map ${prev.length + 1}`, scoreA: 0, scoreB: 0 },
                    ])
                  }
                  className="label-caps text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add Map
                </button>
              </div>
              {maps.map((mp, idx) => (
                <div key={idx} className="grid grid-cols-3 gap-2">
                  <Input
                    label="Map"
                    value={mp.map}
                    onChange={(e) =>
                      setMaps((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, map: e.target.value } : x
                        )
                      )
                    }
                  />
                  <Input
                    label="Score A"
                    type="number"
                    value={mp.scoreA}
                    onChange={(e) =>
                      setMaps((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, scoreA: Number(e.target.value) } : x
                        )
                      )
                    }
                  />
                  <Input
                    label="Score B"
                    type="number"
                    value={mp.scoreB}
                    onChange={(e) =>
                      setMaps((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, scoreB: Number(e.target.value) } : x
                        )
                      )
                    }
                  />
                </div>
              ))}
            </div>

            <FileUploader
              label="Match Result Proof Screenshot"
              helperText="Upload end-of-game scoreboard screenshot (JPG/PNG/PDF, max 5MB)"
              value={proofMeta}
              onFileSelect={(file, preview) => uploadProof(file, preview)}
            />

            <Input
              label="Referee Notes"
              value={proofNotes}
              onChange={(e) => setProofNotes(e.target.value)}
              placeholder="Optional overtime / technical pause summary"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)]">
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => submitResult(false)}
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Request Captain Confirm
              </Button>
              <Button loading={busy} onClick={() => submitResult(true)}>
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                Finalize & Advance Winner
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
