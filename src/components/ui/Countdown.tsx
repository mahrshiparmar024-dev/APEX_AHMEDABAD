"use client";

import React, { useEffect, useState } from "react";

interface TimeParts {
  days: string;
  hours: string;
  minutes: string;
  seconds: string;
  expired: boolean;
}

export function computeRemaining(targetIso: string, now: number): TimeParts {
  const target = Date.parse(targetIso);
  const diff = Number.isFinite(target) ? Math.max(0, target - now) : 0;
  if (diff === 0) {
    return { days: "00", hours: "00", minutes: "00", seconds: "00", expired: true };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  return {
    days: String(days).padStart(2, "0"),
    hours: String(hours).padStart(2, "0"),
    minutes: String(minutes).padStart(2, "0"),
    seconds: String(seconds).padStart(2, "0"),
    expired: false,
  };
}

export function Countdown({
  targetIso,
  label,
  initialNow,
}: {
  targetIso: string;
  label: string;
  initialNow?: number;
}) {
  // The serialized server snapshot is also used for the first browser render.
  // Standalone callers get a deterministic placeholder until the first tick.
  const [parts, setParts] = useState<TimeParts>(() => initialNow === undefined
    ? { days: "--", hours: "--", minutes: "--", seconds: "--", expired: false }
    : computeRemaining(targetIso, initialNow));

  useEffect(() => {
    const id = setInterval(() => {
      setParts(computeRemaining(targetIso, Date.now()));
    }, 1000);
    return () => clearInterval(id);
  }, [targetIso]);

  const blocks = [
    { key: "DAYS", value: parts.days },
    { key: "HOURS", value: parts.hours },
    { key: "MIN", value: parts.minutes },
    { key: "SEC", value: parts.seconds },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="label-caps text-[var(--accent)]">{label}</span>
        <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
          IST (UTC+05:30)
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {blocks.map((block) => (
          <div
            key={block.key}
            className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-sm)] p-4 sm:p-6 flex flex-col items-start justify-between"
          >
            <span
              key={block.value}
              className="font-display font-black text-[length:var(--text-2xl)] text-[var(--text)] tabular-nums leading-none animate-digit"
            >
              {block.value}
            </span>
            <span className="font-mono-tabular text-[12px] uppercase text-[var(--muted)] mt-2 tracking-[0.12em]">
              {block.key}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
