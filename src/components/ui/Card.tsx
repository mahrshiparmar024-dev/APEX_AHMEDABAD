import React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  children: React.ReactNode;
}

export function Card({
  interactive = false,
  className = "",
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={`bg-[var(--surface)] border border-[var(--border)] rounded-[var(--radius-sm)] p-6 transition-colors duration-[var(--duration-fast)] ${
        interactive ? "hover:border-[var(--text)]" : ""
      } ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
