import type { CSSProperties } from "react";

/** Stagger for .fade-up and friends: sets the --d custom property the keyframes read. */
export const delay = (ms: number): CSSProperties => ({ "--d": `${ms}ms` }) as CSSProperties;

/** Set any CSS custom properties on an element. */
export const vars = (v: Record<`--${string}`, string | number>): CSSProperties => v as CSSProperties;
