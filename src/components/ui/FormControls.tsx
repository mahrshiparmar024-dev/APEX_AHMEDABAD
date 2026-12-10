"use client";

import React, { useId } from "react";
import { AlertCircle, ChevronDown } from "lucide-react";

interface FieldWrapperProps {
  id: string;
  label: string;
  helperText?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}

function FieldWrapper({
  id,
  label,
  helperText,
  error,
  required,
  children,
}: FieldWrapperProps) {
  const helperId = helperText ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;

  return (
    <div className="flex flex-col gap-1.5 w-full">
      <label
        htmlFor={id}
        className="label-caps text-[var(--text)] flex items-center gap-1"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[var(--accent)]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--danger)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-[12px] text-[var(--muted)]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL_BASE =
  "w-full bg-[var(--surface)] text-[var(--text)] border border-[var(--border)] rounded-[var(--radius-sm)] px-3 text-[16px] font-[var(--font-sans)] placeholder:text-[var(--muted)] transition-colors duration-[var(--duration-fast)] hover:border-[var(--muted)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] focus-visible:outline-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  function Input({ id, label, helperText, error, required, className = "", ...props }, ref) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const describedBy =
      [error ? `${fieldId}-error` : "", helperText ? `${fieldId}-helper` : ""]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
      <FieldWrapper
        id={fieldId}
        label={label}
        helperText={helperText}
        error={error}
        required={required}
      >
        <input
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${CONTROL_BASE} h-12 min-h-[48px] ${
            error ? "border-[var(--danger)]" : ""
          } ${className}`}
          {...props}
        />
      </FieldWrapper>
    );
  }
);

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { id, label, helperText, error, required, className = "", rows = 4, ...props },
    ref
  ) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const describedBy =
      [error ? `${fieldId}-error` : "", helperText ? `${fieldId}-helper` : ""]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
      <FieldWrapper
        id={fieldId}
        label={label}
        helperText={helperText}
        error={error}
        required={required}
      >
        <textarea
          ref={ref}
          id={fieldId}
          rows={rows}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${CONTROL_BASE} py-3 min-h-[96px] ${
            error ? "border-[var(--danger)]" : ""
          } ${className}`}
          {...props}
        />
      </FieldWrapper>
    );
  }
);

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  helperText?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    {
      id,
      label,
      helperText,
      error,
      required,
      options,
      placeholder,
      className = "",
      ...props
    },
    ref
  ) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;
    const describedBy =
      [error ? `${fieldId}-error` : "", helperText ? `${fieldId}-helper` : ""]
        .filter(Boolean)
        .join(" ") || undefined;

    return (
      <FieldWrapper
        id={fieldId}
        label={label}
        helperText={helperText}
        error={error}
        required={required}
      >
        <div className="relative w-full">
          <select
            ref={ref}
            id={fieldId}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={`${CONTROL_BASE} h-12 min-h-[48px] appearance-none pr-10 ${
              error ? "border-[var(--danger)]" : ""
            } ${className}`}
            {...props}
          >
            {placeholder && <option value="">{placeholder}</option>}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                {opt.label}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-5 h-5 text-[var(--muted)] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </div>
      </FieldWrapper>
    );
  }
);
