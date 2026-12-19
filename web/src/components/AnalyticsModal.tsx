import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { API_BASE_URL } from "../api/client";
import {
  AllMetricsResponse,
  CricketFormat,
  FORMAT_CONFIG,
  MatchInput,
  PredictResponse,
} from "../types/cricket";

export interface AlgorithmBenchmark {
  id: string;
  name: string;
  hyperparams: string;
  is_active: boolean;
  r2: number;
  mae: number;
  rmse: number;
  acc10: number;
  acc20: number;
}

export interface FormatComparison {
  format: CricketFormat;
  name: string;
  samples: number;
  test_samples: number;
  best_algorithm: string;
  algorithms: AlgorithmBenchmark[];
}

export type ComparisonResponse = Record<CricketFormat, FormatComparison>;

export interface AnalyticsModalProps {
  format: CricketFormat;
  input: MatchInput;
  prediction: PredictResponse;
  metrics: AllMetricsResponse;
  reducedMotion: boolean;
  onClose: () => void;
  initialTab?: "comparison" | "analytics";
}

const SAVED_COMPARISON: ComparisonResponse = {
  ipl: {
    format: "ipl",
    name: "IPL (Indian Premier League)",
    samples: 76014,
    test_samples: 19004,
    best_algorithm: "random_forest",
    algorithms: [
      {
        id: "random_forest",
        name: "Random Forest",
        hyperparams: "80 trees, max_depth=16",
        is_active: true,
        r2: 66.29,
        mae: 11.42,
        rmse: 16.84,
        acc10: 60.38,
        acc20: 82.5,
      },
      {
        id: "gradient_boosting",
        name: "Gradient Boosting",
        hyperparams: "100 estimators, max_depth=5",
        is_active: false,
        r2: 55.51,
        mae: 14.02,
        rmse: 19.35,
        acc10: 49.79,
        acc20: 75.76,
      },
      {
        id: "decision_tree",
        name: "Decision Tree",
        hyperparams: "max_depth=12, min_samples_split=4",
        is_active: false,
        r2: 55.35,
        mae: 13.67,
        rmse: 19.38,
        acc10: 51.42,
        acc20: 76.45,
      },
      {
        id: "ridge_regression",
        name: "Ridge Regression",
        hyperparams: "alpha=1.0 (Linear L2)",
        is_active: false,
        r2: 51.74,
        mae: 14.9,
        rmse: 20.15,
        acc10: 45.62,
        acc20: 74.27,
      },
    ],
  },
  t20: {
    format: "t20",
    name: "T20 International (T20I)",
    samples: 19967,
    test_samples: 4992,
    best_algorithm: "random_forest",
    algorithms: [
      {
        id: "random_forest",
        name: "Random Forest",
        hyperparams: "80 trees, max_depth=16",
        is_active: true,
        r2: 76.69,
        mae: 10.31,
        rmse: 16.68,
        acc10: 67.59,
        acc20: 84.88,
      },
      {
        id: "gradient_boosting",
        name: "Gradient Boosting",
        hyperparams: "100 estimators, max_depth=5",
        is_active: false,
        r2: 64.96,
        mae: 14.4,
        rmse: 20.46,
        acc10: 50.94,
        acc20: 75.6,
      },
      {
        id: "decision_tree",
        name: "Decision Tree",
        hyperparams: "max_depth=12, min_samples_split=4",
        is_active: false,
        r2: 63.15,
        mae: 13.08,
        rmse: 20.98,
        acc10: 58.97,
        acc20: 77.04,
      },
      {
        id: "ridge_regression",
        name: "Ridge Regression",
        hyperparams: "alpha=1.0 (Linear L2)",
        is_active: false,
        r2: 56.81,
        mae: 16.38,
        rmse: 22.71,
        acc10: 45.19,
        acc20: 71.13,
      },
    ],
  },
  odi: {
    format: "odi",
    name: "ODI (One Day International)",
    samples: 22656,
    test_samples: 5664,
    best_algorithm: "random_forest",
    algorithms: [
      {
        id: "random_forest",
        name: "Random Forest",
        hyperparams: "80 trees, max_depth=16",
        is_active: true,
        r2: 88.87,
        mae: 9.81,
        rmse: 20.25,
        acc10: 73.99,
        acc20: 85.79,
      },
      {
        id: "decision_tree",
        name: "Decision Tree",
        hyperparams: "max_depth=12, min_samples_split=4",
        is_active: false,
        r2: 75.24,
        mae: 16.67,
        rmse: 30.2,
        acc10: 56.81,
        acc20: 72.25,
      },
      {
        id: "gradient_boosting",
        name: "Gradient Boosting",
        hyperparams: "100 estimators, max_depth=5",
        is_active: false,
        r2: 73.42,
        mae: 21.83,
        rmse: 31.29,
        acc10: 36.69,
        acc20: 61.03,
      },
      {
        id: "ridge_regression",
        name: "Ridge Regression",
        hyperparams: "alpha=1.0 (Linear L2)",
        is_active: false,
        r2: 57.2,
        mae: 28.72,
        rmse: 39.71,
        acc10: 26.69,
        acc20: 48.62,
      },
    ],
  },
};

