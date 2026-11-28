export interface KiteMarkProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  tone?: "light" | "cobalt" | "inverse";
}

export function KiteMark({
  size = 24,
  showWordmark = true,
  subtitle,
  tone = "light",
}: KiteMarkProps) {
  const isCobalt = tone === "cobalt";
  const isInverse = tone === "inverse";

  const badgeClass = isInverse
    ? "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[7px] border border-white/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.18)] transition-colors duration-200"
    : "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[7px] border border-[#E4E4E7] bg-white shadow-[0_1px_2px_rgba(24,24,27,0.06)] transition-colors duration-200";

  const wordmarkClass = isInverse
    ? "font-editorial text-[22px] tracking-[-0.025em] text-white transition-colors duration-200"
    : isCobalt
      ? "font-editorial text-[22px] tracking-[-0.025em] text-[#18181B] transition-colors duration-200"
      : "font-editorial text-[21px] tracking-[-0.02em] text-[#18181B] transition-colors duration-200";

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={badgeClass}
        style={{ width: size + 8, height: size + 8 }}
        aria-hidden="true"
      >
        <img
          src="/kite-logo.png"
          alt=""
          className="h-full w-full object-contain p-0.5"
        />
      </span>
      {showWordmark && (
        <span className="flex flex-col leading-none">
          <span className={wordmarkClass}>Kite</span>
          {subtitle && (
            <span
              className={
                isInverse
                  ? "mt-0.5 text-[12px] font-medium text-blue-100/90"
                  : "mt-0.5 text-[12px] font-medium text-[#52525B]"
              }
            >
              {subtitle}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
