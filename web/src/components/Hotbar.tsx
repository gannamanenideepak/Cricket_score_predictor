import React, { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CricketFormat,
  FORMAT_CONFIG,
  MatchInput,
  PRESET_SCENARIOS,
  PresetScenario,
  ValidationErrors,
} from "../types/cricket";

interface HotbarProps {
  format: CricketFormat;
  input: MatchInput;
  errors: ValidationErrors;
  onChange: (next: MatchInput) => void;
  onPredict: () => void;
  onSelectPreset: (preset: PresetScenario) => void;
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

function SlotIcon({ kind }: { kind: keyof MatchInput }) {
  switch (kind) {
    case "runs":
      return (
        <svg viewBox="0 0 10 10" className="h-3.5 w-3.5 shrink-0" shapeRendering="crispEdges">
          <rect x="1" y="1" width="8" height="8" fill="#166534" />
          <rect x="2" y="2" width="6" height="6" fill="#4ade80" />
        </svg>
      );
    case "wickets":
      return (
        <svg viewBox="0 0 10 10" className="h-3.5 w-3.5 shrink-0" shapeRendering="crispEdges">
          <rect x="2" y="2" width="1" height="7" fill="#d97706" />
          <rect x="4" y="2" width="1" height="7" fill="#d97706" />
          <rect x="6" y="2" width="1" height="7" fill="#d97706" />
          <rect x="2" y="1" width="5" height="1" fill="#fde047" />
        </svg>
      );
    case "overs":
      return (
        <svg viewBox="0 0 10 10" className="h-3.5 w-3.5 shrink-0" shapeRendering="crispEdges">
          <rect x="2" y="2" width="6" height="6" fill="#dc2626" />
          <rect x="2" y="4" width="6" height="2" fill="#fecaca" />
        </svg>
      );
    case "striker":
      return (
        <svg viewBox="0 0 10 10" className="h-3.5 w-3.5 shrink-0" shapeRendering="crispEdges">
          <rect x="4" y="1" width="2" height="2" fill="#78350f" />
          <rect x="3" y="3" width="4" height="6" fill="#eab308" />
        </svg>
      );
    case "non_striker":
      return (
        <svg viewBox="0 0 10 10" className="h-3.5 w-3.5 shrink-0" shapeRendering="crispEdges">
          <rect x="1" y="3" width="3" height="5" fill="#2563eb" />
          <rect x="6" y="3" width="3" height="5" fill="#0ea5e9" />
        </svg>
      );
  }
}

export const Hotbar: React.FC<HotbarProps> = ({
  format,
  input,
  errors,
  onChange,
  onPredict,
  onSelectPreset,
  apiStatus,
  predictState,
  activePresetId,
  reducedMotion,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dragStartRef = useRef<{ field: keyof MatchInput; startX: number; startVal: number } | null>(
    null
  );

  const maxOvers = FORMAT_CONFIG[format].maxOvers;
  const maxRuns = format === "odi" ? 500 : 350;
  const hasErrors = Object.keys(errors).length > 0;
  const isBusy = predictState === "loading" || predictState === "warming";

  const updateField = (field: keyof MatchInput, value: number) => {
    onChange({ ...input, [field]: value });
  };

  const slots: Array<{
    key: keyof MatchInput;
    label: string;
    short: string;
    min: number;
    max: number;
    isOvers?: boolean;
  }> = [
    { key: "runs", label: "Runs", short: "RUNS", min: 0, max: maxRuns },
    { key: "wickets", label: "Wickets", short: "WKTS", min: 0, max: 10 },
    { key: "overs", label: "Overs", short: "OVRS", min: 0, max: maxOvers, isOvers: true },
    { key: "striker", label: "Striker", short: "STRK", min: 0, max: Math.max(input.runs, 0) },
    {
      key: "non_striker",
      label: "Non-Striker",
      short: "N-STR",
      min: 0,
      max: Math.max(input.runs, 0),
    },
  ];

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    field: keyof MatchInput,
    currentVal: number
  ) => {
    if ((e.target as HTMLElement).tagName === "INPUT" || (e.target as HTMLElement).tagName === "BUTTON") {
      return;
    }
    dragStartRef.current = { field, startX: e.clientX, startVal: currentVal };
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag) return;
    const dx = Math.round((e.clientX - drag.startX) / 8);
    if (dx === 0) return;

    if (drag.field === "overs") {
      updateField("overs", stepOversCricket(drag.startVal, dx, maxOvers));
    } else {
      const slot = slots.find((s) => s.key === drag.field)!;
      updateField(drag.field, Math.min(slot.max, Math.max(slot.min, drag.startVal + dx)));
    }
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const predictLabel =
    predictState === "warming"
      ? "Waking..."
      : predictState === "loading"
      ? "Bowling..."
      : apiStatus === "warming"
      ? "Predict (Waking)"
      : "Predict final score";

  return (
    <div className="relative mx-auto w-full max-w-6xl px-2 pb-2 sm:px-4 sm:pb-3">
      {/* Quick Scenarios Pop-up Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="mb-2 border-4 border-[#3a423c] bg-[#141a15]/95 p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.7)] backdrop-blur-md"
          >
            <div className="mb-2 flex items-center justify-between border-b border-[#2d3a30] pb-1.5">
              <span className="font-pixel text-[8px] text-yellow-300">
                QUICK SCENARIOS (SAVED IPL EXAMPLES)
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="font-pixel text-[8px] text-slate-300 hover:text-white"
              >
                CLOSE ×
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-5">
              {PRESET_SCENARIOS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onSelectPreset(preset);
                      setDrawerOpen(false);
                    }}
                    className={`flex flex-col items-start border-2 p-2 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-yellow-400 ${
                      active
                        ? "border-yellow-400 bg-[#1f3323]"
                        : "border-[#3a423c] bg-[#1a221c] hover:bg-[#232e26]"
                    }`}
                  >
                    <span className="font-pixel text-[8px] text-emerald-300">{preset.label}</span>
                    <span className="mt-1 text-[10px] leading-tight text-slate-300">
                      {preset.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Inventory-Style Floating Hotbar (dark glass + wooden trim) */}
      <div className="flex flex-wrap items-stretch justify-center gap-1.5 border-[3px] border-[#6b4423] bg-[#0e1410]/85 p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md sm:flex-nowrap sm:justify-between">
        {/* 5 Inventory Slots (2 rows on mobile, 1 row on desktop) */}
        <div className="grid w-full grid-cols-3 gap-1 sm:flex sm:flex-1 sm:gap-1.5">
          {slots.map((s) => {
            const val = input[s.key];
            const err = errors[s.key];

            return (
              <div
                key={s.key}
                onPointerDown={(e) => handlePointerDown(e, s.key, val)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                title={`${s.label} — type, arrow keys, +/-, or drag horizontally`}
                className={`group relative flex cursor-ew-resize flex-col items-center justify-between border-2 px-1 py-1 sm:flex-1 sm:px-2 ${
                  err
                    ? "border-red-500 bg-[#2b1214]"
                    : "border-[#4b554e] bg-[#242925] hover:border-yellow-400/70"
                }`}
              >
                {/* Small Red Error Tooltip */}
                {err && (
                  <div
                    role="alert"
                    className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-48 -translate-x-1/2 border-2 border-red-400 bg-[#2b1214] px-2 py-1 text-center text-[10px] font-semibold text-red-100 shadow-lg"
                  >
                    {err}
                  </div>
                )}

                <div className="flex items-center gap-1">
                  <SlotIcon kind={s.key} />
                  <span className="font-pixel text-[6px] sm:text-[7px] text-[#cbd5e1]">
                    {s.short}
                  </span>
                </div>

                <div className="my-0.5 flex w-full items-center justify-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Decrease ${s.label}`}
                    onClick={() => {
                      if (s.isOvers) {
                        updateField("overs", stepOversCricket(val, -1, maxOvers));
                      } else {
                        updateField(s.key, Math.max(s.min, val - 1));
                      }
                    }}
                    className="flex h-6 w-5 shrink-0 items-center justify-center border border-[#525b54] bg-[#161a17] font-mono text-xs font-bold text-white hover:bg-[#333c35] active:translate-y-0.5"
                  >
                    -
                  </button>

                  <input
                    aria-label={s.label}
                    type="number"
                    min={s.min}
                    max={s.max}
                    step={s.isOvers ? 0.1 : 1}
                    value={Number.isNaN(val) ? "" : val}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "") {
                        updateField(s.key, NaN);
                        return;
                      }
                      const parsed = s.isOvers ? parseFloat(raw) : parseInt(raw, 10);
                      updateField(s.key, parsed);
                    }}
                    className="w-full min-w-0 bg-transparent text-center font-mono text-sm sm:text-base font-extrabold text-white focus:bg-[#101411] focus:outline-none"
                  />

                  <button
                    type="button"
                    aria-label={`Increase ${s.label}`}
                    onClick={() => {
                      if (s.isOvers) {
                        updateField("overs", stepOversCricket(val, 1, maxOvers));
                      } else {
                        updateField(s.key, Math.min(s.max, val + 1));
                      }
                    }}
                    className="flex h-6 w-5 shrink-0 items-center justify-center border border-[#525b54] bg-[#161a17] font-mono text-xs font-bold text-white hover:bg-[#333c35] active:translate-y-0.5"
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Side of Hotbar: Quick Scenarios Drawer Toggle + Big Green Stone Predict Button */}
        <div className="flex w-full items-stretch gap-1.5 sm:w-auto">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-expanded={drawerOpen}
            className="min-h-[44px] border-2 border-[#4b554e] bg-[#242925] px-2.5 py-1 font-pixel text-[7px] sm:text-[8px] text-yellow-300 hover:bg-[#303732] focus:outline-none focus:ring-2 focus:ring-yellow-400"
          >
            Presets {drawerOpen ? "▼" : "▲"}
          </button>

          <button
            type="button"
            onClick={onPredict}
            disabled={hasErrors || isBusy}
            className="pixel-stone-btn flex min-h-[44px] flex-1 items-center justify-center gap-2 border-2 border-[#14532d] bg-[#22c55e] px-3.5 py-2 font-pixel text-[9px] sm:text-[10px] text-[#052e16] disabled:cursor-not-allowed disabled:opacity-55 focus:outline-none focus:ring-2 focus:ring-yellow-400 sm:flex-initial"
          >
            {isBusy && (
              <span className="inline-block h-3 w-3 animate-spin border-2 border-[#052e16] border-t-transparent" />
            )}
            <span>{predictLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
