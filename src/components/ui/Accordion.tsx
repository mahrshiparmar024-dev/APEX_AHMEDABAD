"use client";

import React, { useEffect, useRef } from "react";
import { Minus, Plus } from "lucide-react";

export interface AccordionItem {
  id: string;
  question: string;
  answer: string;
}

export function Accordion({
  items,
  groupName = "faq-group",
}: {
  items: AccordionItem[];
  groupName?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (Object.hasOwn(HTMLDetailsElement.prototype, "name")) return;

    // Fallback for browsers without native <details name="..."> exclusive behavior
    const onToggle = (e: Event) => {
      const target = e.target;
      if (!(target instanceof HTMLDetailsElement) || !target.open) return;
      for (const el of container.querySelectorAll<HTMLDetailsElement>("details")) {
        if (el !== target) el.open = false;
      }
    };
    container.addEventListener("toggle", onToggle, { capture: true });
    return () => container.removeEventListener("toggle", onToggle, { capture: true });
  }, []);

  return (
    <div ref={containerRef} className="flex flex-col border-t border-[var(--border)]">
      {items.map((item) => (
        <details
          key={item.id}
          name={groupName}
          className="group border-b border-[var(--border)]"
        >
          <summary className="list-none flex items-center justify-between gap-4 py-5 cursor-pointer select-none text-[var(--text)] hover:text-[var(--accent)] transition-colors [&::-webkit-details-marker]:hidden">
            <span className="font-display text-[length:var(--text-lg)] uppercase tracking-[0.01em] text-left">
              {item.question}
            </span>
            <span className="shrink-0 text-[var(--accent)]" aria-hidden="true">
              <Plus className="w-5 h-5 group-open:hidden" strokeWidth={1.5} />
              <Minus className="w-5 h-5 hidden group-open:block" strokeWidth={1.5} />
            </span>
          </summary>
          <div className="pb-6 pr-8 text-[16px] text-[var(--muted)] leading-[1.6]">
            <p>{item.answer}</p>
          </div>
        </details>
      ))}
    </div>
  );
}
