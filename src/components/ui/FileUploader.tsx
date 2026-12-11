"use client";

import React, { useId, useRef, useState } from "react";
import Image from "next/image";
import { AlertCircle, FileText, Trash2, Upload } from "lucide-react";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);
const MAX_BYTES = 5 * 1024 * 1024;

export interface UploadedFileMeta {
  name: string;
  size: number;
  type: string;
  previewUrl?: string;
}

export function FileUploader({
  label,
  helperText = "JPG, PNG, or PDF up to 5MB.",
  value,
  error: externalError,
  disabled = false,
  onFileSelect,
  onRemove,
}: {
  label: string;
  helperText?: string;
  value?: UploadedFileMeta | null;
  error?: string;
  disabled?: boolean;
  onFileSelect: (file: File, previewUrl?: string) => void;
  onRemove?: () => void;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const error = externalError ?? localError;

  const validateAndEmit = (file: File) => {
    setLocalError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setLocalError("Invalid file type. Upload JPG, PNG, or PDF only.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setLocalError("File exceeds 5MB limit.");
      return;
    }
    const previewUrl = file.type.startsWith("image/")
      ? URL.createObjectURL(file)
      : undefined;
    onFileSelect(file, previewUrl);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="label-caps text-[var(--text)]">{label}</span>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (disabled) return;
          const file = e.dataTransfer.files?.[0];
          if (file) validateAndEmit(file);
        }}
        className={`border border-dashed rounded-[var(--radius-sm)] p-4 bg-[var(--surface)] transition-colors ${
          disabled
            ? "border-[var(--border)] opacity-60 cursor-not-allowed"
            : dragging
            ? "border-[var(--accent)] bg-[var(--surface-2)]"
            : error
            ? "border-[var(--danger)]"
            : "border-[var(--border)] hover:border-[var(--text)]"
        }`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          disabled={disabled}
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          className="visually-hidden"
          onChange={(e) => {
            if (disabled) return;
            const file = e.target.files?.[0];
            if (file) validateAndEmit(file);
          }}
        />

        {value ? (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {value.previewUrl ? (
                <Image
                  src={value.previewUrl}
                  alt={`Preview of ${value.name}`}
                  width={48}
                  height={48}
                  unoptimized
                  className="w-12 h-12 object-cover border border-[var(--border)] rounded-[var(--radius-sm)] shrink-0"
                />
              ) : (
                <div className="w-12 h-12 bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center rounded-[var(--radius-sm)] shrink-0">
                  <FileText className="w-5 h-5 text-[var(--accent)]" strokeWidth={1.5} aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-[14px] font-medium text-[var(--text)] truncate">
                  {value.name}
                </p>
                <p className="font-mono-tabular text-[12px] text-[var(--muted)]">
                  {(value.size / 1024).toFixed(1)} KB
                </p>
              </div>
            </div>
            {onRemove && !disabled && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove ${value.name}`}
                className="h-10 w-10 inline-flex items-center justify-center border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] hover:border-[var(--danger)] rounded-[var(--radius-sm)] cursor-pointer shrink-0"
              >
                <Trash2 className="w-4 h-4" strokeWidth={1.5} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <label
            htmlFor={disabled ? undefined : inputId}
            aria-disabled={disabled}
            className={`flex flex-col sm:flex-row items-center justify-between gap-3 py-2 ${
              disabled ? "cursor-not-allowed" : "cursor-pointer"
            }`}
          >
            <div className="flex items-center gap-3">
              <Upload className="w-5 h-5 text-[var(--accent)] shrink-0" strokeWidth={1.5} aria-hidden="true" />
              <div>
                <p className="text-[14px] font-semibold text-[var(--text)]">
                  Click or drop College ID file
                </p>
                <p className="text-[12px] text-[var(--muted)]">{helperText}</p>
              </div>
            </div>
            <span className="label-caps border border-[var(--border)] px-3 py-2 rounded-[var(--radius-sm)] text-[var(--text)]">
              SELECT FILE
            </span>
          </label>
        )}
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-[12px] text-[var(--danger)]">
          <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
