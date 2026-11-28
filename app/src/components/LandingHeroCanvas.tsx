"use client";

import { FlickeringGrid } from "@/components/ui/flickering-grid";

export function LandingHeroCanvas() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#F5F5F5]"
    >
      {/* Architectural blueprint line-art background aligned so side columns frame kite-wrap rails */}
      <div className="absolute inset-y-0 left-1/2 w-full max-w-[1520px] -translate-x-1/2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/hero-architecture.jpg"
          alt=""
          className="h-full w-full select-none object-cover object-[center_74%] opacity-[0.88]"
        />

        {/* Soft lateral edge blend into #F5F5F5 on ultrawide viewports */}
        <div
          className="absolute inset-y-0 left-0 hidden w-20 2xl:block"
          style={{
            background:
              "linear-gradient(to right, #F5F5F5 0%, rgba(245, 245, 245, 0) 100%)",
          }}
        />
        <div
          className="absolute inset-y-0 right-0 hidden w-20 2xl:block"
          style={{
            background:
              "linear-gradient(to left, #F5F5F5 0%, rgba(245, 245, 245, 0) 100%)",
          }}
        />
      </div>

      {/* Whisper-light center-only top wash so side architectural columns continue unbroken behind transparent nav */}
      <div
        className="absolute inset-x-0 top-0 h-24"
        style={{
          background:
            "radial-gradient(ellipse 52% 100% at 50% 0%, rgba(245, 245, 245, 0.36) 0%, rgba(245, 245, 245, 0) 100%)",
        }}
      />

      {/* Soft #F5F5F5 center radial mist to frame editorial typography with crisp contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 56% 52% at 50% 44%, rgba(245, 245, 245, 0.86) 0%, rgba(245, 245, 245, 0.52) 46%, rgba(245, 245, 245, 0) 78%)",
        }}
      />

      {/* Subtle Cobalt FlickeringGrid softly masked toward edges and bottom dissolve */}
      <div
        className="absolute inset-0"
        style={{
          maskImage:
            "radial-gradient(ellipse 84% 74% at 50% 40%, rgba(0, 0, 0, 1) 34%, rgba(0, 0, 0, 0.42) 70%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 84% 74% at 50% 40%, rgba(0, 0, 0, 1) 34%, rgba(0, 0, 0, 0.42) 70%, transparent 100%)",
        }}
      >
        <FlickeringGrid
          squareSize={4}
          gridGap={6}
          color="#1D4ED8"
          maxOpacity={0.1}
          flickerChance={0.22}
          className="h-full w-full"
        />
      </div>

      {/* Gentle animated concentric SVG rings centered behind hero headline */}
      <svg
        className="absolute left-1/2 top-[44%] h-[820px] w-[1240px] -translate-x-1/2 -translate-y-1/2"
        viewBox="0 0 1240 820"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle
          cx="620"
          cy="410"
          r="150"
          stroke="#1D4ED8"
          strokeOpacity="0.13"
          strokeWidth="1"
          className="kite-ripple-ring kite-ripple-ring-1"
        />
        <circle
          cx="620"
          cy="410"
          r="250"
          stroke="#1D4ED8"
          strokeOpacity="0.1"
          strokeWidth="1"
          className="kite-ripple-ring kite-ripple-ring-2"
        />
        <g className="kite-ripple-ring kite-ripple-ring-3">
          <circle
            cx="620"
            cy="410"
            r="360"
            stroke="#1D4ED8"
            strokeOpacity="0.08"
            strokeWidth="1"
            strokeDasharray="4 6"
            className="kite-ripple-orbit"
          />
        </g>
        <circle
          cx="620"
          cy="410"
          r="480"
          stroke="#1D4ED8"
          strokeOpacity="0.055"
          strokeWidth="1"
          className="kite-ripple-ring kite-ripple-ring-4"
        />
        <circle
          cx="620"
          cy="410"
          r="600"
          stroke="#1D4ED8"
          strokeOpacity="0.035"
          strokeWidth="1"
          className="kite-ripple-ring kite-ripple-ring-5"
        />
      </svg>

      {/* Smooth multi-stop dissolve into #F5F5F5 right above live vault preview */}
      <div
        className="absolute inset-x-0 bottom-0 h-28 sm:h-32 lg:h-36"
        style={{
          background:
            "linear-gradient(to bottom, rgba(245, 245, 245, 0) 0%, rgba(245, 245, 245, 0.22) 28%, rgba(245, 245, 245, 0.62) 60%, rgba(245, 245, 245, 0.92) 84%, #F5F5F5 100%)",
        }}
      />
    </div>
  );
}
