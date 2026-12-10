import React from "react";
import { Check } from "lucide-react";

export interface StepItem {
  number: string;
  label: string;
}

export function Stepper({
  steps,
  currentStep,
  onSelectStep,
}: {
  steps: StepItem[];
  currentStep: number;
  onSelectStep?: (stepIndex: number) => void;
}) {
  return (
    <nav aria-label="Registration progress" className="w-full">
      <ol className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {steps.map((step, index) => {
          const stepNum = index + 1;
          const isCurrent = stepNum === currentStep;
          const isCompleted = stepNum < currentStep;
          const clickable = Boolean(onSelectStep && isCompleted);

          return (
            <li
              key={step.number}
              aria-current={isCurrent ? "step" : undefined}
              className={`border rounded-[var(--radius-sm)] p-3 flex items-center gap-3 transition-colors ${
                isCurrent
                  ? "bg-[var(--accent)] text-[var(--accent-ink)] border-[var(--accent)]"
                  : isCompleted
                  ? "bg-[var(--surface-2)] text-[var(--text)] border-[var(--text)]"
                  : "bg-[var(--surface)] text-[var(--muted)] border-[var(--border)]"
              }`}
            >
              <span
                className={`w-7 h-7 inline-flex items-center justify-center font-mono-tabular text-[12px] font-medium border rounded-[var(--radius-sm)] shrink-0 ${
                  isCurrent
                    ? "border-[var(--accent-ink)] bg-[var(--accent-ink)] text-[var(--accent)]"
                    : isCompleted
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]"
                    : "border-[var(--border)] text-[var(--muted)]"
                }`}
              >
                {isCompleted ? (
                  <Check className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                ) : (
                  step.number
                )}
              </span>

              {clickable ? (
                <button
                  type="button"
                  onClick={() => onSelectStep?.(stepNum)}
                  className="text-left label-caps underline underline-offset-4 cursor-pointer"
                >
                  {step.label}
                </button>
              ) : (
                <span className="label-caps truncate">{step.label}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
