import React from "react";

export interface TimelineEntry {
  id: string;
  day: string;
  timeIst: string;
  title: string;
  detail: string;
  venue: string;
}

export function Timeline({ items }: { items: TimelineEntry[] }) {
  return (
    <ol className="relative border-l-2 border-[var(--border)] ml-2 flex flex-col gap-8">
      {items.map((item, idx) => (
        <li key={item.id} className="relative pl-6">
          <span
            aria-hidden="true"
            className={`absolute -left-[7px] top-1.5 w-3 h-3 border-2 ${
              idx === 0
                ? "bg-[var(--accent)] border-[var(--accent)]"
                : "bg-[var(--bg)] border-[var(--text)]"
            }`}
          />
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <span className="font-mono-tabular text-[12px] uppercase text-[var(--accent)] font-medium">
              {item.day}
            </span>
            <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
              {item.timeIst}
            </span>
            <span className="font-mono-tabular text-[12px] text-[var(--muted)] border border-[var(--border)] px-2 py-0.5 rounded-[var(--radius-sm)]">
              {item.venue}
            </span>
          </div>
          <h3 className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
            {item.title}
          </h3>
          <p className="text-[14px] text-[var(--muted)] mt-1">{item.detail}</p>
        </li>
      ))}
    </ol>
  );
}
