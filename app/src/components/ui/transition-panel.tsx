"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export interface SlidingTabItem<T extends string> {
  id: T;
  label: string;
}

export interface SlidingTabsProps<T extends string> {
  tabs: readonly SlidingTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  layoutId: string;
  ariaLabel: string;
  className?: string;
}

export function SlidingTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  layoutId,
  ariaLabel,
  className = "",
}: SlidingTabsProps<T>) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative grid grid-cols-3 rounded-[10px] border border-[#E4E4E7] bg-[#F5F5F5] p-0.5 ${className}`}
    >
      {tabs.map((tab) => {
        const active = activeId === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative z-10 cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium whitespace-nowrap transition-colors duration-150 sm:px-3.5 sm:text-[13px] ${
              active ? "text-[#1D4ED8]" : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 420, damping: 34 }
                }
                className="absolute inset-0 -z-10 rounded-[8px] border border-[#E4E4E7] bg-white shadow-[0_1px_2px_rgba(24,24,27,0.06)]"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface TransitionPanelProps {
  activeKey: string;
  children: ReactNode;
  className?: string;
}

export function TransitionPanel({
  activeKey,
  children,
  className = "",
}: TransitionPanelProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={activeKey}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