const FEATURE_LABELS: Record<keyof MatchInput, string> = {
  runs: "Runs",
  striker: "Striker",
  wickets: "Wickets",
  overs: "Overs",
  non_striker: "Non-Striker",
};

function toEffectiveOvers(overs: number): number {
  const completed = Math.floor(overs);
  const balls = Math.min(5, Math.max(0, Math.round((overs - completed) * 10)));
  return completed + balls / 6;
}

function getPhaseInfo(format: CricketFormat, effectiveOvers: number) {
  if (format === "odi") {
    if (effectiveOvers <= 10) {
      return {
        label: "POWERPLAY 1 (0–10 OV)",
        color: "#b45309",
        bg: "bg-amber-100 border-amber-500/70",
        advice: "New-ball phase with 2 fielders outside the circle. Building a wicket-in-hand platform is key.",
      };
    }
    if (effectiveOvers <= 40) {
      return {
        label: "MIDDLE OVERS (10–40 OV)",
        color: "#1d4ed8",
        bg: "bg-sky-100 border-sky-500/70",
        advice: "Consolidation window with 4 fielders out. Strike rotation and partnership depth drive 270+ totals.",
      };
    }
    return {
      label: "DEATH OVERS (40–50 OV)",
      color: "#be123c",
      bg: "bg-rose-100 border-rose-500/70",
      advice: "Final 10-over acceleration! Wickets in hand allow 8.5–11.0 RPO finishing bursts.",
    };
  }

  if (effectiveOvers <= 6) {
    return {
      label: "POWERPLAY (0–6 OV)",
      color: "#b45309",
      bg: "bg-amber-100 border-amber-500/70",
      advice: "Fielding restrictions (max 2 outside 30-yard ring). High boundary intent sets the innings tempo.",
    };
  }
  if (effectiveOvers <= 15) {
    return {
      label: "MIDDLE OVERS (6–15 OV)",
      color: "#1d4ed8",
      bg: "bg-sky-100 border-sky-500/70",
      advice: "Spinners and defensive fields dominate. Minimizing dot balls preserves wickets for the death.",
    };
  }
  return {
    label: "DEATH OVERS (15–20 OV)",
    color: "#be123c",
    bg: "bg-rose-100 border-rose-500/70",
    advice: "Slog overs! Every wicket in hand adds ~10–14 runs of death-over firepower.",
  };
}

