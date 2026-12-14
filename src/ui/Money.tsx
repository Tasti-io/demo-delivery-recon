import { formatCents } from "../core/money.js";
import { useCountUp } from "./use-count-up";

/** Integer cents as dollars, in mono with tabular figures. Optionally counts up on arrival. */
export function Money({
  cents,
  count = false,
  className = "",
}: {
  cents: number | null | undefined;
  count?: boolean;
  className?: string;
}) {
  const shown = useCountUp(cents ?? 0, count && cents != null);
  return <span className={`num ${className}`}>{cents == null ? "" : formatCents(shown)}</span>;
}

/** A whole number that counts up on arrival. */
export function Count({ value, className = "" }: { value: number; className?: string }) {
  const shown = useCountUp(value, true);
  return <span className={`num ${className}`}>{Math.round(shown).toLocaleString("en-CA")}</span>;
}
