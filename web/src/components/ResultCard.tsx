import React from "react";
import { motion } from "framer-motion";
import { PredictResponse } from "../types/cricket";

interface ResultCardProps {
  prediction: PredictResponse | null;
  source: "saved-example" | "live-api" | null;
  predictState: "idle" | "warming" | "loading" | "success" | "error";
  errorMessage: string | null;
  onRetry: () => void;
  reducedMotion: boolean;
}

export const ResultCard: React.FC<ResultCardProps> = ({
  prediction,
  source,
  predictState,
  errorMessage,
  onRetry,
  reducedMotion,
}) => {
  if (predictState === "warming" || predictState === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="border-4 border-[#2d5a34] bg-[#162118] p-4 text-[#f4edd8] shadow-[0_6px_0_rgba(0,0,0,0.45)]"
      >
        <div className="flex items-center gap-3">
          <span className="inline-block h-4 w-4 animate-spin border-2 border-yellow-300 border-t-transparent" />
          <div>
            <p className="font-pixel text-[9px] text-yellow-300">
              {predictState === "warming" ? "WAKING FREE-TIER SERVER" : "RUNNING RANDOM FOREST"}
            </p>
            <p className="mt-1 text-xs text-emerald-100">
              The bowler is still lacing up... first prediction can take up to 40 seconds.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (predictState === "error" && errorMessage) {
    return (
      <div
        role="alert"
        className="border-4 border-red-600 bg-[#2a1215] p-4 text-[#fee2e2] shadow-[0_6px_0_rgba(0,0,0,0.45)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-pixel text-[9px] text-red-300">STADIUM LINK TIMED OUT</p>
            <p className="mt-1 text-xs">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[38px] border-2 border-red-300 bg-red-600 px-3 py-1.5 font-pixel text-[9px] text-white hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-yellow-400"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!prediction) return null;

  return (
    <motion.div
      aria-live="polite"
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="border-4 border-[#2d5a34] bg-[#162118] p-3.5 text-[#f4edd8] shadow-[0_6px_0_rgba(0,0,0,0.45)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#26422b] pb-2">
        <div>
          <p className="font-pixel text-[10px] text-yellow-300">
            Projected to finish on {prediction.predicted}
          </p>
          <p className="mt-0.5 text-xs text-emerald-200">
            Estimated range: <strong className="font-mono">{prediction.min_score}–{prediction.max_score}</strong> runs
          </p>
        </div>
        <span
          className={`border px-2 py-0.5 font-pixel text-[7px] ${
            source === "saved-example"
              ? "border-amber-400/70 bg-amber-950/60 text-amber-200"
              : "border-emerald-400/70 bg-emerald-950/60 text-emerald-300"
          }`}
        >
          {source === "saved-example" ? "Saved example from the model" : "Live API prediction"}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="border border-[#26422b] bg-[#0e1710] p-2">
          <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Current RR</div>
          <div className="font-mono text-sm font-bold text-white">{prediction.crr.toFixed(2)}</div>
        </div>
        <div className="border border-[#26422b] bg-[#0e1710] p-2">
          <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Proj @ CRR</div>
          <div className="font-mono text-sm font-bold text-white">{prediction.crr_projection}</div>
        </div>
        <div className="border border-[#26422b] bg-[#0e1710] p-2">
          <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Req / Rem Ov</div>
          <div className="font-mono text-sm font-bold text-emerald-300">
            {prediction.runs_per_remaining_over.toFixed(2)}
          </div>
        </div>
        <div className="border border-[#26422b] bg-[#0e1710] p-2">
          <div className="text-[10px] uppercase tracking-wider text-[#94a3b8]">Balls Left</div>
          <div className="font-mono text-sm font-bold text-yellow-300">{prediction.balls_left}</div>
        </div>
      </div>
    </motion.div>
  );
};
