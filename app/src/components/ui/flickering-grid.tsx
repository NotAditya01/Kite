"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export interface FlickeringGridProps {
  squareSize?: number;
  gridGap?: number;
  flickerChance?: number;
  color?: string;
  width?: number;
  height?: number;
  className?: string;
  maxOpacity?: number;
}

function parseColorToRgbaPrefix(color: string): string {
  const trimmed = color.trim();

  // Fast-path hex parsing (#RGB or #RRGGBB) so SSR and client match cleanly
  const hexMatch = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(trimmed);
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) {
      hex = `${hex[0]}${hex[0]}${hex[1]}${hex[1]}${hex[2]}${hex[2]}`;
    }
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, `;
  }

  if (typeof window !== "undefined") {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = trimmed;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data);
      return `rgba(${r}, ${g}, ${b}, `;
    }
  }

  return "rgba(161, 161, 170, ";
}

function deterministicSquareOpacity(
  col: number,
  row: number,
  maxOpacity: number
): number {
  const hash = Math.sin(col * 12.9898 + row * 78.233) * 43758.5453;
  const normalized = hash - Math.floor(hash);
  return (0.18 + normalized * 0.62) * maxOpacity;
}

export function FlickeringGrid({
  squareSize = 4,
  gridGap = 6,
  flickerChance = 0.08,
  color = "#A1A1AA",
  width,
  height,
  className = "",
  maxOpacity = 0.18,
}: FlickeringGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isInView, setIsInView] = useState(true);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });

  const rgbaPrefix = useMemo(() => parseColorToRgbaPrefix(color), [color]);

  const setupCanvas = useCallback(
    (
      canvas: HTMLCanvasElement,
      targetWidth: number,
      targetHeight: number,
      reducedMotion: boolean
    ) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(targetWidth * dpr));
      canvas.height = Math.max(1, Math.floor(targetHeight * dpr));
      canvas.style.width = `${targetWidth}px`;
      canvas.style.height = `${targetHeight}px`;

      const step = squareSize + gridGap;
      const cols = Math.ceil(targetWidth / step);
      const rows = Math.ceil(targetHeight / step);
      const squares = new Float32Array(cols * rows);

      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const idx = i * rows + j;
          squares[idx] = reducedMotion
            ? deterministicSquareOpacity(i, j, maxOpacity)
            : Math.random() * maxOpacity;
        }
      }

      return { cols, rows, squares, dpr };
    },
    [squareSize, gridGap, maxOpacity]
  );

  const updateSquares = useCallback(
    (squares: Float32Array, deltaTime: number) => {
      const threshold = flickerChance * deltaTime;
      for (let i = 0; i < squares.length; i++) {
        if (Math.random() < threshold) {
          squares[i] = Math.random() * maxOpacity;
        }
      }
    },
    [flickerChance, maxOpacity]
  );

  const drawGrid = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      canvasWidth: number,
      canvasHeight: number,
      cols: number,
      rows: number,
      squares: Float32Array,
      dpr: number
    ) => {
      ctx.clearRect(0, 0, canvasWidth, canvasHeight);
      const step = (squareSize + gridGap) * dpr;
      const size = squareSize * dpr;

      for (let i = 0; i < cols; i++) {
        for (let j = 0; j < rows; j++) {
          const opacity = squares[i * rows + j];
          if (opacity <= 0.001) continue;
          ctx.fillStyle = `${rgbaPrefix}${opacity.toFixed(3)})`;
          ctx.fillRect(i * step, j * step, size, size);
        }
      }
    },
    [rgbaPrefix, squareSize, gridGap]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reducedMotion = motionQuery.matches;
    let animationFrameId = 0;
    let gridParams = setupCanvas(
      canvas,
      width ?? container.clientWidth,
      height ?? container.clientHeight,
      reducedMotion
    );

    const updateCanvasSize = () => {
      const nextWidth = width ?? container.clientWidth;
      const nextHeight = height ?? container.clientHeight;
      if (nextWidth <= 0 || nextHeight <= 0) return;

      setCanvasSize({ width: nextWidth, height: nextHeight });
      gridParams = setupCanvas(canvas, nextWidth, nextHeight, reducedMotion);
      drawGrid(
        ctx,
        canvas.width,
        canvas.height,
        gridParams.cols,
        gridParams.rows,
        gridParams.squares,
        gridParams.dpr
      );
    };

    updateCanvasSize();

    let lastTime = 0;
    const animate = (time: number) => {
      if (!isInView || reducedMotion) return;

      const deltaTime = lastTime ? Math.min((time - lastTime) / 1000, 0.1) : 0;
      lastTime = time;

      if (deltaTime > 0) {
        updateSquares(gridParams.squares, deltaTime);
      }

      drawGrid(
        ctx,
        canvas.width,
        canvas.height,
        gridParams.cols,
        gridParams.rows,
        gridParams.squares,
        gridParams.dpr
      );

      animationFrameId = requestAnimationFrame(animate);
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      cancelAnimationFrame(animationFrameId);
      lastTime = 0;
      updateCanvasSize();
      if (!reducedMotion && isInView) {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      updateCanvasSize();
    });
    resizeObserver.observe(container);

    const intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0 }
    );
    intersectionObserver.observe(canvas);

    motionQuery.addEventListener("change", handleMotionChange);

    if (isInView && !reducedMotion) {
      animationFrameId = requestAnimationFrame(animate);
    }

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      motionQuery.removeEventListener("change", handleMotionChange);
    };
  }, [setupCanvas, updateSquares, drawGrid, width, height, isInView]);

  return (
    <div
      ref={containerRef}
      className={`pointer-events-none h-full w-full ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none block"
        style={{
          width: canvasSize.width > 0 ? canvasSize.width : "100%",
          height: canvasSize.height > 0 ? canvasSize.height : "100%",
        }}
      />
    </div>
  );
}
