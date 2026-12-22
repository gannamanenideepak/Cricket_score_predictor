import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { fetchComparison } from "../api/client";
import {
  AllMetricsResponse,
  MatchInput,
  SAVED_T20_COMPARISON,
  T20ComparisonResponse,
} from "../types/cricket";

interface ProjectInfoModalProps {
  metrics: AllMetricsResponse;
  metricsSource: "live" | "saved";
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
  reducedMotion,
  onClose,
}) => {
  const [comparison, setComparison] = useState<T20ComparisonResponse>(SAVED_T20_COMPARISON);
  const [compSource, setCompSource] = useState<"live" | "saved">("saved");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    fetchComparison(8000).then((data) => {
      if (!cancelled && data && data.algorithms.length > 0) {
        setComparison(data);
        setCompSource("live");
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const iplMetrics = metrics.ipl;
  const sortedImportances = (
    Object.entries(iplMetrics.feature_importances) as Array<[keyof MatchInput, number]>
  ).sort((a, b) => b[1] - a[1]);

  const maxMae = Math.max(...comparison.algorithms.map((a) => a.mae), 1);
  const maxRmse = Math.max(...comparison.algorithms.map((a) => a.rmse), 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-info-title"
      className="safe-pad-x fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-3"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
        transition={{ duration: 0.18 }}
        className="pixel-wood-panel flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col p-1.5 sm:max-h-[calc(100dvh-1.5rem)] sm:p-2"
      >
        <div className="pixel-cream-sheet min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          {/* Header (no GitHub link/button) */}
          <div className="flex items-start justify-between gap-2 border-b-2 border-[#cbbd99] pb-3">
            <div className="min-w-0 flex-1">
              <span className="font-pixel text-[8px] text-[#166534]">
                PROJECT DOSSIER ·{" "}
                {compSource === "live" || metricsSource === "live"
                  ? "LIVE /COMPARISON"
                  : "VERIFIED BENCHMARK"}
              </span>
              <h2
                id="project-info-title"
                className="mt-1 font-pixel text-[10px] sm:text-sm text-[#1f241c]"
              >
                Cricket Score Predictor (Crease Master)
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#4b4231]">
                Predicts the final 1st-innings IPL T20 total from a live mid-innings match state.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close project details"
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] px-2 font-pixel text-[10px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              ×
            </button>
          </div>

          {/* Prediction Models */}
          <div className="mt-3.5">
            <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <h3 className="font-pixel text-[8px] text-[#265917]">3 PREDICTION MODELS</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#332d21]">
                Switch live between <strong>Sequence LSTM</strong> (20-ball window + stadium
                over-by-over run rates + last 5 overs), <strong>Random Forest</strong> (80 trees,
                max depth 16), and <strong>Linear Regression</strong> (OLS baseline).
              </p>
            </div>
          </div>

          {/* 3-Model Comparison Table */}
          <div className="mt-3.5 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-pixel text-[8px] text-[#265917]">
                3-MODEL COMPARISON (UNSEEN MATCH SPLIT)
              </h3>
              <span className="font-mono text-[10px] text-[#4b4231]">
                {comparison.test_samples.toLocaleString()} held-out test rows
              </span>
            </div>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[460px] font-mono text-xs">
                <thead>
                  <tr className="border-b-2 border-[#cbbd99] text-[#4b4231]">
                    <th className="whitespace-nowrap py-1.5 pr-2 text-left">Model</th>
                    <th className="whitespace-nowrap py-1.5 pr-2 text-right">R²</th>
                    <th className="whitespace-nowrap py-1.5 pr-2 text-right">RMSE</th>
                    <th className="whitespace-nowrap py-1.5 pr-2 text-right">MAE</th>
                    <th className="whitespace-nowrap py-1.5 pr-2 text-right">±10 Runs</th>
                    <th className="whitespace-nowrap py-1.5 text-right">±20 Runs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e6dcc0] text-[#1f241c]">
                  {comparison.algorithms.map((algo) => (
                    <tr
                      key={algo.id}
                      className={algo.is_active ? "bg-emerald-50/80 font-semibold" : ""}
                    >
                      <td className="py-1.5 pr-2">
                        <span className={algo.is_active ? "font-bold text-[#166534]" : ""}>
                          {algo.name}
                        </span>
                        {algo.is_active && (
                          <span className="ml-1.5 inline-block border border-[#14532d] bg-[#22c55e] px-1 font-pixel text-[6px] text-[#052e16]">
                            BEST R²
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pr-2 text-right font-bold text-[#166534]">
                        {algo.r2.toFixed(2)}%
                      </td>
                      <td className="py-1.5 pr-2 text-right">{algo.rmse.toFixed(2)}</td>
                      <td className="py-1.5 pr-2 text-right">{algo.mae.toFixed(2)}</td>
                      <td className="py-1.5 pr-2 text-right">{algo.acc10.toFixed(2)}%</td>
                      <td className="py-1.5 text-right">{algo.acc20.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Visual Horizontal Bar Charts for R², RMSE, and MAE */}
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {/* R² */}
              <div className="border border-[#cbbd99] bg-[#f4edd8] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[7px] text-[#265917]">R² SCORE (%)</span>
                  <span className="font-mono text-[10px] text-[#4b4231]">Higher better</span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {comparison.algorithms.map((algo) => (
                    <div key={algo.id}>
                      <div className="flex justify-between font-mono text-[10px]">
                        <span className="truncate pr-1 text-[#1f241c]">{algo.name}</span>
                        <span className="font-bold text-[#166534]">{algo.r2.toFixed(2)}%</span>
                      </div>
                      <div className="mt-0.5 h-2.5 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
                        <div
                          className={`h-full transition-all duration-300 ${
                            algo.is_active ? "bg-[#16a34a]" : "bg-[#64748b]"
                          }`}
                          style={{ width: `${Math.min(100, algo.r2)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* RMSE */}
              <div className="border border-[#cbbd99] bg-[#f4edd8] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[7px] text-[#265917]">RMSE (RUNS)</span>
                  <span className="font-mono text-[10px] text-[#4b4231]">Lower better</span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {comparison.algorithms.map((algo) => (
                    <div key={algo.id}>
                      <div className="flex justify-between font-mono text-[10px]">
                        <span className="truncate pr-1 text-[#1f241c]">{algo.name}</span>
                        <span className="font-bold text-[#9f1239]">{algo.rmse.toFixed(2)}</span>
                      </div>
                      <div className="mt-0.5 h-2.5 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
                        <div
                          className={`h-full transition-all duration-300 ${
                            algo.is_active ? "bg-[#16a34a]" : "bg-[#be123c]"
                          }`}
                          style={{ width: `${Math.min(100, (algo.rmse / maxRmse) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* MAE */}
              <div className="border border-[#cbbd99] bg-[#f4edd8] p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-pixel text-[7px] text-[#265917]">MAE (RUNS)</span>
                  <span className="font-mono text-[10px] text-[#4b4231]">Lower better</span>
                </div>
                <div className="mt-2 space-y-1.5">
                  {comparison.algorithms.map((algo) => (
                    <div key={algo.id}>
                      <div className="flex justify-between font-mono text-[10px]">
                        <span className="truncate pr-1 text-[#1f241c]">{algo.name}</span>
                        <span className="font-bold text-[#b45309]">{algo.mae.toFixed(2)}</span>
                      </div>
                      <div className="mt-0.5 h-2.5 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
                        <div
                          className={`h-full transition-all duration-300 ${
                            algo.is_active ? "bg-[#16a34a]" : "bg-[#d97706]"
                          }`}
                          style={{ width: `${Math.min(100, (algo.mae / maxMae) * 100)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Feature Importance (IPL RF Base Features) */}
          <div className="mt-3.5 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
            <h3 className="font-pixel text-[8px] text-[#265917]">
              BASE FEATURE IMPORTANCE (RANDOM FOREST)
            </h3>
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

          {/* Data & Limitations */}
          <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
            <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
              <h3 className="font-pixel text-[8px] text-[#265917]">CRICSHEET DATASET</h3>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-[#332d21]">
                <li>• Combined IPL &amp; T20I ball-by-ball dataset: 781 matches, 95,981 rows.</li>
                <li>• Trained on matches up to 2017 (2008–2017 IPL &amp; 2005–2009 T20I).</li>
                <li>• Split by match (624 train / 157 unseen test) to prevent ball-level leakage.</li>
              </ul>
            </div>
            <div className="border-2 border-amber-500/60 bg-amber-50 p-3">
              <h3 className="font-pixel text-[8px] text-amber-900">LIMITATIONS</h3>
              <ul className="mt-1.5 space-y-1 text-xs text-amber-950">
                <li>
                  • <strong>2017 era scoring</strong>: Trained on matches up to 2017, so modern
                  220+ IPL scoring rates and Impact Player totals may vary from user expectations.
                </li>
                <li>
                  • <strong>DLS / rain / shortened matches</strong>: Assumes a full 20-over 1st
                  innings; rain interruptions, DLS par revisions, and reduced-over games are not
                  modeled.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
