/** A placeholder in the shape of the content it stands for. Pulses; still under reduced motion. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`skeleton block ${className}`} />;
}
