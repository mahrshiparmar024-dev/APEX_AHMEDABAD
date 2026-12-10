import React from "react";
import { StatusPill, type PillStatus } from "./StatusPill";

export interface MatchCardProps {
  matchCode: string;
  roundLabel: string;
  timeLabel: string;
  status: PillStatus;
  teamAName: string;
  teamBName: string;
  scoreA: number;
  scoreB: number;
  winnerSide?: "a" | "b" | null;
  gameLabel?: string;
  onClick?: () => void;
  compact?: boolean;
}

export function MatchCard({
  matchCode,
  roundLabel,
  timeLabel,
  status,
  teamAName,
  teamBName,
  scoreA,
  scoreB,
  winnerSide = null,
  gameLabel,
  onClick,
  compact = false,
}: MatchCardProps) {
  const isLive = status === "live";
  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`w-full text-left bg-[var(--surface)] rounded-[var(--radius-sm)] transition-colors duration-[var(--duration-fast)] ${
        isLive
          ? "border-2 border-[var(--accent)] shadow-[var(--shadow-hard)]"
          : "border border-[var(--border)] hover:border-[var(--text)]"
      } ${onClick ? "cursor-pointer" : ""} ${compact ? "p-3" : "p-4"}`}
    >
      {/* Centre Meta Row */}
      <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--border)]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-tabular text-[12px] text-[var(--text)] font-medium">
            {matchCode}
          </span>
          {gameLabel && (
            <span className="font-mono-tabular text-[12px] text-[var(--muted)] truncate">
              / {gameLabel}
            </span>
          )}
        </div>
        <StatusPill status={status} />
      </div>

      {/* Team A Row */}
      <div
        className={`flex items-center justify-between gap-3 py-1.5 pl-2.5 border-l-4 ${
          winnerSide === "a"
            ? "border-[var(--accent)] font-bold text-[var(--text)]"
            : "border-transparent text-[var(--text)]"
        }`}
      >
        <span className="font-display text-[20px] tracking-[0.01em] uppercase truncate">
          {teamAName}
        </span>
        <span className="font-mono-tabular text-[18px] font-medium shrink-0">
          {scoreA}
        </span>
      </div>

      {/* Team B Row */}
      <div
        className={`flex items-center justify-between gap-3 py-1.5 pl-2.5 border-l-4 ${
          winnerSide === "b"
            ? "border-[var(--accent)] font-bold text-[var(--text)]"
            : "border-transparent text-[var(--text)]"
        }`}
      >
        <span className="font-display text-[20px] tracking-[0.01em] uppercase truncate">
          {teamBName}
        </span>
        <span className="font-mono-tabular text-[18px] font-medium shrink-0">
          {scoreB}
        </span>
      </div>

      {/* Footer Meta */}
      <div className="flex items-center justify-between gap-2 pt-2.5 mt-2 border-t border-[var(--border)] text-[12px] font-mono-tabular text-[var(--muted)]">
        <span className="uppercase">{roundLabel}</span>
        <span>{timeLabel}</span>
      </div>
    </Wrapper>
  );
}
