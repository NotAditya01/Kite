"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface LandingRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}

export function LandingReveal({
  children,
  className = "",
  delayMs = 0,
}: LandingRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reducedMotion || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.unobserve(entry.target);
          }
        }
      },
      {
        threshold: 0.12,
        rootMargin: "0px 0px -48px 0px",
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-visible={visible}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`kite-reveal ${className}`}
    >
      {children}
    </div>
  );
}
