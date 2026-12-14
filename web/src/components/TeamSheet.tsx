import React from "react";
import { motion } from "framer-motion";
import {
  CricketFormat,
  FORMAT_CONFIG,
  MatchInput,
  PRESET_SCENARIOS,
  PresetScenario,
  ValidationErrors,
} from "../types/cricket";

interface TeamSheetProps {
  format: CricketFormat;
  input: MatchInput;
  errors: ValidationErrors;
  onChange: (next: MatchInput) => void;
  onPredict: () => void;
  onSelectPreset: (preset: PresetScenario) => void;
  onRandomize: () => void;
  onReset: () => void;
  apiStatus: "warming" | "ready" | "error";
  predictState: "idle" | "warming" | "loading" | "success" | "error";
  activePresetId: string | null;
  reducedMotion: boolean;
}

function stepOversCricket(current: number, deltaBalls: number, maxOvers: number): number {
  const completed = Math.floor(current);
  const dec = Math.round((current - completed) * 10);
  const clampedBall = Math.min(Math.max(dec, 0), 5);
  let totalBalls = completed * 6 + clampedBall + deltaBalls;
  totalBalls = Math.max(0, Math.min(maxOvers * 6, totalBalls));
  const nextOv = Math.floor(totalBalls / 6);
  const nextBall = totalBalls % 6;
  return Number(`${nextOv}.${nextBall}`);
}

function PixelIcon({ kind }: { kind: keyof MatchInput }) {
  switch (kind) {
    case "runs":
      return (
        <svg viewBox="0 0 12 12" className="h-4 w-4 shrink-0" shapeRendering="crispEdges">
          <rect x="2" y="1" width="8" height="10" fill="#166534" />
          <rect x="3" y="2" width="6" height="8" fill="#4ade80" />
          <rect x="5" y="3" width="2" height="6" fill="#14532d" />
        </svg>
      );
    case "wickets":
      return (
        <svg viewBox="0 0 12 12" className="h-4 w-4 shrink-0" shapeRendering="crispEdges">
          <rect x="2" y="3" width="2" height="8" fill="#b45309" />
          <rect x="5" y="3" width="2" height="8" fill="#b45309" />
          <rect x="8" y="3" width="2" height="8" fill="#b45309" />
          <rect x="2" y="2" width="8" height="1" fill="#fde047" />
        </svg>
      );
    case "overs":
      return (
        <svg viewBox="0 0 12 12" className="h-4 w-4 shrink-0" shapeRendering="crispEdges">
          <rect x="2" y="2" width="8" height="8" fill="#dc2626" />
          <rect x="3" y="3" width="6" height="6" fill="#ef4444" />
          <rect x="2" y="5" width="8" height="2" fill="#fecaca" />
        </svg>
      );
    case "striker":
      return (
        <svg viewBox="0 0 12 12" className="h-4 w-4 shrink-0" shapeRendering="crispEdges">
          <rect x="5" y="1" width="2" height="3" fill="#78350f" />
          <rect x="4" y="4" width="4" height="7" fill="#eab308" />
          <rect x="5" y="4" width="1" height="7" fill="#fef08a" />
        </svg>
      );
    case "non_striker":
      return (
        <svg viewBox="0 0 12 12" className="h-4 w-4 shrink-0" shapeRendering="crispEdges">
          <rect x="2" y="4" width="3" height="6" fill="#2563eb" />
          <rect x="7" y="4" width="3" height="6" fill="#0284c7" />
          <rect x="3" y="2" width="2" height="2" fill="#d97706" />
          <rect x="7" y="2" width="2" height="2" fill="#d97706" />
        </svg>
      );
  }
}

