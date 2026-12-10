"use client";

import React, { useId, useRef } from "react";

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
}

export interface TabsProps {
  ariaLabel: string;
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  children?: React.ReactNode;
}

export function Tabs({
  ariaLabel,
  items,
  activeId,
  onChange,
  children,
}: TabsProps) {
  const baseId = useId();
  const listRef = useRef<HTMLDivElement | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = items.findIndex((t) => t.id === activeId);
    if (idx === -1) return;
    let nextIdx = idx;
    if (e.key === "ArrowRight") {
      nextIdx = (idx + 1) % items.length;
    } else if (e.key === "ArrowLeft") {
      nextIdx = (idx - 1 + items.length) % items.length;
    } else if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = items.length - 1;
    } else {
      return;
    }
    e.preventDefault();
    const nextItem = items[nextIdx];
    onChange(nextItem.id);
    const btn = listRef.current?.querySelector<HTMLButtonElement>(
      `#${CSS.escape(`${baseId}-tab-${nextItem.id}`)}`
    );
    btn?.focus();
  };

  return (
    <div className="flex flex-col gap-6">
      <div
        ref={listRef}
        role="tablist"
        aria-label={ariaLabel}
        onKeyDown={handleKeyDown}
        className="flex items-center gap-6 overflow-x-auto border-b border-[var(--border)]"
      >
        {items.map((item) => {
          const selected = item.id === activeId;
          return (
            <button
              key={item.id}
              id={`${baseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(item.id)}
              className={`relative pb-3 pt-1 font-[var(--font-sans)] font-bold text-[14px] uppercase tracking-[0.08em] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                selected
                  ? "text-[var(--accent)]"
                  : "text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                {item.label}
                {item.badge !== undefined && (
                  <span className="font-mono-tabular text-[12px] text-[var(--muted)]">
                    [{item.badge}]
                  </span>
                )}
              </span>
              {selected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--accent)]"
                />
              )}
            </button>
          );
        })}
      </div>
      {children}
    </div>
  );
}
