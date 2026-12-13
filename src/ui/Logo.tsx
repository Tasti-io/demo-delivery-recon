// The Tasti mark, as in Tasti Desk (components/ui/logo.tsx): a ring with a rounded bite
// taken out at the top right, and the teal dot. One even-odd shape, so it scales cleanly
// and follows the theme (the ring is the text colour, the dot is the only accent).
export const MARK_PATH =
  "M371.85 207.06A129.5 129.5 0 1 1 295.21 128.34A100.5 100.5 0 0 0 371.85 207.06Z" +
  "M347.96 230.63A100.25 100.25 0 1 1 271.01 151.58A130 130 0 0 0 347.96 230.63Z";
export const MARK_VIEWBOX = "116 110 276 276";
export const MARK_DOT = { cx: 363.93, cy: 141.28, r: 24.6 };

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox={MARK_VIEWBOX} aria-hidden="true">
      <path d={MARK_PATH} fill="var(--fg)" fillRule="evenodd" />
      <circle {...MARK_DOT} fill="var(--accent)" />
    </svg>
  );
}
