import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { AllMetricsResponse, CricketFormat, FORMAT_CONFIG, MatchInput } from "../types/cricket";

interface ProjectInfoModalProps {
  metrics: AllMetricsResponse;
  metricsSource: "live" | "saved";
  initialFormat: CricketFormat;
  reducedMotion: boolean;
  onClose: () => void;
}

const FEATURE_LABELS: Record<keyof MatchInput, string> = {
  runs: "Runs",
  striker: "Striker",
  wickets: "Wickets",
  overs: "Overs",
  non_striker: "Non-Striker",
};

export const ProjectInfoModal: React.FC<ProjectInfoModalProps> = ({
  metrics,
  metricsSource,
  initialFormat,
  reducedMotion,
  onClose,
}) => {
  const [selectedFmt, setSelectedFmt] = useState<CricketFormat>(initialFormat);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const activeMetrics = metrics[selectedFmt];
  const sortedImportances = (
    Object.entries(activeMetrics.feature_importances) as Array<[keyof MatchInput, number]>
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-info-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
        transition={{ duration: 0.18 }}
        className="pixel-wood-panel w-full max-w-3xl p-2 sm:p-3"
      >
        <div className="pixel-cream-sheet max-h-[85vh] overflow-y-auto p-3.5 sm:p-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-[#cbbd99] pb-3">
            <div>
              <span className="font-pixel text-[8px] text-[#166534]">
                PROJECT DOSSIER · {metricsSource === "live" ? "LIVE /METRICS" : "SAVED METRICS"}
              </span>
              <h2 id="project-info-title" className="mt-1 font-pixel text-xs sm:text-sm text-[#1f241c]">
                Cricket Score Predictor (Crease Master)
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4b4231]">
                Predicts the final 1st-innings total from a live mid-innings match state.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <a
                href="https://github.com/gannamanenideepak/Cricket_score_predictor"
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-[34px] items-center border-2 border-[#14532d] bg-[#22c55e] px-2.5 py-1 font-pixel text-[8px] text-[#052e16] hover:bg-[#4ade80] focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                GitHub ↗
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close project details"
                className="flex min-h-[34px] min-w-[34px] items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] px-2 font-pixel text-[10px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                ×
              </button>
            </div>
          </div>

          {/* Model & Stack */}
          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <h3 className="font-pixel text-[8px] text-[#265917]">MODEL</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#332d21]">
                Random Forest regression (80 trees, max depth 16), inputs scaled with StandardScaler.
                Three separate models: IPL, T20I, ODI.
              </p>
            </div>
            <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <h3 className="font-pixel text-[8px] text-[#265917]">STACK</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#332d21]">
                Python, Scikit-learn, Pandas, NumPy, Matplotlib, FastAPI, Streamlit (original app),
                React + Vite + Tailwind.
              </p>
            </div>
          </div>

          {/* Results Table */}
          <div className="mt-3.5 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
            <h3 className="font-pixel text-[8px] text-[#265917]">EVALUATION RESULTS</h3>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[420px] font-mono text-xs">
                <thead>
                  <tr className="border-b-2 border-[#cbbd99] text-[#4b4231]">
                    <th className="py-1.5 pr-2 text-left">Format</th>
                    <th className="py-1.5 pr-2 text-left">R²</th>
                    <th className="py-1.5 pr-2 text-left">±10 Runs</th>
                    <th className="py-1.5 pr-2 text-left">±20 Runs</th>
                    <th className="py-1.5 text-left">MAE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6dcc0] text-[#1f241c]">
                  {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => {
                    const row = metrics[fmt];
                    return (
                      <tr key={fmt}>
                        <td className="py-1.5 pr-2 font-bold text-[#166534]">
                          {FORMAT_CONFIG[fmt].shortLabel}
                        </td>
                        <td className="py-1.5 pr-2">{row.r2}%</td>
                        <td className="py-1.5 pr-2">{row.acc10}%</td>
                        <td className="py-1.5 pr-2">{row.acc20}%</td>
                        <td className="py-1.5">{row.mae} runs</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Feature Importance */}
          <div className="mt-3.5 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-pixel text-[8px] text-[#265917]">FEATURE IMPORTANCE</h3>
              <div className="flex gap-1">
                {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setSelectedFmt(fmt)}
                    className={`border-2 px-2 py-0.5 font-pixel text-[7px] ${
                      selectedFmt === fmt
                        ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                        : "border-[#cbbd99] bg-[#e6dcc0] text-[#4b4231]"
                    }`}
                  >
                    {FORMAT_CONFIG[fmt].shortLabel}
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-2.5 space-y-1.5">
              {sortedImportances.map(([feature, weight]) => {
                const pct = Math.round(weight * 1000) / 10;
                return (
                  <div key={feature} className="grid grid-cols-[90px_1fr_48px] items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[#1f241c]">
                      {FEATURE_LABELS[feature]}
                    </span>
                    <div className="h-3.5 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
                      <div
                        className="h-full bg-[#16a34a] transition-all duration-300"
                        style={{ width: `${Math.min(100, pct * 2.4)}%` }}
                      />
                    </div>
                    <span className="text-right font-mono text-xs font-bold text-[#166534]">
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dataset & Limitations */}
          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <h3 className="font-pixel text-[8px] text-[#265917]">CRICSHEET DATA</h3>
              <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] text-[#332d21]">
                <li>• IPL: {FORMAT_CONFIG.ipl.datasetNote}</li>
                <li>• T20I: {FORMAT_CONFIG.t20.datasetNote}</li>
                <li>• ODI: {FORMAT_CONFIG.odi.datasetNote}</li>
              </ul>
            </div>
            <div className="border-2 border-amber-500/60 bg-amber-50 p-3">
              <h3 className="font-pixel text-[8px] text-amber-900">LIMITATIONS</h3>
              <p className="mt-1.5 text-xs text-amber-950">
                Trained on historical data (modern scoring rates are underrepresented), and the
                estimated range is a simple heuristic band around the prediction.
              </p>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
