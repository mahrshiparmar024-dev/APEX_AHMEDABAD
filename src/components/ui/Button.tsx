"use client";

import React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

interface BaseProps {
  variant?: ButtonVariant;
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
  children: React.ReactNode;
}

export type ButtonProps = BaseProps &
  React.ButtonHTMLAttributes<HTMLButtonElement>;

export type ButtonLinkProps = BaseProps & {
  href: string;
  target?: string;
  rel?: string;
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent)] text-[var(--accent-ink)] border-2 border-[var(--accent)] hover:shadow-[var(--shadow-hard)] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0 active:translate-y-0 active:shadow-none",
  secondary:
    "bg-transparent text-[var(--text)] border-2 border-[var(--text)] hover:bg-[var(--text)] hover:text-[var(--bg)] active:bg-[var(--surface-2)] active:text-[var(--text)]",
  ghost:
    "bg-transparent text-[var(--text)] border-2 border-transparent hover:underline underline-offset-4 active:text-[var(--accent)] px-2",
  danger:
    "bg-[var(--danger)] text-[var(--bg)] border-2 border-[var(--danger)] hover:bg-transparent hover:text-[var(--danger)] active:opacity-80",
};

const BASE_CLASSES =
  "relative inline-flex items-center justify-center gap-2 h-12 min-h-[48px] px-6 font-[var(--font-sans)] font-bold text-[14px] uppercase tracking-[0.06em] rounded-[var(--radius-sm)] transition-[background-color,color,border-color,transform,box-shadow] duration-[var(--duration-fast)] ease-out select-none cursor-pointer disabled:opacity-45 disabled:pointer-events-none whitespace-nowrap";

export function Button({
  variant = "primary",
  loading = false,
  fullWidth = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${
        fullWidth ? "w-full" : ""
      } ${className}`}
      {...rest}
    >
      <span className={loading ? "invisible inline-flex items-center gap-2" : "inline-flex items-center gap-2"}>
        {children}
      </span>
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <Loader2 className="w-5 h-5 animate-spin" strokeWidth={1.5} />
        </span>
      )}
    </button>
  );
}

export function ButtonLink({
  variant = "primary",
  fullWidth = false,
  className = "",
  href,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${
        fullWidth ? "w-full" : ""
      } ${className}`}
      {...rest}
    >
      {children}
    </Link>
  );
}
