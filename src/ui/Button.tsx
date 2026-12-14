import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";

export type Variant = "primary" | "accent" | "default" | "ghost";
type Size = "md" | "lg" | "sm";

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition " +
  "duration-200 disabled:cursor-not-allowed disabled:opacity-50 hover:-translate-y-px active:translate-y-0 " +
  "motion-reduce:hover:translate-y-0";

const variants: Record<Variant, string> = {
  // Ink button, as on desk.tasti.io: the strongest call on a page.
  primary:
    "bg-fg text-bg shadow-[0_10px_24px_-12px_rgba(18,22,21,.6)] hover:shadow-[0_16px_30px_-12px_rgba(18,22,21,.6)]",
  accent: "bg-accent text-accent-ink shadow-[0_10px_26px_-12px_var(--accent)] hover:brightness-105",
  default: "bg-surface text-fg shadow-[0_0_0_1px_var(--line)] hover:shadow-[0_0_0_1px_var(--muted)]",
  ghost: "text-muted hover:bg-surface-2 hover:text-fg",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-[13.5px]",
  md: "h-10 px-4 text-[14.5px]",
  lg: "h-12 px-5 text-[15.5px]",
};

export const buttonClass = (variant: Variant = "default", size: Size = "md", className = "") =>
  `${base} ${variants[variant]} ${sizes[size]} ${className}`;

export function Button({
  variant,
  size,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button type="button" className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; size?: Size }) {
  return <a className={buttonClass(variant, size, className)} {...props} />;
}
