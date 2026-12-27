"use client";

import { useEffect, useRef } from "react";

// MagicUI "Flickering Grid" — a canvas of gently flickering dots.
// Colors come from src/index.css tokens, so it adapts to light/dark mode.
export function FlickeringGrid({
  squareSize = 8,
  gridGap = 8,
  className = "",
}: {
  squareSize?: number;
  gridGap?: number;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cell = squareSize + gridGap;
    let width = 0;
    let height = 0;
    let squares: { x: number; y: number; alpha: number; speed: number }[] = [];
    let frame = 0;

    function color() {
      const styles = getComputedStyle(document.documentElement);
      return (styles.getPropertyValue("--color-faint").trim() || "#71717a").replace(/^#/, "");
    }

    function setup() {
      const dpr = window.devicePixelRatio || 1;
      width = canvas!.parentElement?.clientWidth ?? window.innerWidth;
      height = canvas!.parentElement?.clientHeight ?? 280;
      canvas!.width = width * dpr;
      canvas!.height = height * dpr;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      squares = [];
      for (let x = 0; x < width; x += cell) {
        for (let y = 0; y < height; y += cell) {
          squares.push({
            x,
            y,
            alpha: Math.random() * 0.12,
            speed: (Math.random() * 0.012 + 0.002) * (Math.random() > 0.5 ? 1 : -1),
          });
        }
      }
    }

    function draw() {
      ctx!.clearRect(0, 0, width, height);
      const hex = color();
      const r = parseInt(hex.slice(0, 2), 16) || 113;
      const g = parseInt(hex.slice(2, 4), 16) || 113;
      const b = parseInt(hex.slice(4, 6), 16) || 122;
      for (const s of squares) {
        if (!reduced) {
          s.alpha += s.speed;
          if (s.alpha <= 0 || s.alpha >= 0.16) s.speed *= -1;
        }
        // Fade out toward the edges for a calm editorial footer.
        const edgeX = Math.min(s.x, width - s.x) / (width * 0.25);
        const edgeY = Math.min(s.y, height - s.y) / (height * 0.35);
        const edge = Math.max(0, Math.min(1, Math.min(edgeX, edgeY)));
        ctx!.beginPath();
        ctx!.arc(s.x + squareSize / 2, s.y + squareSize / 2, 1.5, 0, Math.PI * 2);
        ctx!.fillStyle = `rgba(${r}, ${g}, ${b}, ${(s.alpha * edge).toFixed(3)})`;
        ctx!.fill();
      }
      if (!reduced) frame = requestAnimationFrame(draw);
    }

    setup();
    draw();
    window.addEventListener("resize", setup);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", setup);
    };
  }, [squareSize, gridGap]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`absolute inset-0 h-full w-full ${className}`} />;
}
