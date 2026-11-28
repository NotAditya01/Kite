/**
 * Self-contained MIT SMIL animated double-check SVG icon
 * Inspired by Material Line Icons (line-md:check-all).
 * Pure SVG + SMIL <animate> — zero JS or CSS dependencies.
 */
export interface AnimatedCheckIconProps {
  className?: string;
  size?: number;
  "aria-label"?: string;
}

export function AnimatedCheckIcon({
  className,
  size = 16,
  "aria-label": ariaLabel,
}: AnimatedCheckIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={ariaLabel ? undefined : true}
      aria-label={ariaLabel}
      role={ariaLabel ? "img" : undefined}
    >
      <path
        d="M1.75 12.75L6.5 17.5L17 7"
        strokeDasharray={24}
        strokeDashoffset={24}
      >
        <animate
          fill="freeze"
          attributeName="stroke-dashoffset"
          dur="0.35s"
          values="24;0"
        />
      </path>
      <path
        d="M11.5 16.5L12.5 17.5L22.25 7.75"
        strokeDasharray={18}
        strokeDashoffset={18}
      >
        <animate
          fill="freeze"
          attributeName="stroke-dashoffset"
          begin="0.2s"
          dur="0.3s"
          values="18;0"
        />
      </path>
    </svg>
  );
}
