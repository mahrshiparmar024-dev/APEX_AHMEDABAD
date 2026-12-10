import React from "react";
import { AlertTriangle, Inbox } from "lucide-react";
import { Button } from "./Button";

export function LoadingSkeleton({
  rows = 3,
  heightClass = "h-16",
}: {
  rows?: number;
  heightClass?: string;
}) {
  return (
    <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={`w-full ${heightClass} bg-[var(--surface-2)] rounded-[var(--radius-sm)] animate-skeleton`}
        />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  message,
  actionLabel,
  onAction,
}: {
  icon?: React.ReactNode;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-sm)] p-8 flex flex-col items-center justify-center text-center gap-4">
      <div className="text-[var(--muted)]" aria-hidden="true">
        {icon ?? <Inbox className="w-8 h-8" strokeWidth={1.5} />}
      </div>
      <p className="text-[16px] text-[var(--text)]">{message}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  message = "Unable to load this section right now.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[var(--surface)] border border-[var(--danger)] rounded-[var(--radius-sm)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-center gap-3">
        <AlertTriangle
          className="w-5 h-5 text-[var(--danger)] shrink-0"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <p className="text-[14px] text-[var(--text)]">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
