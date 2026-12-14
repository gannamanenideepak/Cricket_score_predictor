import React, { useState } from "react";
import { AllMetricsResponse, CricketFormat, FORMAT_CONFIG, MatchInput } from "../types/cricket";

interface DetailsBoardProps {
  metrics: AllMetricsResponse;
  metricsSource: "live" | "saved";
  onBackToPitch: () => void;
}

const FEATURE_LABELS: Record<keyof MatchInput, string> = {
  runs: "Runs",
  striker: "Striker",
  wickets: "Wickets",
  overs: "Overs",
  non_striker: "Non-Striker",
};

export const DetailsBoard: React.FC<DetailsBoardProps> = ({
  metrics,
  metricsSource,
  onBackToPitch,
}) => {
  const [selectedFmt, setSelectedFmt] = useState<CricketFormat>("ipl");
  const activeMetrics = metrics[selectedFmt];

  const sortedImportances = (
    Object.entries(activeMetrics.feature_importances) as Array<[keyof MatchInput, number]>
  ).sort((a, b) => b[1] - a[1]);

  return (
    <section
      id="project-details"
      aria-label="Project Details Board"
      className="mx-auto w-full max-w-5xl px-3 py-8 sm:px-6"
    >
      {/* Classic Test-Match Yellow-Lettering Scoreboard */}
      <div className="border-4 border-[#2d5a34] bg-[#162118] p-4 sm:p-6 shadow-[0_12px_0_rgba(0,0,0,0.5)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#2d5a34] pb-4">
          <div>
            <span className="font-pixel text-[8px] text-emerald-300">
              TEST DETAILS BOARD · {metricsSource === "live" ? "LIVE /METRICS" : "SAVED METRICS"}
            </span>
            <h2 className="mt-1 font-pixel text-sm sm:text-base text-yellow-300">
              Cricket Score Predictor (Crease Master)
            </h2>
            <p className="mt-1.5 text-sm text-[#e2e8f0]">
              Predicts the final 1st-innings total from a live mid-innings match state.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToPitch}
              className="min-h-[38px] border-2 border-yellow-400 bg-[#0d1910] px-3 py-1.5 font-pixel text-[8px] text-yellow-300 hover:bg-[#1b3320] focus:outline-none focus:ring-2 focus:ring-yellow-400"
            >
              ↑ Back to pitch
            </button>
            <a
              href="https://github.com/gannamanenideepak/Cricket_score_predictor"
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-[38px] items-center border-2 border-[#4ade80] bg-[#166534] px-3 py-1.5 font-pixel text-[8px] text-white hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-yellow-400"
            >
              GitHub Repo ↗
            </a>
          </div>
        </div>

        {/* Architecture & Stack */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="border-2 border-[#26422b] bg-[#0e1710] p-3.5">
            <h3 className="font-pixel text-[9px] text-yellow-300">MODEL ARCHITECTURE</h3>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#e2e8f0]">
              Random Forest regression (80 trees, max depth 16), inputs scaled with StandardScaler.
              Three separate models: IPL, T20I, ODI.
            </p>
          </div>
          <div className="border-2 border-[#26422b] bg-[#0e1710] p-3.5">
            <h3 className="font-pixel text-[9px] text-yellow-300">TECH STACK</h3>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#e2e8f0]">
              Python, Scikit-learn, Pandas, NumPy, Matplotlib, FastAPI, Streamlit (original app),
              React + Vite + Tailwind.
            </p>
          </div>
        </div>

        {/* Model Accuracy Table */}
        <div className="mt-5 border-2 border-[#26422b] bg-[#0e1710] p-3.5">
          <h3 className="font-pixel text-[9px] text-yellow-300">EVALUATION RESULTS</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[460px] text-left font-mono text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#26422b] text-yellow-300">
                  <th className="py-2 pr-3">Format</th>
                  <th className="py-2 pr-3">R²</th>
                  <th className="py-2 pr-3">±10 Runs</th>
                  <th className="py-2 pr-3">±20 Runs</th>
                  <th className="py-2">MAE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1b3320] text-[#f8fafc]">
                {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => {
                  const row = metrics[fmt];
                  return (
                    <tr key={fmt}>
                      <td className="py-2 pr-3 font-bold text-emerald-300">
                        {FORMAT_CONFIG[fmt].shortLabel}
                      </td>
                      <td className="py-2 pr-3">{row.r2}%</td>
                      <td className="py-2 pr-3">{row.acc10}%</td>
                      <td className="py-2 pr-3">{row.acc20}%</td>
                      <td className="py-2">{row.mae} runs</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Switchable Horizontal Pixel Feature Importance Bars */}
        <div className="mt-5 border-2 border-[#26422b] bg-[#0e1710] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-pixel text-[9px] text-yellow-300">FEATURE IMPORTANCE</h3>
            <div className="flex gap-1.5" role="tablist" aria-label="Feature importance format">
              {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  role="tab"
                  aria-selected={selectedFmt === fmt}
                  onClick={() => setSelectedFmt(fmt)}
                  className={`min-h-[32px] border-2 px-2.5 py-1 font-pixel text-[8px] focus:outline-none focus:ring-2 focus:ring-yellow-400 ${
                    selectedFmt === fmt
                      ? "border-yellow-400 bg-yellow-400 text-black"
                      : "border-[#2d5a34] bg-[#162118] text-yellow-300 hover:bg-[#1f3323]"
                  }`}
                >
                  {FORMAT_CONFIG[fmt].shortLabel}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-3 space-y-2.5">
            {sortedImportances.map(([feature, weight]) => {
              const pct = Math.round(weight * 1000) / 10;
              return (
                <div key={feature} className="grid grid-cols-[100px_1fr_54px] items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[#e2e8f0]">
                    {FEATURE_LABELS[feature]}
                  </span>
                  <div className="h-4 border border-[#2d5a34] bg-[#162118] p-0.5">
                    <div
                      className="h-full bg-yellow-400 transition-all duration-300"
                      style={{ width: `${Math.min(100, pct * 2.4)}%` }}
                    />
                  </div>
                  <span className="text-right font-mono text-xs font-bold text-yellow-300">
                    {pct.toFixed(1)}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Data & Honest Limitations */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="border-2 border-[#26422b] bg-[#0e1710] p-3.5">
            <h3 className="font-pixel text-[9px] text-yellow-300">CRICSHEET DATASET</h3>
            <ul className="mt-2 space-y-1 font-mono text-xs text-[#e2e8f0]">
              <li>• IPL: {FORMAT_CONFIG.ipl.datasetNote}</li>
              <li>• T20I: {FORMAT_CONFIG.t20.datasetNote}</li>
              <li>• ODI: {FORMAT_CONFIG.odi.datasetNote}</li>
            </ul>
          </div>
          <div className="border-2 border-amber-500/40 bg-[#1a160c] p-3.5">
            <h3 className="font-pixel text-[9px] text-amber-300">LIMITATIONS</h3>
            <p className="mt-2 text-xs sm:text-sm leading-relaxed text-amber-100">
              Trained on historical data (modern scoring rates are underrepresented), and the
              estimated range is a simple heuristic band around the prediction.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
