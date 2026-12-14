import type { ReactNode } from "react";

export type Tone = "ok" | "warn" | "crit" | "neutral" | "accent";

const chipTones: Record<Tone, string> = {
  ok: "bg-surface-2 text-ok",
  warn: "bg-surface-2 text-warn",
  crit: "bg-surface-2 text-crit",
  neutral: "bg-chip text-chip-fg",
  accent: "bg-accent-soft text-accent-text",
};

/** A small rounded label. Status shows as text colour on a quiet ground, never a filled block. */
export function Chip({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${chipTones[tone]}`}
    >
      {children}
    </span>
  );
}

const dotTones: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  crit: "bg-crit",
  neutral: "bg-muted",
  accent: "bg-accent",
};

/** A small status dot. Status colour lives here, never as a background fill. */
export function Dot({ tone = "neutral", pulse = false }: { tone?: Tone; pulse?: boolean }) {
  return (
    <span className="relative inline-flex size-[8px] shrink-0" aria-hidden="true">
      {pulse ? (
        <span
          className={`absolute inset-0 animate-ping rounded-full opacity-60 motion-reduce:hidden ${dotTones[tone]}`}
        />
      ) : null}
      <span className={`relative inline-block size-[8px] rounded-full ${dotTones[tone]}`} />
    </span>
  );
}
