"use client";

import { useEffect, useState } from "react";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+";

// MagicUI "Hyper Text" — decodes random glyphs into the final title on load.
export function HyperText({ text, className = "" }: { text: string; className?: string }) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(text);
      return;
    }
    let current = 0;
    const timer = setInterval(() => {
      current += 0.55;
      const resolved = Math.floor(current);
      setDisplay(
        text
          .split("")
          .map((char, i) => {
            if (char === " " || i < resolved) return char;
            return GLYPHS[Math.floor(Math.random() * GLYPHS.length)] ?? char;
          })
          .join(""),
      );
      if (resolved >= text.length) {
        clearInterval(timer);
        setDisplay(text);
      }
    }, 28);
    return () => clearInterval(timer);
  }, [text]);

  return (
    <span aria-label={text} className={className}>
      <span aria-hidden="true">{display}</span>
    </span>
  );
}
