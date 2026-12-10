"use client";

import React, { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

interface OverlayProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

function useNativeDialog(
  dialogRef: React.RefObject<HTMLDialogElement | null>,
  open: boolean,
  onClose: () => void
) {
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [dialogRef, open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      onClose();
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dialogRef, onClose]);
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = "max-w-[560px]",
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  useNativeDialog(dialogRef, open, onClose);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`m-auto w-[calc(100vw-32px)] ${maxWidthClass} bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] rounded-[var(--radius-sm)] p-0`}
    >
      <div className="flex items-start justify-between gap-4 p-6 border-b border-[var(--border)]">
        <div>
          {subtitle && (
            <p className="label-caps text-[var(--muted)] mb-1">{subtitle}</p>
          )}
          <h1 id={titleId} className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
            {title}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close modal"
          className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--text)] rounded-[var(--radius-sm)] shrink-0 cursor-pointer"
        >
          <X className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <div className="p-6 max-h-[75dvh] overflow-y-auto">{children}</div>
    </dialog>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = "max-w-[520px]",
}: OverlayProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  useNativeDialog(dialogRef, open, onClose);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`ml-auto mr-0 my-0 h-dvh max-h-dvh w-full ${maxWidthClass} bg-[var(--surface)] text-[var(--text)] border-l border-[var(--border)] rounded-none p-0`}
    >
      <div className="h-full flex flex-col">
        <div className="flex items-start justify-between gap-4 p-6 border-b border-[var(--border)] shrink-0">
          <div>
            {subtitle && (
              <p className="label-caps text-[var(--muted)] mb-1">{subtitle}</p>
            )}
            <h1 id={titleId} className="font-display text-[length:var(--text-xl)] text-[var(--text)]">
              {title}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close panel"
            className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--text)] rounded-[var(--radius-sm)] shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <div className="p-6 flex-1 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
}
