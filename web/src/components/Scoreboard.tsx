import React, { useState } from "react";
import {
  AllMetricsResponse,
  CricketFormat,
  FORMAT_CONFIG,
  MatchInput,
  PredictResponse,
} from "../types/cricket";
import { FlipDigit } from "./FlipDigit";

interface ScoreboardProps {
  format: CricketFormat;
  input: MatchInput;
  prediction: PredictResponse | null;
  isNight: boolean;
  reducedMotion: boolean;
  isPredicting: boolean;
  showDetails: boolean;
  metrics: AllMetricsResponse;
  metricsSource: "live" | "saved";
  onBackToPitch: () => void;
  onDigitFlip?: () => void;
}

const FEATURE_LABELS: Record<keyof MatchInput, string> = {
  runs: "Runs",
  striker: "Striker",
  wickets: "Wickets",
  overs: "Overs",
  non_striker: "Non-Striker",
};

export const Scoreboard: React.FC<ScoreboardProps> = ({
  format,
  input,
  prediction,
  isNight,
  reducedMotion,
  isPredicting,
  showDetails,
  metrics,
  metricsSource,
  onBackToPitch,
  onDigitFlip,
}) => {
  const [detailsFmt, setDetailsFmt] = useState<CricketFormat>(format);
  const maxOvers = FORMAT_CONFIG[format].maxOvers;
  const completedOv = Math.floor(input.overs);
  const balls = Math.round((input.overs - completedOv) * 10);
  const effectiveOv = Math.max(completedOv + balls / 6, 0.1);
  const liveCrr = (input.runs / effectiveOv).toFixed(2);

  const activeMetrics = metrics[detailsFmt];
  const sortedImportances = (
    Object.entries(activeMetrics.feature_importances) as Array<[keyof MatchInput, number]>
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="relative select-none">
      {/* Flagpole + Round Clock on top of the gable roof */}
      <div className="relative flex items-end justify-center">
        <div className="absolute -top-5 left-4 flex flex-col items-start">
          <div className="h-6 w-1 bg-[#cbd5e1]" />
          <div
            className={`absolute left-1 top-0.5 h-2.5 w-4 border border-emerald-200 bg-emerald-500 ${
              reducedMotion ? "" : "animate-pulse"
            }`}
          />
        </div>

        <div
          aria-hidden="true"
          className={`z-10 -mb-2 flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border-[3px] border-[#2d5a34] ${
            isNight ? "bg-[#fef9c3] shadow-[0_0_12px_rgba(254,240,138,0.75)]" : "bg-[#f4edd8]"
          }`}
        >
          <div className="relative h-4 w-4">
            <div className="absolute left-1/2 top-0.5 h-2 w-0.5 -translate-x-1/2 bg-[#162118]" />
            <div className="absolute left-1/2 top-1/2 h-0.5 w-1.5 bg-[#dc2626]" />
          </div>
        </div>
      </div>

      {/* Gable Roof */}
      <div
        aria-hidden="true"
        className="mx-auto h-2.5 w-[96%] border-x-4 border-t-4 border-[#1b3a20] bg-[#2d5a34]"
      />

      {/* Main Dark Ground Board */}
      <div
        className={`relative border-4 border-[#2d5a34] bg-[#121d14] ${
          showDetails ? "p-3.5 sm:p-6 max-h-[82vh] overflow-y-auto" : "p-2 sm:p-2.5"
        } ${
          isNight
            ? "shadow-[0_0_26px_rgba(250,204,21,0.32),0_10px_0_rgba(0,0,0,0.65)]"
            : "shadow-[0_10px_0_rgba(0,0,0,0.55)]"
        }`}
      >
        {!showDetails ? (
          <>
            {/* MATCH SCOREBOARD LAYOUT */}
            <div className="grid grid-cols-3 gap-1.5 border-b-2 border-[#26422b] pb-1.5">
              <div className="flex flex-col items-center">
                <span className="mb-0.5 font-pixel text-[7px] text-yellow-300">TOTAL</span>
                <FlipDigit
                  value={input.runs}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
              <div className="flex flex-col items-center">
                <span className="mb-0.5 font-pixel text-[7px] text-yellow-300">FOR</span>
                <FlipDigit
                  value={input.wickets}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
              <div className="flex flex-col items-center">
                <span className="mb-0.5 font-pixel text-[7px] text-yellow-300">
                  OVERS/{maxOvers}
                </span>
                <FlipDigit
                  value={input.overs.toFixed(1)}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
            </div>

            <div className="mt-1.5 grid grid-cols-3 gap-1.5 border-b-2 border-[#26422b] pb-1.5">
              <div className="flex flex-col items-center">
                <span className="mb-0.5 font-pixel text-[6px] text-[#cbd5e1]">NO.</span>
                <FlipDigit
                  value={input.striker}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
              <div className="flex flex-col items-center">
                <span className="mb-0.5 font-pixel text-[6px] text-[#cbd5e1]">LAST MAN</span>
                <FlipDigit
                  value={input.non_striker}
                  size="sm"
                  reducedMotion={reducedMotion}
                  onFlip={onDigitFlip}
                />
              </div>
              <div className="flex flex-col items-center">
                <span className="mb-0.5 font-pixel text-[6px] text-[#cbd5e1]">BOWLER</span>
                <FlipDigit value={liveCrr} size="sm" reducedMotion={reducedMotion} />
              </div>
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-1.5 border-2 border-yellow-400/75 bg-[#09140b] px-2 py-1.5">
              <div className="flex flex-col">
                <span className="font-pixel text-[7px] sm:text-[8px] text-yellow-300">PREDICTED</span>
                <span className="font-mono text-[9px] text-emerald-300">
                  {isPredicting
                    ? "IN AIR..."
                    : prediction
                    ? `EST ${prediction.min_score}-${prediction.max_score}`
                    : "READY"}
                </span>
              </div>
              <FlipDigit
                value={isPredicting ? "---" : prediction ? prediction.predicted : "---"}
                highlight
                size="md"
                staggerDigits
                reducedMotion={reducedMotion}
                onFlip={onDigitFlip}
              />
            </div>
          </>
        ) : (
          /* ZOOMED-IN TEST DETAILS BOARD LAYOUT (Yellow Lettering) */
          <div className="space-y-4 text-left">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#2d5a34] pb-3">
              <div>
                <span className="font-pixel text-[7px] text-emerald-300">
                  TEST DETAILS BOARD ·{" "}
                  {metricsSource === "live" ? "LIVE /METRICS" : "SAVED METRICS"}
                </span>
                <h2 className="mt-1 font-pixel text-xs sm:text-sm text-yellow-300">
                  Cricket Score Predictor (Crease Master)
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-yellow-100/90">
                  Predicts the final 1st-innings total from a live mid-innings match state.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToPitch}
                  className="min-h-[36px] border-2 border-yellow-400 bg-[#09140b] px-2.5 py-1 font-pixel text-[8px] text-yellow-300 hover:bg-[#1a2e1e] focus:outline-none focus:ring-2 focus:ring-yellow-400"
                >
                  ↑ Back to pitch
                </button>
                <a
                  href="https://github.com/gannamanenideepak/Cricket_score_predictor"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[36px] items-center border-2 border-[#4ade80] bg-[#166534] px-2.5 py-1 font-pixel text-[8px] text-white hover:bg-[#15803d] focus:outline-none focus:ring-2 focus:ring-yellow-400"
                >
                  GitHub ↗
                </a>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="border-2 border-[#26422b] bg-[#0c160e] p-3">
                <h3 className="font-pixel text-[8px] text-yellow-300">MODEL</h3>
                <p className="mt-1.5 text-xs text-[#e2e8f0]">
                  Random Forest regression (80 trees, max depth 16), inputs scaled with
                  StandardScaler. Three separate models: IPL, T20I, ODI.
                </p>
              </div>
              <div className="border-2 border-[#26422b] bg-[#0c160e] p-3">
                <h3 className="font-pixel text-[8px] text-yellow-300">STACK</h3>
                <p className="mt-1.5 text-xs text-[#e2e8f0]">
                  Python, Scikit-learn, Pandas, NumPy, Matplotlib, FastAPI, Streamlit (original app),
                  React + Vite + Tailwind.
                </p>
              </div>
            </div>

            {/* Results Table */}
            <div className="border-2 border-[#26422b] bg-[#0c160e] p-3">
              <h3 className="font-pixel text-[8px] text-yellow-300">RESULTS</h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[420px] font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#26422b] text-yellow-300">
                      <th className="py-1.5 pr-2">Format</th>
                      <th className="py-1.5 pr-2">R²</th>
                      <th className="py-1.5 pr-2">±10 Runs</th>
                      <th className="py-1.5 pr-2">±20 Runs</th>
                      <th className="py-1.5">MAE</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1b3320] text-[#f8fafc]">
                    {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => {
                      const row = metrics[fmt];
                      return (
                        <tr key={fmt}>
                          <td className="py-1.5 pr-2 font-bold text-yellow-300">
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

            {/* Feature Importance Bars */}
            <div className="border-2 border-[#26422b] bg-[#0c160e] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-pixel text-[8px] text-yellow-300">FEATURE IMPORTANCE</h3>
                <div className="flex gap-1">
                  {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setDetailsFmt(fmt)}
                      className={`border px-2 py-0.5 font-pixel text-[7px] ${
                        detailsFmt === fmt
                          ? "border-yellow-400 bg-yellow-400 text-black"
                          : "border-[#2d5a34] bg-[#162118] text-yellow-300"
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
                    <div
                      key={feature}
                      className="grid grid-cols-[90px_1fr_48px] items-center gap-2"
                    >
                      <span className="font-mono text-xs text-yellow-100">
                        {FEATURE_LABELS[feature]}
                      </span>
                      <div className="h-3.5 border border-[#2d5a34] bg-[#162118] p-0.5">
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

            <div className="grid gap-3 md:grid-cols-2">
              <div className="border-2 border-[#26422b] bg-[#0c160e] p-3">
                <h3 className="font-pixel text-[8px] text-yellow-300">CRICSHEET DATA</h3>
                <ul className="mt-1.5 space-y-0.5 font-mono text-[11px] text-[#e2e8f0]">
                  <li>• IPL: {FORMAT_CONFIG.ipl.datasetNote}</li>
                  <li>• T20I: {FORMAT_CONFIG.t20.datasetNote}</li>
                  <li>• ODI: {FORMAT_CONFIG.odi.datasetNote}</li>
                </ul>
              </div>
              <div className="border-2 border-amber-500/40 bg-[#1a160c] p-3">
                <h3 className="font-pixel text-[8px] text-amber-300">LIMITATIONS</h3>
                <p className="mt-1.5 text-xs text-amber-100">
                  Trained on historical data (modern scoring rates are underrepresented), and the
                  estimated range is a simple heuristic band around the prediction.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Screen-reader text representation */}
        <p className="sr-only">
          Scoreboard: Total {input.runs} for {input.wickets} wickets in {input.overs.toFixed(1)} of{" "}
          {maxOvers} overs. Striker {input.striker}, Non-striker {input.non_striker}, Current run
          rate {liveCrr}.{" "}
          {prediction
            ? `Predicted final score ${prediction.predicted}, estimated range ${prediction.min_score} to ${prediction.max_score}.`
            : "No prediction yet."}
        </p>
      </div>
    </div>
  );
};