export const AnalyticsModal: React.FC<AnalyticsModalProps> = ({
  format,
  input,
  prediction,
  metrics,
  reducedMotion,
  onClose,
  initialTab = "comparison",
}) => {
  const [activeTab, setActiveTab] = useState<"comparison" | "analytics">(initialTab);
  const [compFormat, setCompFormat] = useState<CricketFormat>(format);
  const [comparison, setComparison] = useState<ComparisonResponse>(SAVED_COMPARISON);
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
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);

    fetch(`${API_BASE_URL}/comparison`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ComparisonResponse | null) => {
        if (!cancelled && data && data.ipl && data.t20 && data.odi) {
          setComparison(data);
          setCompSource("live");
        }
      })
      .catch(() => {
        // Keep saved benchmark silently if API is offline
      })
      .finally(() => window.clearTimeout(timer));

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const activeComp = comparison[compFormat];
  const maxMae = Math.max(...activeComp.algorithms.map((a) => a.mae), 1);
  const maxRmse = Math.max(...activeComp.algorithms.map((a) => a.rmse), 1);

  const fmtConfig = FORMAT_CONFIG[format];
  const effectiveOvers = toEffectiveOvers(input.overs);
  const phaseInfo = getPhaseInfo(format, effectiveOvers);
  const parDiff = prediction.predicted - fmtConfig.parScore;
  const activeMetrics = metrics[format];

  const sortedImportances = useMemo(
    () =>
      (Object.entries(activeMetrics.feature_importances) as Array<[keyof MatchInput, number]>).sort(
        (a, b) => b[1] - a[1]
      ),
    [activeMetrics]
  );

  const phaseBreakdown = useMemo(() => {
    const phases =
      format === "odi"
        ? [
            { name: "Powerplay 1", start: 0, end: 10 },
            { name: "Middle Overs", start: 10, end: 40 },
            { name: "Death Overs", start: 40, end: 50 },
          ]
        : [
            { name: "Powerplay", start: 0, end: 6 },
            { name: "Middle Overs", start: 6, end: 15 },
            { name: "Death Overs", start: 15, end: 20 },
          ];

    const crr = effectiveOvers > 0 ? input.runs / effectiveOvers : 0;
    const reqRate = prediction.runs_per_remaining_over;

    return phases.map((p) => {
      const span = p.end - p.start;
      const doneOvers = Math.max(0, Math.min(span, effectiveOvers - p.start));
      const remOvers = Math.max(0, span - doneOvers);
      const status =
        effectiveOvers >= p.end
          ? "COMPLETED"
          : effectiveOvers > p.start
          ? "IN PROGRESS"
          : "UPCOMING";

      const estDoneRuns = Math.round(doneOvers * crr);
      const estRemRuns = Math.round(remOvers * reqRate);
      const totalPhaseRuns =
        status === "COMPLETED"
          ? estDoneRuns
          : status === "UPCOMING"
          ? estRemRuns
          : estDoneRuns + estRemRuns;
      const phaseRate = span > 0 ? totalPhaseRuns / span : 0;

      return {
        ...p,
        span,
        status,
        totalPhaseRuns,
        phaseRate,
        progressPct: Math.round((doneOvers / span) * 100),
      };
    });
  }, [format, effectiveOvers, input.runs, prediction.runs_per_remaining_over]);

  // SVG Run-Rate Projection Curve geometry
  const chart = useMemo(() => {
    const W = 520;
    const H = 190;
    const padL = 42;
    const padR = 16;
    const padT = 16;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxOvers = fmtConfig.maxOvers;
    const maxY = Math.max(
      prediction.max_score + 15,
      prediction.crr_projection + 15,
      fmtConfig.parScore + 25,
      format === "odi" ? 300 : 210
    );

    const xOf = (ov: number) => padL + (Math.min(maxOvers, Math.max(0, ov)) / maxOvers) * plotW;
    const yOf = (sc: number) => padT + plotH - (Math.min(maxY, Math.max(0, sc)) / maxY) * plotH;

    return { W, H, padL, padR, padT, padB, plotW, plotH, maxOvers, maxY, xOf, yOf };
  }, [fmtConfig.maxOvers, fmtConfig.parScore, format, prediction.crr_projection, prediction.max_score]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="analytics-modal-title"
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
        className="pixel-wood-panel w-full max-w-4xl p-2 sm:p-3"
      >
        <div className="pixel-cream-sheet max-h-[88vh] overflow-y-auto p-3.5 sm:p-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-[#cbbd99] pb-3">
            <div>
              <span className="font-pixel text-[8px] text-[#166534]">
                ANALYTICS LAB · {compSource === "live" ? "LIVE /COMPARISON" : "VERIFIED BENCHMARK"}
              </span>
              <h2 id="analytics-modal-title" className="mt-1 font-pixel text-xs sm:text-sm text-[#1f241c]">
                ML Model Comparison & Match Analytics
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close analytics modal"
              className="flex min-h-[34px] min-w-[34px] items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] px-2 font-pixel text-[10px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              ×
            </button>
          </div>

          {/* Primary Tabs */}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("comparison")}
              className={`border-2 px-3 py-1.5 font-pixel text-[8px] sm:text-[9px] transition-colors ${
                activeTab === "comparison"
                  ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                  : "border-[#cbbd99] bg-[#e6dcc0] text-[#4b4231] hover:bg-[#dcd0b0]"
              }`}
            >
              ML ALGORITHM COMPARISON
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("analytics")}
              className={`border-2 px-3 py-1.5 font-pixel text-[8px] sm:text-[9px] transition-colors ${
                activeTab === "analytics"
                  ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                  : "border-[#cbbd99] bg-[#e6dcc0] text-[#4b4231] hover:bg-[#dcd0b0]"
              }`}
            >
              MATCH & SCORE ANALYTICS
            </button>
          </div>

          {activeTab === "comparison" ? (
            <div className="mt-3.5 space-y-3.5">
              {/* Format Switcher + Dataset Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                <div>
                  <h3 className="font-pixel text-[8px] text-[#265917]">BENCHMARK FORMAT</h3>
                  <p className="mt-1 font-mono text-[11px] text-[#4b4231]">
                    {activeComp.name} · {activeComp.samples.toLocaleString()} total rows (
                    {activeComp.test_samples.toLocaleString()} held-out test)
                  </p>
                </div>
                <div className="flex gap-1.5">
                  {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setCompFormat(fmt)}
                      className={`border-2 px-2.5 py-1 font-pixel text-[8px] ${
                        compFormat === fmt
                          ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                          : "border-[#cbbd99] bg-[#e6dcc0] text-[#4b4231] hover:bg-[#dcd0b0]"
                      }`}
                    >
                      {FORMAT_CONFIG[fmt].shortLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Comparison Table */}
              <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                <h3 className="font-pixel text-[8px] text-[#265917]">
                  ALGORITHM BENCHMARK ({FORMAT_CONFIG[compFormat].shortLabel})
                </h3>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[560px] font-mono text-xs">
                    <thead>
                      <tr className="border-b-2 border-[#cbbd99] text-[#4b4231]">
                        <th className="py-1.5 pr-2 text-left">Algorithm</th>
                        <th className="py-1.5 pr-2 text-left">Config</th>
                        <th className="py-1.5 pr-2 text-right">R²</th>
                        <th className="py-1.5 pr-2 text-right">MAE</th>
                        <th className="py-1.5 pr-2 text-right">RMSE</th>
                        <th className="py-1.5 pr-2 text-right">±10 Runs</th>
                        <th className="py-1.5 text-right">±20 Runs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e6dcc0] text-[#1f241c]">
                      {activeComp.algorithms.map((algo) => (
                        <tr
                          key={algo.id}
                          className={algo.is_active ? "bg-emerald-50/80 font-semibold" : ""}
                        >
                          <td className="py-2 pr-2">
                            <span className={algo.is_active ? "text-[#166534] font-bold" : ""}>
                              {algo.name}
                            </span>
                            {algo.is_active && (
                              <span className="ml-1.5 inline-block border border-[#14532d] bg-[#22c55e] px-1 py-0.2 font-pixel text-[6px] text-[#052e16]">
                                ACTIVE
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-2 text-[11px] text-[#4b4231]">{algo.hyperparams}</td>
                          <td className="py-2 pr-2 text-right font-bold text-[#166534]">
                            {algo.r2.toFixed(2)}%
                          </td>
                          <td className="py-2 pr-2 text-right">{algo.mae.toFixed(2)}</td>
                          <td className="py-2 pr-2 text-right">{algo.rmse.toFixed(2)}</td>
                          <td className="py-2 pr-2 text-right">{algo.acc10.toFixed(2)}%</td>
                          <td className="py-2 text-right">{algo.acc20.toFixed(2)}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Horizontal Pixel Bar Charts: R2, MAE, RMSE */}
              <div className="grid gap-3 md:grid-cols-3">
                {/* R2 Chart (Higher is better) */}
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-pixel text-[8px] text-[#265917]">R² SCORE (%)</h4>
                    <span className="font-mono text-[10px] text-[#4b4231]">Higher is better</span>
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {activeComp.algorithms.map((algo) => (
                      <div key={algo.id}>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="truncate pr-2 text-[#1f241c]">{algo.name}</span>
                          <span className="font-bold text-[#166534]">{algo.r2.toFixed(1)}%</span>
                        </div>
                        <div className="mt-0.5 h-3 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
                          <div
                            className={`h-full transition-all duration-300 ${
                              algo.is_active ? "bg-[#16a34a]" : "bg-[#78716c]"
                            }`}
                            style={{ width: `${Math.min(100, algo.r2)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* MAE Chart (Lower is better) */}
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-pixel text-[8px] text-[#265917]">MAE (RUNS)</h4>
                    <span className="font-mono text-[10px] text-[#4b4231]">Lower is better</span>
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {activeComp.algorithms.map((algo) => (
                      <div key={algo.id}>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="truncate pr-2 text-[#1f241c]">{algo.name}</span>
                          <span className="font-bold text-[#b45309]">{algo.mae.toFixed(2)}</span>
                        </div>
                        <div className="mt-0.5 h-3 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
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

                {/* RMSE Chart (Lower is better) */}
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-pixel text-[8px] text-[#265917]">RMSE (RUNS)</h4>
                    <span className="font-mono text-[10px] text-[#4b4231]">Lower is better</span>
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {activeComp.algorithms.map((algo) => (
                      <div key={algo.id}>
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="truncate pr-2 text-[#1f241c]">{algo.name}</span>
                          <span className="font-bold text-[#9f1239]">{algo.rmse.toFixed(2)}</span>
                        </div>
                        <div className="mt-0.5 h-3 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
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
              </div>
            </div>
          ) : (
            <div className="mt-3.5 space-y-3.5">
              {/* Current Match State Insights */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5">
                  <div className="font-pixel text-[7px] text-[#4b4231]">CURRENT SCORE</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#1f241c]">
                    {input.runs}/{input.wickets}
                  </div>
                  <div className="font-mono text-[11px] text-[#4b4231]">
                    {input.overs.toFixed(1)} / {fmtConfig.maxOvers}.0 ov
                  </div>
                </div>
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5">
                  <div className="font-pixel text-[7px] text-[#4b4231]">ML PROJECTED</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#166534]">
                    {prediction.predicted}
                  </div>
                  <div className="font-mono text-[11px] text-[#4b4231]">
                    Band: {prediction.min_score}–{prediction.max_score}
                  </div>
                </div>
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5">
                  <div className="font-pixel text-[7px] text-[#4b4231]">RUN RATE</div>
                  <div className="mt-1 font-mono text-base font-bold text-[#1f241c]">
                    {prediction.crr.toFixed(2)} RPO
                  </div>
                  <div className="font-mono text-[11px] text-[#4b4231]">
                    Finish req: {prediction.runs_per_remaining_over.toFixed(2)}
                  </div>
                </div>
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-2.5">
                  <div className="font-pixel text-[7px] text-[#4b4231]">VS PAR ({fmtConfig.parScore})</div>
                  <div
                    className={`mt-1 font-mono text-base font-bold ${
                      parDiff >= 0 ? "text-[#166534]" : "text-[#b45309]"
                    }`}
                  >
                    {parDiff >= 0 ? `+${parDiff}` : parDiff} runs
                  </div>
                  <div className="font-mono text-[11px] text-[#4b4231]">
                    {prediction.balls_left} balls left
                  </div>
                </div>
              </div>

              {/* Phase Context Banner */}
              <div className={`border-2 p-2.5 ${phaseInfo.bg}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-pixel text-[8px]" style={{ color: phaseInfo.color }}>
                    {phaseInfo.label}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-[#1f241c]">
                    Wickets in hand: {10 - input.wickets} · CRR Proj: {prediction.crr_projection}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#332d21]">{phaseInfo.advice}</p>
              </div>

              {/* Live Run-Rate Projection Curve */}
              <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-pixel text-[8px] text-[#265917]">
                    LIVE RUN-RATE PROJECTION CURVE
                  </h3>
                  <div className="flex flex-wrap gap-3 font-mono text-[10px] text-[#332d21]">
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-3 bg-[#16a34a]" /> Actual / ML ({prediction.predicted})
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-3 bg-[#d97706]" /> CRR Proj ({prediction.crr_projection})
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-3 bg-[#64748b]" /> Par ({fmtConfig.parScore})
                    </span>
                  </div>
                </div>

                <div className="mt-2 overflow-x-auto">
                  <svg
                    viewBox={`0 0 ${chart.W} ${chart.H}`}
                    className="h-48 w-full min-w-[360px]"
                    role="img"
                    aria-label="Run rate projection curve"
                  >
                    {/* Grid lines */}
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                      const yVal = Math.round(chart.maxY * t);
                      const y = chart.yOf(yVal);
                      return (
                        <g key={t}>
                          <line
                            x1={chart.padL}
                            y1={y}
                            x2={chart.W - chart.padR}
                            y2={y}
                            stroke="#e6dcc0"
                            strokeWidth="1"
                          />
                          <text
                            x={chart.padL - 6}
                            y={y + 3}
                            textAnchor="end"
                            fontSize="9"
                            fill="#4b4231"
                            fontFamily="monospace"
                          >
                            {yVal}
                          </text>
                        </g>
                      );
                    })}

                    {/* X-axis over ticks */}
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                      const ov = Math.round(chart.maxOvers * t);
                      const x = chart.xOf(ov);
                      return (
                        <text
                          key={t}
                          x={x}
                          y={chart.H - 8}
                          textAnchor="middle"
                          fontSize="9"
                          fill="#4b4231"
                          fontFamily="monospace"
                        >
                          {ov}ov
                        </text>
                      );
                    })}

                    {/* Par score line */}
                    <line
                      x1={chart.padL}
                      y1={chart.yOf(fmtConfig.parScore)}
                      x2={chart.W - chart.padR}
                      y2={chart.yOf(fmtConfig.parScore)}
                      stroke="#64748b"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />

                    {/* Confidence band polygon from current state to maxOvers */}
                    <polygon
                      points={`${chart.xOf(effectiveOvers)},${chart.yOf(input.runs)} ${chart.xOf(
                        chart.maxOvers
                      )},${chart.yOf(prediction.max_score)} ${chart.xOf(chart.maxOvers)},${chart.yOf(
                        prediction.min_score
                      )}`}
                      fill="#22c55e"
                      fillOpacity="0.18"
                    />

                    {/* CRR linear projection */}
                    <line
                      x1={chart.xOf(effectiveOvers)}
                      y1={chart.yOf(input.runs)}
                      x2={chart.xOf(chart.maxOvers)}
                      y2={chart.yOf(prediction.crr_projection)}
                      stroke="#d97706"
                      strokeWidth="2"
                      strokeDasharray="5 3"
                    />

                    {/* Actual innings trajectory */}
                    <line
                      x1={chart.xOf(0)}
                      y1={chart.yOf(0)}
                      x2={chart.xOf(effectiveOvers)}
                      y2={chart.yOf(input.runs)}
                      stroke="#16a34a"
                      strokeWidth="3"
                    />

                    {/* ML predicted trajectory */}
                    <line
                      x1={chart.xOf(effectiveOvers)}
                      y1={chart.yOf(input.runs)}
                      x2={chart.xOf(chart.maxOvers)}
                      y2={chart.yOf(prediction.predicted)}
                      stroke="#15803d"
                      strokeWidth="2.5"
                      strokeDasharray="6 3"
                    />

                    {/* Current point & final ML point */}
                    <circle
                      cx={chart.xOf(effectiveOvers)}
                      cy={chart.yOf(input.runs)}
                      r="4"
                      fill="#16a34a"
                      stroke="#052e16"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx={chart.xOf(chart.maxOvers)}
                      cy={chart.yOf(prediction.predicted)}
                      r="4"
                      fill="#22c55e"
                      stroke="#052e16"
                      strokeWidth="1.5"
                    />
                  </svg>
                </div>
              </div>

              {/* Phase-wise Breakdown + Feature Importance */}
              <div className="grid gap-3 md:grid-cols-2">
                {/* Phase-wise Scoring Breakdown */}
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                  <h3 className="font-pixel text-[8px] text-[#265917]">
                    PHASE-WISE SCORING BREAKDOWN
                  </h3>
                  <div className="mt-2.5 space-y-2.5">
                    {phaseBreakdown.map((p) => (
                      <div key={p.name} className="border border-[#cbbd99] bg-[#f4edd8] p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-[#1f241c]">
                            {p.name} ({p.start}–{p.end} ov)
                          </span>
                          <span
                            className={`border px-1.5 py-0.5 font-pixel text-[6px] ${
                              p.status === "COMPLETED"
                                ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                                : p.status === "IN PROGRESS"
                                ? "border-amber-700 bg-amber-300 text-amber-950"
                                : "border-[#a89b7c] bg-[#e6dcc0] text-[#4b4231]"
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <div className="mt-1 flex justify-between font-mono text-[11px] text-[#332d21]">
                          <span>Est. Runs: {p.totalPhaseRuns}</span>
                          <span>Rate: {p.phaseRate.toFixed(2)} RPO</span>
                        </div>
                        <div className="mt-1 h-2.5 border border-[#a89b7c] bg-[#e6dcc0] p-0.5">
                          <div
                            className="h-full bg-[#16a34a]"
                            style={{ width: `${p.progressPct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Feature Importance Bars */}
                <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                  <h3 className="font-pixel text-[8px] text-[#265917]">
                    FEATURE IMPORTANCE ({fmtConfig.shortLabel})
                  </h3>
                  <p className="mt-1 font-mono text-[11px] text-[#4b4231]">
                    Random Forest feature weights driving this prediction:
                  </p>
                  <div className="mt-2.5 space-y-2">
                    {sortedImportances.map(([feature, weight]) => {
                      const pct = Math.round(weight * 1000) / 10;
                      return (
                        <div
                          key={feature}
                          className="grid grid-cols-[88px_1fr_46px] items-center gap-2"
                        >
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
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
