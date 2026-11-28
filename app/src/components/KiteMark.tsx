export interface KiteMarkProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  tone?: "light" | "cobalt";
}

export function KiteMark({
  size = 24,
  showWordmark = true,
  subtitle,
  tone = "light",
}: KiteMarkProps) {
  const isCobalt = tone === "cobalt";

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={
          isCobalt
            ? "inline-flex shrink-0 items-center justify-center rounded-lg border border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-[0_1px_2px_rgba(29,78,216,0.22)]"
            : "inline-flex shrink-0 items-center justify-center rounded-md border border-[#18181B] bg-[#18181B] text-[#F5F5F5]"
        }
        style={{ width: size + 8, height: size + 8 }}
        aria-hidden="true"
      >
        <svg
          width={size - 5}
          height={size - 5}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 2.5L20.5 10.5L12 21.5L3.5 10.5L12 2.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M12 2.5V21.5M3.5 10.5H20.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeOpacity="0.72"
          />
        </svg>
      </span>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span
            className={
              isCobalt
                ? "font-editorial text-[22px] tracking-[-0.025em] text-[#18181B]"
                : "font-editorial text-[21px] tracking-[-0.02em] text-[#18181B]"
            }
          >
            Kite
          </span>
          {subtitle && (
            <span className="mt-0.5 text-[12px] font-medium text-[#52525B]">
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
