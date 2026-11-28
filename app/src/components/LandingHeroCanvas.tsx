"use client";

import { FlickeringGrid } from "@/components/ui/flickering-grid";

export function LandingHeroCanvas() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#F5F5F5]"
    >
      {/* Magic UI Flickering Grid with soft outer radial edge mask */}
      <div
        className="absolute inset-0"
        style={{
          maskImage:
            "radial-gradient(ellipse 92% 84% at 50% 34%, rgba(0, 0, 0, 1) 42%, rgba(0, 0, 0, 0.45) 78%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 92% 84% at 50% 34%, rgba(0, 0, 0, 1) 42%, rgba(0, 0, 0, 0.45) 78%, transparent 100%)",
        }}
      >
        <FlickeringGrid
          squareSize={4}
          gridGap={6}
          color="#A1A1AA"
          maxOpacity={0.18}
          flickerChance={0.08}
          className="h-full w-full"
        />
      </div>

      {/* Soft center paper radial fade so the hero headline stays crisp and readable */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 54% 38% at 50% 21%, rgba(245, 245, 245, 0.94) 0%, rgba(245, 245, 245, 0.72) 52%, rgba(245, 245, 245, 0) 100%)",
        }}
      />

      {/* Clean bottom dissolve into #F5F5F5 */}
      <div
        className="absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            "linear-gradient(to bottom, rgba(245, 245, 245, 0) 0%, #F5F5F5 100%)",
        }}
      />
    </div>
  );
}
