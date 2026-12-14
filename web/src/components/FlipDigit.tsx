import React, { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface FlipDigitProps {
  value: string | number;
  highlight?: boolean;
  reducedMotion?: boolean;
  size?: "sm" | "md";
  staggerDigits?: boolean;
  onFlip?: () => void;
}

// Painted hanging number plates that blend directly into the stadium scoreboard recesses
export const FlipDigit: React.FC<FlipDigitProps> = ({
  value,
  highlight = false,
  reducedMotion = false,
  size = "sm",
  staggerDigits = false,
  onFlip,
}) => {
  const str = String(value);
  const prevRef = useRef(str);

  useEffect(() => {
    if (str !== prevRef.current) {
      prevRef.current = str;
      onFlip?.();
    }
  }, [str, onFlip]);

  const chars = str.split("");

  return (
    <div
      className={`inline-flex items-center justify-center gap-[1px] font-pixel leading-none ${
        size === "md" ? "text-[9px] sm:text-[12px] md:text-[14px]" : "text-[8px] sm:text-[10px] md:text-[12px]"
      }`}
    >
      {chars.map((ch, idx) => (
        <div
          key={`${idx}-${chars.length}`}
          className="relative inline-flex items-center justify-center overflow-hidden border border-[#5b4631] bg-[#2a2f28]/90 px-[3px] py-[2px] shadow-[inset_0_2px_3px_rgba(0,0,0,0.65)]"
          style={{ perspective: "180px" }}
        >
          {/* Subtle plate hinge line */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-1/2 h-[1px] bg-black/35"
          />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={`${idx}-${ch}`}
              initial={reducedMotion ? false : { rotateX: -85, opacity: 0.4, y: -2 }}
              animate={{ rotateX: 0, opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { rotateX: 75, opacity: 0 }}
              transition={{
                duration: reducedMotion ? 0 : 0.2,
                delay: reducedMotion || !staggerDigits ? 0 : idx * 0.08,
                ease: "easeOut",
              }}
              className={`relative z-10 inline-block ${
                highlight
                  ? "text-[#fef08a] drop-shadow-[0_0_5px_rgba(254,240,138,0.45)]"
                  : "text-[#f4edd8] drop-shadow-[0_0_4px_rgba(244,237,216,0.3)]"
              }`}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
};
