import type { HTMLAttributes, ReactNode } from "react";

/** A white card with a 1px line and a soft long shadow. No borders, no gradients. */
export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`card ${className}`} {...props} />;
}

/** One figure with a label above and an optional note below. The value is set in mono. */
export function Stat({
  label,
  value,
  note,
  className = "",
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">{label}</span>
      <strong className="num truncate text-[clamp(20px,2.4vw,26px)] font-semibold leading-tight tracking-[-0.02em]">
        {value}
      </strong>
      {note ? <span className="text-[12.5px] text-muted">{note}</span> : null}
    </div>
  );
}
