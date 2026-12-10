"use client";

import React, { useState } from "react";
import { ZoomIn, ZoomOut, RotateCcw } from "lucide-react";
import { StatusPill, type PillStatus } from "./StatusPill";

export interface BracketMatchNodeData {
  id: string;
  matchCode: string;
  round: number;
  position: number;
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winnerSide: "a" | "b" | null;
  status: PillStatus;
  timeLabel: string;
}

export function BracketNode({
  match,
  onSelect,
}: {
  match: BracketMatchNodeData;
  onSelect?: (match: BracketMatchNodeData) => void;
}) {
  const isLive = match.status === "live";

  return (
    <button
      type="button"
      onClick={() => onSelect?.(match)}
      className={`w-[240px] text-left bg-[var(--surface)] rounded-[var(--radius-sm)] p-3 transition-colors cursor-pointer ${
        isLive
          ? "border-2 border-[var(--accent)] shadow-[var(--shadow-hard)]"
          : "border border-[var(--border)] hover:border-[var(--text)]"
      }`}
    >
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[var(--border)]">
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          {match.matchCode}
        </span>
        <StatusPill status={match.status} />
      </div>

      <div
        className={`flex items-center justify-between gap-2 py-1 pl-2 border-l-4 ${
          match.winnerSide === "a"
            ? "border-[var(--accent)] font-bold text-[var(--text)]"
            : "border-transparent text-[var(--text)]"
        }`}
      >
        <span className="font-display text-[18px] uppercase truncate">
          {match.teamAName}
        </span>
        <span className="font-mono-tabular text-[14px] shrink-0">
          {match.scoreA}
        </span>
      </div>

      <div
        className={`flex items-center justify-between gap-2 py-1 pl-2 border-l-4 ${
          match.winnerSide === "b"
            ? "border-[var(--accent)] font-bold text-[var(--text)]"
            : "border-transparent text-[var(--text)]"
        }`}
      >
        <span className="font-display text-[18px] uppercase truncate">
          {match.teamBName}
        </span>
        <span className="font-mono-tabular text-[14px] shrink-0">
          {match.scoreB}
        </span>
      </div>

      <p className="font-mono-tabular text-[12px] text-[var(--muted)] pt-2 mt-1 border-t border-[var(--border)]">
        {match.timeLabel}
      </p>
    </button>
  );
}

export function BracketBoard({
  rounds,
  onSelectMatch,
}: {
  rounds: Array<{ round: number; title: string; matches: BracketMatchNodeData[] }>;
  onSelectMatch?: (match: BracketMatchNodeData) => void;
}) {
  const [zoom, setZoom] = useState(1);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <span className="label-caps text-[var(--muted)]">
          SCROLL HORIZONTALLY TO INSPECT ROUNDS
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out bracket"
            className="h-9 w-9 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] rounded-[var(--radius-sm)] hover:border-[var(--text)] cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <span className="font-mono-tabular text-[12px] px-2 text-[var(--muted)]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in bracket"
            className="h-9 w-9 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] rounded-[var(--radius-sm)] hover:border-[var(--text)] cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            aria-label="Reset bracket zoom"
            className="h-9 w-9 inline-flex items-center justify-center border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] rounded-[var(--radius-sm)] hover:border-[var(--text)] cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="overflow-x-auto snap-x snap-mandatory border border-[var(--border)] bg-[var(--bg)] p-6 rounded-[var(--radius-sm)]">
        <div
          className="flex items-stretch gap-10 origin-top-left transition-transform duration-[var(--duration-fast)]"
          style={{ transform: `scale(${zoom})` }}
        >
          {rounds.map((col, colIdx) => {
            const hasNextRound = colIdx < rounds.length - 1;
            return (
              <div
                key={col.round}
                className="flex flex-col justify-around gap-6 snap-start shrink-0"
              >
                <div className="pb-2 border-b border-[var(--border)]">
                  <span className="label-caps text-[var(--accent)]">{col.title}</span>
                </div>
                <div className="flex flex-col justify-around gap-6 flex-1">
                  {col.matches.map((m) => {
                    const hasWinner = m.winnerSide !== null;
                    return (
                      <div key={m.id} className="relative flex items-center">
                        <BracketNode match={m} onSelect={onSelectMatch} />
                        {hasNextRound && (
                          <div
                            aria-hidden="true"
                            className={`w-10 h-[2px] ${
                              hasWinner ? "bg-[var(--accent)]" : "bg-[var(--border)]"
                            }`}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
