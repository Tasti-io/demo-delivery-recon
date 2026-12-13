import { useEffect, useState } from "react";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/**
 * Count from 0 to `target` over `ms`, easing out. Returns the target straight away when
 * counting is off or the visitor prefers reduced motion. The final frame is exactly the
 * target, so a counted figure never settles one cent away from the real one.
 */
export function useCountUp(target: number, enabled = true, ms = 800): number {
  const [value, setValue] = useState(() => (enabled && !prefersReducedMotion() ? 0 : target));

  useEffect(() => {
    if (!enabled || prefersReducedMotion()) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3;
      setValue(t >= 1 ? target : target * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled, ms]);

  return value;
}
