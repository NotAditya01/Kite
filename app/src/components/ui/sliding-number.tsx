"use client";

import { useMemo } from "react";
import { motion, useReducedMotion } from "motion/react";

export interface SlidingNumberProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

function DigitReel({ digit }: { digit: number }) {
  return (
    <span
      className="relative inline-block h-[1.15em] w-[0.62em] overflow-hidden align-baseline"
      aria-hidden="true"
    >
      <motion.span
        className="flex flex-col items-center leading-[1.15em]"
        initial={false}
        animate={{ y: `-${digit * 10}%` }}
        transition={{
          type: "spring",
          stiffness: 270,
          damping: 28,
          mass: 0.7,
        }}
      >
        {DIGITS.map((d) => (
          <span
            key={d}
            className="flex h-[1.15em] items-center justify-center leading-[1.15em]"
          >
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

export function SlidingNumber({
  value,
  prefix = "",
  suffix = "",
  decimals = 2,
  className = "",
}: SlidingNumberProps) {
  const prefersReducedMotion = useReducedMotion();

  const formatted = useMemo(() => {
    const safe = Number.isFinite(value) ? value : 0;
    const abs = Math.abs(safe);
    const fixed = abs.toFixed(decimals);
    const [intPart, fracPart] = fixed.split(".");
    const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const sign = safe < 0 ? "-" : "";
    const core =
      decimals > 0 && fracPart !== undefined
        ? `${withCommas}.${fracPart}`
        : withCommas;
    return `${sign}${prefix}${core}${suffix}`;
  }, [value, prefix, suffix, decimals]);

  if (prefersReducedMotion) {
    return (
      <span className={`inline-flex items-baseline tabular-nums ${className}`}>
        {formatted}
      </span>
    );
  }

  // Key digit slots from the right so inserting a thousands comma doesn't reset lower digits
  const chars = formatted.split("");
  const totalLen = chars.length;

  return (
    <span
      className={`inline-flex items-baseline tabular-nums ${className}`}
      aria-label={formatted}
    >
      <span className="sr-only">{formatted}</span>
      {chars.map((char, idx) => {
        const fromRight = totalLen - idx;
        if (char >= "0" && char <= "9") {
          return <DigitReel key={`d-${fromRight}`} digit={Number(char)} />;
        }
        return (
          <span
            key={`c-${fromRight}-${char}`}
            aria-hidden="true"
            className="inline-block leading-[1.15em]"
          >
            {char}
          </span>
        );
      })}
    </span>
  );
}
