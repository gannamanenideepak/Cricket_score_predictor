import React, { useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import {
  AllMetricsResponse,
  CricketFormat,
  FORMAT_CONFIG,
  MatchInput,
  ModelType,
  PredictResponse,
} from "../types/cricket";

export interface AnalyticsModalProps {
  format: CricketFormat;
  modelType?: ModelType;
  input: MatchInput;
  prediction: PredictResponse;
  metrics: AllMetricsResponse;
  reducedMotion: boolean;
  onClose: () => void;
}

function toEffectiveOvers(overs: number): number {
  const completed = Math.floor(overs);
  const balls = Math.min(5, Math.max(0, Math.round((overs - completed) * 10)));
  return completed + balls / 6;
}

function getPhaseInfo(effectiveOvers: number) {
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
  reducedMotion,
  onClose,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const fmtConfig = FORMAT_CONFIG[format];
  const effectiveOvers = toEffectiveOvers(input.overs);
  const phaseInfo = getPhaseInfo(effectiveOvers);
  const parDiff = prediction.predicted - fmtConfig.parScore;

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
        className="pixel-wood-panel flex max-h-[calc(100dvh-1rem)] w-full max-w-4xl flex-col p-1.5 sm:max-h-[calc(100dvh-1.5rem)] sm:p-2"
      >
        <div className="pixel-cream-sheet min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-2 border-b-2 border-[#cbbd99] pb-3">
            <div className="min-w-0 flex-1">
              <span className="font-pixel text-[8px] text-[#166534]">
                LIVE MATCH SNAPSHOT · {input.runs}/{input.wickets} ({input.overs} OV)
              </span>
              <h2 id="analytics-modal-title" className="mt-1 font-pixel text-[10px] sm:text-sm text-[#1f241c]">
                Current Match Analytics
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close analytics modal"
              className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] px-2 font-pixel text-[10px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-700"
            >
              ×
            </button>
          </div>

          <div className="mt-3.5 space-y-3.5">
              {/* Current Match State Insights */}
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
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
                    className="h-44 w-full sm:h-48"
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

              {/* Phase-wise Scoring Breakdown */}
              <div className="border-2 border-[#cbbd99] bg-[#fbf7ec] p-3">
                <h3 className="font-pixel text-[8px] text-[#265917]">
                  PHASE-WISE SCORING BREAKDOWN
                </h3>
                <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
                  {phaseBreakdown.map((p) => (
                    <div key={p.name} className="border border-[#cbbd99] bg-[#f4edd8] p-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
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
            </div>
        </div>
      </motion.div>
    </div>
  );
};
