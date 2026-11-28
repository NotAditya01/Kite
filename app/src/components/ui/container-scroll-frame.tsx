"use client";

import { useRef, type ReactNode } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";

export interface ContainerScrollFrameProps {
  children: ReactNode;
  className?: string;
}

export function ContainerScrollFrame({
  children,
  className = "",
}: ContainerScrollFrameProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "start 0.24"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 170,
    damping: 26,
    mass: 0.45,
  });

  const rotateX = useTransform(smoothProgress, [0, 1], [6.5, 0]);
  const scale = useTransform(smoothProgress, [0, 1], [0.978, 1]);
  const translateY = useTransform(smoothProgress, [0, 1], [14, 0]);

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <div
      ref={containerRef}
      style={{ perspective: "1200px" }}
      className={className}
    >
      <motion.div
        style={{
          rotateX,
          scale,
          y: translateY,
          transformOrigin: "center top",
        }}
        className="will-change-transform"
      >
        {children}
      </motion.div>
    </div>
  );
}
