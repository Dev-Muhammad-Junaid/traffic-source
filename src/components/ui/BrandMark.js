import { useId } from 'react';

/**
 * The Widgetsflow Analytics mark (option A, "Signal dot"): a striped ink disc
 * with a red signal dot on its shoulder. Ink follows `currentColor` and the
 * paper ring follows --surface, so it flips with the light and dark themes.
 * public/favicon.svg is the same drawing with fixed colours; keep them in step.
 */
export default function BrandMark({ size = 16, className, title }) {
  const stripes = `sp-mark-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const label = title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true };
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      focusable="false"
      style={{ flexShrink: 0, display: 'block' }}
      {...label}
    >
      <defs>
        <pattern id={stripes} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="10" fill="currentColor" />
        </pattern>
      </defs>
      <circle cx="28" cy="36" r="24" fill={`url(#${stripes})`} />
      <circle cx="28" cy="36" r="24" fill="none" stroke="currentColor" strokeWidth="3" />
      <circle cx="48" cy="16" r="11" fill="var(--sp-accent, #ed0000)" stroke="var(--surface, #f7f5e4)" strokeWidth="4" />
    </svg>
  );
}
