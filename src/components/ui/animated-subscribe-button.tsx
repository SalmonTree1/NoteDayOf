"use client";

import { AnimatePresence, motion } from "framer-motion";

// MagicUI "Animated Subscribe Button" adapted to our theme tokens.
// Used for yearly action check-offs: idle -> done slides in with a check mark.
export function AnimatedSubscribeButton({
  label,
  doneLabel,
  done,
  onClick,
  disabled = false,
  className = "",
}: {
  label: string;
  doneLabel: string;
  done: boolean;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={done}
      className={`relative inline-flex h-6 shrink-0 items-center justify-center overflow-hidden whitespace-nowrap rounded-full px-2 font-mono text-[10px] transition duration-150 hover:scale-[1.04] active:scale-[0.98] focus-visible:outline-1 focus-visible:outline-faint disabled:pointer-events-none disabled:opacity-50 sm:text-[11px] ${
        done ? "bg-pill text-ink" : "bg-accent text-white hover:bg-accent-hover"
      } ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.span
            key="done"
            initial={{ y: -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 14, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="flex items-center gap-1"
          >
            <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M3 8.5l3.2 3.2L13 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {doneLabel}
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ y: -14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 14, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}