export const TeamSheet: React.FC<TeamSheetProps> = ({
  format,
  input,
  errors,
  onChange,
  onPredict,
  onSelectPreset,
  onRandomize,
  onReset,
  apiStatus,
  predictState,
  activePresetId,
  reducedMotion,
}) => {
  const maxOvers = FORMAT_CONFIG[format].maxOvers;
  const maxRuns = format === "odi" ? 500 : 350;
  const hasErrors = Object.keys(errors).length > 0;
  const isBusy = predictState === "loading" || predictState === "warming";

  const updateField = (field: keyof MatchInput, value: number) => {
    onChange({ ...input, [field]: value });
  };

  const fields: Array<{
    key: keyof MatchInput;
    label: string;
    tooltip: string;
    range: string;
    min: number;
    max: number;
    step: number;
    isOvers?: boolean;
  }> = [
    {
      key: "runs",
      label: "Runs",
      tooltip: "Total runs scored so far in the 1st innings",
      range: `0–${maxRuns}`,
      min: 0,
      max: maxRuns,
      step: 1,
    },
    {
      key: "wickets",
      label: "Wickets",
      tooltip: "Wickets fallen (0 = none down, 10 = all out)",
      range: "0–10",
      min: 0,
      max: 10,
      step: 1,
    },
    {
      key: "overs",
      label: "Overs",
      tooltip: "Cricket notation: 12.3 means 12 overs and 3 balls (.0–.6)",
      range: `0.0–${maxOvers}.0`,
      min: 0,
      max: maxOvers,
      step: 0.1,
      isOvers: true,
    },
    {
      key: "striker",
      label: "Striker",
      tooltip: "Current runs scored by the batsman on strike",
      range: `0–${input.runs}`,
      min: 0,
      max: Math.max(input.runs, 0),
      step: 1,
    },
    {
      key: "non_striker",
      label: "Non-Striker",
      tooltip: "Current runs scored by the non-striker partner",
      range: `0–${Math.max(0, input.runs - input.striker)}`,
      min: 0,
      max: Math.max(input.runs, 0),
      step: 1,
    },
  ];

  const totalBallsSlider =
    Math.floor(input.overs) * 6 + Math.min(Math.max(Math.round((input.overs - Math.floor(input.overs)) * 10), 0), 5);

  const predictLabel = (() => {
    if (predictState === "warming") return "Warming up bowler...";
    if (predictState === "loading") return "Bowling...";
    if (apiStatus === "warming") return "Predict final score (Waking...)";
    return "Predict final score";
  })();

  return (
    <motion.section
      aria-label="Match Team Sheet Controls"
      initial={reducedMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="pixel-wood-panel p-2 sm:p-2.5"
    >
      <div className="pixel-cream-sheet p-3 sm:p-4">
        {/* Header Row */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#cbbd99] pb-2">
          <div>
            <h2 className="font-pixel text-[11px] sm:text-xs text-[#265917]">TEAM SHEET</h2>
            <p className="text-[11px] text-[#574b35]">
              Set live match state · {FORMAT_CONFIG[format].label}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRandomize}
              className="min-h-[34px] border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[8px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              Randomize
            </button>
            <button
              type="button"
              onClick={onReset}
              className="min-h-[34px] border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 font-pixel text-[8px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              Reset
            </button>
          </div>
        </div>

        {/* 5 Inputs Grid */}
        <div className="space-y-2.5">
          {fields.map((f) => {
            const val = input[f.key];
            const err = errors[f.key];
            const inputId = `field-${f.key}`;

            return (
              <div
                key={f.key}
                className={`border-2 p-2 ${
                  err ? "border-red-600 bg-red-50/70" : "border-[#d8cbb0] bg-[#fbf7ec]"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label
                    htmlFor={inputId}
                    title={f.tooltip}
                    className="flex items-center gap-1.5 text-xs font-bold text-[#1f241c]"
                  >
                    <PixelIcon kind={f.key} />
                    <span>{f.label}</span>
                    <span
                      title={f.tooltip}
                      className="cursor-help border border-[#a89b7c] px-1 text-[10px] font-semibold text-[#574b35]"
                    >
                      ?
                    </span>
                  </label>
                  <span className="font-mono text-[11px] font-semibold text-[#6b5e46]">
                    {f.range}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label={`Decrease ${f.label}`}
                    onClick={() => {
                      if (f.isOvers) {
                        updateField("overs", stepOversCricket(val, -1, maxOvers));
                      } else {
                        updateField(f.key, Math.max(f.min, val - 1));
                      }
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] font-mono text-base font-bold text-[#1f241c] hover:bg-[#d8cbb0] active:translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    -
                  </button>

                  <input
                    id={inputId}
                    type="number"
                    min={f.min}
                    max={f.max}
                    step={f.isOvers ? 0.1 : 1}
                    value={Number.isNaN(val) ? "" : val}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "") {
                        updateField(f.key, NaN);
                        return;
                      }
                      const parsed = f.isOvers ? parseFloat(raw) : parseInt(raw, 10);
                      updateField(f.key, parsed);
                    }}
                    className="h-9 w-20 shrink-0 border-2 border-[#574b35] bg-white px-2 text-center font-mono text-sm font-bold text-[#111827] focus:border-emerald-700 focus:outline-none"
                  />

                  <button
                    type="button"
                    aria-label={`Increase ${f.label}`}
                    onClick={() => {
                      if (f.isOvers) {
                        updateField("overs", stepOversCricket(val, 1, maxOvers));
                      } else {
                        updateField(f.key, Math.min(f.max, val + 1));
                      }
                    }}
                    className="flex h-9 w-9 shrink-0 items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] font-mono text-base font-bold text-[#1f241c] hover:bg-[#d8cbb0] active:translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    +
                  </button>

                  <input
                    type="range"
                    aria-label={`${f.label} slider`}
                    min={f.isOvers ? 0 : f.min}
                    max={f.isOvers ? maxOvers * 6 : Math.max(f.max, 1)}
                    step={1}
                    value={
                      f.isOvers
                        ? totalBallsSlider
                        : Number.isNaN(val)
                        ? 0
                        : Math.min(Math.max(val, f.min), Math.max(f.max, 1))
                    }
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (f.isOvers) {
                        const ov = Math.floor(v / 6);
                        const bl = v % 6;
                        updateField("overs", Number(`${ov}.${bl}`));
                      } else {
                        updateField(f.key, v);
                      }
                    }}
                    className="pixel-slider min-w-0 flex-1"
                  />
                </div>

                {err && (
                  <p role="alert" className="mt-1 text-[11px] font-semibold text-red-700">
                    {err}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Predict Stone Button */}
        <button
          type="button"
          onClick={onPredict}
          disabled={hasErrors || isBusy}
          className="pixel-stone-btn mt-3.5 flex min-h-[48px] w-full items-center justify-center gap-2 border-2 border-[#14532d] bg-[#22c55e] px-4 py-3 font-pixel text-[10px] sm:text-xs text-[#052e16] disabled:cursor-not-allowed disabled:opacity-55 focus:outline-none focus:ring-2 focus:ring-yellow-400"
        >
          {isBusy && (
            <span className="inline-block h-3 w-3 animate-spin border-2 border-[#052e16] border-t-transparent" />
          )}
          <span>{predictLabel}</span>
        </button>

        {/* Quick Scenarios Row */}
        <div className="mt-3.5 border-t-2 border-[#cbbd99] pt-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="font-pixel text-[8px] text-[#574b35]">QUICK SCENARIOS (IPL)</span>
            <span className="text-[10px] text-[#6b5e46]">Instant saved examples</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {PRESET_SCENARIOS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className={`flex min-h-[42px] flex-col items-start justify-center border-2 px-2.5 py-1.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                    active
                      ? "border-[#166534] bg-[#dcfce7]"
                      : "border-[#cbbd99] bg-[#fbf7ec] hover:bg-[#efe6ce]"
                  }`}
                >
                  <span className="font-pixel text-[8px] text-[#14532d]">{preset.label}</span>
                  <span className="mt-0.5 text-[11px] leading-tight text-[#4b4231]">
                    {preset.description}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </motion.section>
  );
};
