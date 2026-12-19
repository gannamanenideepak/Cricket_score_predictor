import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AllMetricsResponse,
  CricketFormat,
  FALLBACK_METRICS,
  FORMAT_CONFIG,
  MatchInput,
  PresetScenario,
  PredictResponse,
  getRandomRealisticInput,
  validateMatchInput,
} from "./types/cricket";
import { ApiError, fetchMetrics, pingHealth, predictScore } from "./api/client";
import { MatchEventType, StadiumScene3D, StadiumSceneHandle, WicketKind } from "./voxel/StadiumScene3D";
import { Hotbar } from "./components/Hotbar";
import { ProjectInfoModal } from "./components/ProjectInfoModal";
import { AnalyticsModal } from "./components/AnalyticsModal";
import { LbwQuizModal } from "./components/LbwQuizModal";
import { RealCricketMode } from "./components/RealCricketMode";
import {
  playBatCrack,
  playCardFlip,
  playCrowdCheer,
  playWicketStumps,
  setAmbientCrowd,
} from "./utils/sound";

function getInitialTheme(): boolean {
  if (typeof window === "undefined") return false;
  const saved = window.localStorage.getItem("cm_theme_v4");
  if (saved === "night") return true;
  if (saved === "day") return false;
  return false; // Bright Day default showcasing procedural voxel textures & shadows
}

function getInitialSound(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("cm_sound") === "on";
}

function getInitialReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function advanceCricketOvers(overs: number): number {
  const safeOvers = Number.isFinite(overs) && overs >= 0 ? overs : 0;
  const completed = Math.floor(safeOvers);
  const ball = Math.round((safeOvers - completed) * 10);
  if (ball >= 5) return completed + 1;
  return Number(`${completed}.${ball + 1}`);
}

export default function App() {
  const sceneRef = useRef<StadiumSceneHandle | null>(null);
  const audioTimerRef = useRef<number | null>(null);

  const [format, setFormat] = useState<CricketFormat>("ipl");
  const [initialSample, setInitialSample] = useState<MatchInput>(() => ({
    runs: 181,
    wickets: 5,
    overs: 15.4,
    striker: 42,
    non_striker: 24,
  }));
  const [input, setInput] = useState<MatchInput>(() => initialSample);
  const inputRef = useRef<MatchInput>(input);
  inputRef.current = input;
  const [isSampleMatch, setIsSampleMatch] = useState(true);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

  const [isNight, setIsNight] = useState<boolean>(getInitialTheme);
  const [enteredStadium, setEnteredStadium] = useState<boolean>(false);
  const [isOrbiting, setIsOrbiting] = useState<boolean>(false);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [simulateOpen, setSimulateOpen] = useState<boolean>(false);
  const [soundOn, setSoundOn] = useState<boolean>(getInitialSound);
  const [reducedMotion] = useState<boolean>(getInitialReducedMotion);

  const [apiStatus, setApiStatus] = useState<"warming" | "ready" | "error">("warming");
  const [predictState, setPredictState] = useState<
    "idle" | "warming" | "loading" | "success" | "error"
  >("success");
  const [prediction, setPrediction] = useState<PredictResponse | null>({
    predicted: 132,
    min_score: 128,
    max_score: 136,
    crr: 11.55,
    crr_projection: 231,
    remaining_overs: 4.3,
    remaining_runs: 0,
    balls_left: 26,
    runs_per_remaining_over: 0,
  });
  const [predictionSource, setPredictionSource] = useState<"saved-example" | "live-api" | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultExpanded, setResultExpanded] = useState<boolean>(false);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [analyticsOpen, setAnalyticsOpen] = useState<boolean>(false);
  const [lbwQuizOpen, setLbwQuizOpen] = useState<boolean>(false);
  const [realCricketOpen, setRealCricketOpen] = useState<boolean>(false);

  const [metrics, setMetrics] = useState<AllMetricsResponse>(FALLBACK_METRICS);
  const [metricsSource, setMetricsSource] = useState<"live" | "saved">("saved");

  // Sync live score to 3D Voxel Stadium Scoreboard
  useEffect(() => {
    sceneRef.current?.updateScore({
      total: Number.isNaN(input.runs) ? 0 : input.runs,
      wickets: Number.isNaN(input.wickets) ? 0 : input.wickets,
      overs: Number.isNaN(input.overs) ? "0.0" : input.overs.toFixed(1),
      predicted: prediction?.predicted ?? null,
    });
  }, [input, prediction]);

  useEffect(() => {
    try {
      window.localStorage.setItem("cm_theme_v4", isNight ? "night" : "day");
      window.localStorage.setItem("cm_sound", soundOn ? "on" : "off");
    } catch {
      // ignore
    }
    setAmbientCrowd(soundOn);
    return () => setAmbientCrowd(false);
  }, [isNight, soundOn]);

  // Silent /health wake-up ping & /metrics fetch on mount
  useEffect(() => {
    let active = true;
    (async () => {
      const ok = await pingHealth();
      if (!active) return;
      if (ok) {
        setApiStatus("ready");
        const liveMetrics = await fetchMetrics();
        if (active && liveMetrics) {
          setMetrics(liveMetrics);
          setMetricsSource("live");
        }
      } else {
        setApiStatus("error");
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Auto-collapse floating result card after 7s into a compact chip
  useEffect(() => {
    if (!resultExpanded || predictState !== "success") return;
    const t = window.setTimeout(() => setResultExpanded(false), 7000);
    return () => window.clearTimeout(t);
  }, [resultExpanded, predictState]);

  const errors = useMemo(() => validateMatchInput(format, input), [format, input]);

  const scheduleAudio = useCallback((fn: () => void, delayMs = 1450) => {
    if (audioTimerRef.current !== null) {
      window.clearTimeout(audioTimerRef.current);
    }
    audioTimerRef.current = window.setTimeout(() => {
      audioTimerRef.current = null;
      fn();
    }, delayMs);
  }, []);

  useEffect(() => {
    return () => {
      if (audioTimerRef.current !== null) {
        window.clearTimeout(audioTimerRef.current);
      }
    };
  }, []);

  const triggerMatchEvent = useCallback(
    (ev: MatchEventType, wicketMode?: WicketKind) => {
      const maxOvers = FORMAT_CONFIG[format].maxOvers;
      const cur = inputRef.current;
      const inningsOver =
        (Number.isFinite(cur.wickets) && cur.wickets >= 10) ||
        (Number.isFinite(cur.overs) && cur.overs >= maxOvers);

      if (
        inningsOver &&
        (ev === "4" || ev === "6" || ev === "wicket" || ev === "dot" || ev === "bowl")
      ) {
        setAutoPlay(false);
        return;
      }

      setIsSampleMatch(false);
      sceneRef.current?.playEvent(ev, wicketMode);
      const isInningsDone = (prev: MatchInput) =>
        (Number.isFinite(prev.wickets) && prev.wickets >= 10) ||
        (Number.isFinite(prev.overs) && prev.overs >= maxOvers);

      if (ev === "4" || ev === "6") {
        const runsAdd = ev === "6" ? 6 : 4;
        setInput((prev) => {
          if (isInningsDone(prev)) return prev;
          const safeRuns = Number.isFinite(prev.runs) ? prev.runs : 0;
          const safeStriker = Number.isFinite(prev.striker) ? prev.striker : 0;
          return {
            ...prev,
            runs: safeRuns + runsAdd,
            striker: safeStriker + runsAdd,
            overs: Math.min(maxOvers, advanceCricketOvers(prev.overs)),
          };
        });
        // Sync crowd roar with the ball reaching the bat (~1.45s)
        scheduleAudio(() => {
          playCrowdCheer(soundOn, ev === "6" ? "6" : "4");
        }, 1450);
      } else if (ev === "wicket") {
        setInput((prev) => {
          if (isInningsDone(prev)) return prev;
          const safeWickets = Number.isFinite(prev.wickets) ? prev.wickets : 0;
          return {
            ...prev,
            wickets: Math.min(10, safeWickets + 1),
            striker: 0,
            overs: Math.min(maxOvers, advanceCricketOvers(prev.overs)),
          };
        });
        // Sync stump rattle + pin-drop silence with the ball hitting the stumps (~1.45s)
        scheduleAudio(() => {
          playWicketStumps(soundOn);
        }, 1450);
      } else if (ev === "dot") {
        setInput((prev) => {
          if (isInningsDone(prev)) return prev;
          return {
            ...prev,
            overs: Math.min(maxOvers, advanceCricketOvers(prev.overs)),
          };
        });
      } else if (ev === "bowl") {
        const runsAdd = Math.random() > 0.5 ? 1 : 0;
        setInput((prev) => {
          if (isInningsDone(prev)) return prev;
          const safeRuns = Number.isFinite(prev.runs) ? prev.runs : 0;
          const safeStriker = Number.isFinite(prev.striker) ? prev.striker : 0;
          return {
            ...prev,
            runs: safeRuns + runsAdd,
            striker: safeStriker + runsAdd,
            overs: Math.min(maxOvers, advanceCricketOvers(prev.overs)),
          };
        });
      }
    },
    [format, soundOn, scheduleAudio]
  );

  // Auto-Play Match Loop
  useEffect(() => {
    if (!autoPlay) return;
    const events: MatchEventType[] = ["bowl", "dot", "4", "discuss", "6", "run", "wicket"];
    let idx = 0;
    const id = window.setInterval(() => {
      triggerMatchEvent(events[idx % events.length]);
      idx += 1;
    }, 3600);
    return () => window.clearInterval(id);
  }, [autoPlay, triggerMatchEvent]);

  const handleFormatChange = (nextFmt: CricketFormat) => {
    setFormat(nextFmt);
    const fresh = getRandomRealisticInput(nextFmt);
    setInitialSample(fresh);
    setInput(fresh);
    setIsSampleMatch(true);
    setActivePresetId(null);
    setPrediction(null);
    setPredictionSource(null);
    setPredictState("idle");
    setErrorMessage(null);
    setResultExpanded(false);
  };

  const handleInputChange = (next: MatchInput) => {
    setInput(next);
    setIsSampleMatch(false);
    setActivePresetId(null);
  };

  const handleSelectPreset = (preset: PresetScenario) => {
    setFormat("ipl");
    setInput(preset.input);
    setIsSampleMatch(false);
    setActivePresetId(preset.id);
    setErrorMessage(null);

    setPrediction(preset.savedIplResult);
    setPredictionSource("saved-example");
    setPredictState("success");
    setResultExpanded(true);

    if (preset.mood === "collapse") {
      sceneRef.current?.playEvent("wicket");
      scheduleAudio(() => playWicketStumps(soundOn), 1450);
    } else if (preset.mood === "explosive") {
      sceneRef.current?.playEvent("6");
      scheduleAudio(() => playCrowdCheer(soundOn, "6"), 1450);
    } else if (preset.mood === "boundary") {
      sceneRef.current?.playEvent("4");
      scheduleAudio(() => playCrowdCheer(soundOn, "4"), 1450);
    } else {
      sceneRef.current?.playEvent("bowl");
    }
  };

  const handleRandomize = () => {
    const fresh = getRandomRealisticInput(format);
    setInput(fresh);
    setIsSampleMatch(false);
    setActivePresetId(null);
    setPrediction(null);
    setPredictionSource(null);
    setPredictState("idle");
    setErrorMessage(null);
    setResultExpanded(false);
  };

  const handleReset = () => {
    setAutoPlay(false);
    setInput(initialSample);
    setIsSampleMatch(true);
    setActivePresetId(null);
    setPrediction(null);
    setPredictionSource(null);
    setPredictState("idle");
    setErrorMessage(null);
    setResultExpanded(false);
  };

  const handlePredict = async () => {
    if (Object.keys(errors).length > 0) return;
    setErrorMessage(null);
    setPredictState(apiStatus === "warming" ? "warming" : "loading");
    setResultExpanded(true);

    try {
      const res = await predictScore(format, input, 60000);
      setApiStatus("ready");
      setPrediction(res);
      setPredictionSource("live-api");
      setPredictState("success");
      setResultExpanded(true);
      playCardFlip(soundOn);

      if (metricsSource === "saved") {
        fetchMetrics().then((m) => {
          if (m) {
            setMetrics(m);
            setMetricsSource("live");
          }
        });
      }

      const par = FORMAT_CONFIG[format].parScore;
      if (input.wickets >= 5 || res.predicted < par - 25) {
        sceneRef.current?.playEvent("wicket");
        scheduleAudio(() => playWicketStumps(soundOn), 1450);
      } else if (res.predicted >= par + 25) {
        sceneRef.current?.playEvent("6");
        scheduleAudio(() => playCrowdCheer(soundOn, "6"), 1450);
      } else if (res.predicted >= par) {
        sceneRef.current?.playEvent("4");
        scheduleAudio(() => playCrowdCheer(soundOn, "4"), 1450);
      } else {
        sceneRef.current?.playEvent("bowl");
      }
    } catch (err) {
      setPredictState("error");
      setResultExpanded(true);
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Unexpected error reaching the prediction API.");
      }
    }
  };

  const handleBallHit = useCallback(() => {
    playBatCrack(soundOn);
  }, [soundOn]);

  const handleEnterStadium = useCallback(() => {
    setEnteredStadium(true);
    setIsOrbiting(false);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#060b1a] select-none">
      {/* 3D VOXEL MINECRAFT STADIUM SCENE */}
      <StadiumScene3D
        ref={sceneRef}
        isNight={isNight}
        enteredStadium={enteredStadium}
        reducedMotion={reducedMotion}
        overs={input.overs}
        format={format}
        onEnterStadium={handleEnterStadium}
        onOrbitActiveChange={setIsOrbiting}
        onBallHit={handleBallHit}
      />

      {/* AERIAL 360 INTRO OVERLAY (no buttons; disappears when user zooms down into stadium) */}
      <AnimatePresence>
        {!enteredStadium && (
          <motion.div
            key="stadium-intro"
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, transition: { duration: 0.4 } }}
            className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between px-4 py-7 sm:py-10"
          >
            {/* Top animated title + ML statement */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: -24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -28 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col items-center text-center"
            >
              <div className="border-2 border-[#eab308]/80 bg-[#0e1410]/75 px-4 py-2 shadow-2xl backdrop-blur-sm sm:px-6 sm:py-3">
                <h1 className="font-pixel text-lg tracking-wider text-[#fde047] drop-shadow-[0_3px_0_rgba(0,0,0,0.95)] sm:text-3xl">
                  CREASE MASTER
                </h1>
              </div>
              <motion.p
                initial={reducedMotion ? false : { opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18, duration: 0.45 }}
                className="mt-2.5 border border-[#6b4423] bg-[#0e1410]/80 px-3 py-1 font-pixel text-[8px] tracking-wide text-[#f4edd8] shadow-lg backdrop-blur-sm sm:text-[10px]"
              >
                ML CRICKET SCORE PREDICTOR · PREDICT FINAL SCORE
              </motion.p>
            </motion.div>

            {/* Bottom 360 roam & zoom instruction */}
            <motion.div
              initial={reducedMotion ? false : { opacity: 0, y: 20 }}
              animate={
                reducedMotion
                  ? { opacity: 1, y: 0 }
                  : { opacity: 1, y: [0, -5, 0] }
              }
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
              transition={
                reducedMotion
                  ? { duration: 0.3 }
                  : {
                      opacity: { duration: 0.5, delay: 0.25 },
                      y: { duration: 2.4, repeat: Infinity, ease: "easeInOut" },
                    }
              }
              className="border-2 border-[#eab308]/85 bg-[#0e1410]/85 px-3.5 py-2 text-center shadow-xl backdrop-blur-md sm:px-5 sm:py-2.5"
            >
              <p className="font-pixel text-[8px] text-yellow-300 sm:text-[10px]">
                ↻ CLICK &amp; DRAG TO ROAM 360°
              </p>
              <p className="mt-1 text-[10px] font-medium text-[#f4edd8]/90 sm:text-xs">
                Scroll or pinch down into the stadium to start predicting
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SLIM FLOATING TOP BAR (hidden during intro; slides UP smoothly while orbiting) */}
      {enteredStadium && (
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 px-2.5 pt-2 sm:px-4 sm:pt-2.5">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
          <motion.div
            initial={reducedMotion ? false : { y: -40, opacity: 0 }}
            animate={{
              y: isOrbiting ? -70 : 0,
              opacity: isOrbiting ? 0 : 1,
            }}
            transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={`flex flex-wrap items-center gap-1.5 ${
              isOrbiting ? "pointer-events-none" : "pointer-events-auto"
            }`}
          >
            <div className="flex items-center gap-1.5 border-2 border-[#6b4423] bg-[#0e1410]/85 px-2 py-1 backdrop-blur-md">
              <img src="/favicon.svg" alt="" className="pixelated h-4 w-4 sm:h-5 sm:w-5" />
              <span className="font-pixel text-[8px] sm:text-[10px] text-[#f4edd8]">
                CREASE MASTER 3D
              </span>
            </div>

            <nav aria-label="Cricket format" className="flex items-center gap-1">
              {(["ipl", "t20", "odi"] as CricketFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handleFormatChange(fmt)}
                  aria-pressed={format === fmt}
                  className={`min-h-[28px] border-2 px-1.5 py-0.5 font-pixel text-[7px] sm:px-2 sm:text-[8px] transition-colors focus:outline-none focus:ring-2 focus:ring-yellow-400 ${
                    format === fmt
                      ? "border-[#eab308] bg-[#2a2210]/90 text-yellow-300"
                      : "border-[#5c3d22] bg-[#0e1410]/80 text-[#cbd5e1] hover:bg-[#1a221c]"
                  }`}
                >
                  {FORMAT_CONFIG[fmt].shortLabel}
                </button>
              ))}
            </nav>
          </motion.div>

          {/* Center Status Badge */}
          <motion.div
            initial={reducedMotion ? false : { y: -40, opacity: 0 }}
            animate={{
              y: isOrbiting ? -70 : 0,
              opacity: isOrbiting ? 0 : 1,
            }}
            transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={`hidden md:flex ${isOrbiting ? "pointer-events-none" : "pointer-events-auto"}`}
          >
            <div
              role="status"
              aria-live="polite"
              className="inline-flex min-h-[28px] items-center gap-1.5 border-2 border-[#5c3d22] bg-[#0e1410]/85 px-2.5 py-0.5 text-[10px] font-semibold text-[#f4edd8] backdrop-blur-md"
            >
              <span
                className={`h-2 w-2 ${
                  apiStatus === "ready"
                    ? "bg-emerald-400"
                    : apiStatus === "warming"
                    ? `bg-amber-300 ${reducedMotion ? "" : "animate-ping"}`
                    : "bg-red-400"
                }`}
              />
              <span>
                {apiStatus === "ready"
                  ? "Ready"
                  : apiStatus === "warming"
                  ? "Warming up the stadium..."
                  : "Offline"}
              </span>
            </div>
          </motion.div>

          {/* Right Icon Menu (slides UP smoothly while orbiting) */}
          <motion.div
            initial={reducedMotion ? false : { y: -40, opacity: 0 }}
            animate={{
              y: isOrbiting ? -70 : 0,
              opacity: isOrbiting ? 0 : 1,
            }}
            transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
            className={`flex items-center gap-1 ${
              isOrbiting ? "pointer-events-none" : "pointer-events-auto"
            }`}
          >
            <button
              type="button"
              onClick={() => sceneRef.current?.resetCamera()}
              title="Return camera to default Pitch View"
              className="flex h-8 items-center justify-center border-2 border-[#4ade80]/80 bg-[#0e1410]/85 px-2 font-pixel text-[7px] text-emerald-300 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
            >
              Pitch View
            </button>
            <button
              type="button"
              onClick={() => setAnalyticsOpen(true)}
              title="ML Comparison & Match Analytics"
              className="flex h-8 items-center justify-center border-2 border-sky-400/80 bg-[#0e1410]/85 px-2 font-pixel text-[7px] text-sky-300 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
            >
              Analytics
            </button>
            <button
              type="button"
              onClick={() => setLbwQuizOpen(true)}
              title="LBW Umpire Quiz (Fast & Spin)"
              className="flex h-8 items-center justify-center border-2 border-amber-400/80 bg-[#0e1410]/85 px-2 font-pixel text-[7px] text-amber-300 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
            >
              LBW
            </button>
            <button
              type="button"
              onClick={() => setRealCricketOpen(true)}
              title="Play Real Cricket (Batting Mode)"
              className="flex h-8 items-center justify-center border-2 border-orange-500 bg-orange-950/90 px-2 font-pixel text-[7px] text-orange-200 backdrop-blur-md hover:bg-orange-900 focus:outline-none focus:ring-2 focus:ring-yellow-400"
            >
              Play
            </button>
              <button
                type="button"
                onClick={() => setIsNight((v) => !v)}
                title={isNight ? "Switch to Day" : "Switch to Night"}
                aria-label={isNight ? "Switch to Day" : "Switch to Night"}
                className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#5c3d22] bg-[#0e1410]/85 text-xs text-yellow-200 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                {isNight ? "☀" : "☾"}
              </button>
              <button
                type="button"
                onClick={() => setSoundOn((v) => !v)}
                title={soundOn ? "Mute Stadium Audio" : "Enable Stadium Audio (3-level crowd)"}
                aria-label={soundOn ? "Mute Stadium Audio" : "Enable Stadium Audio"}
                aria-pressed={soundOn}
                className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#5c3d22] bg-[#0e1410]/85 text-xs text-emerald-200 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                {soundOn ? "♪" : "✕"}
              </button>
              <button
                type="button"
                onClick={handleRandomize}
                title="Randomize match state"
                aria-label="Randomize match state"
                className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#5c3d22] bg-[#0e1410]/85 text-xs text-slate-200 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                🎲
              </button>
              <button
                type="button"
                onClick={handleReset}
                title="Reset to sample match"
                aria-label="Reset to sample match"
                className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#5c3d22] bg-[#0e1410]/85 text-xs text-slate-200 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                ↺
              </button>
              <button
                type="button"
                onClick={() => setInfoOpen(true)}
                title="Project info"
                aria-label="Open project info"
                className="flex h-8 w-8 shrink-0 items-center justify-center border-2 border-[#eab308] bg-[#0e1410]/90 font-pixel text-[9px] text-yellow-300 backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                i
              </button>
          </motion.div>
        </div>

        <motion.div
          animate={{
            y: isOrbiting ? -40 : 0,
            opacity: isOrbiting ? 0 : 1,
          }}
          transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto mt-1 flex max-w-7xl items-center justify-between gap-2"
        >
          {isSampleMatch ? (
            <span className="border border-[#5c3d22] bg-[#0e1410]/80 px-2 py-0.5 text-[10px] text-[#f4edd8] backdrop-blur-sm">
              3D Voxel Stadium · Click &amp; drag anywhere to orbit
            </span>
          ) : (
            <span />
          )}
          <div className="pointer-events-auto flex md:hidden">
            <span className="border border-[#5c3d22] bg-[#0e1410]/85 px-1.5 py-0.5 text-[9px] font-semibold text-[#f4edd8]">
              {apiStatus === "ready" ? "Ready" : apiStatus === "warming" ? "Warming..." : "Offline"}
            </span>
          </div>
        </motion.div>
      </header>
      )}

      {/* FLOATING RESULT CARD / COLLAPSIBLE TRAY (slides LEFT smoothly while orbiting) */}
      {enteredStadium && (
      <motion.div
        initial={reducedMotion ? false : { x: -120, opacity: 0 }}
        animate={{
          x: isOrbiting ? -260 : 0,
          opacity: isOrbiting ? 0 : 1,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`pointer-events-none absolute left-2.5 top-20 z-30 max-w-[260px] sm:left-4 sm:top-16 sm:max-w-xs ${
          isOrbiting ? "pointer-events-none" : ""
        }`}
      >
        <AnimatePresence mode="wait">
          {(predictState === "warming" || predictState === "loading") && (
            <motion.div
              key="loading"
              initial={reducedMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="status"
              aria-live="polite"
              className="pointer-events-auto border-2 border-[#eab308] bg-[#0e1410]/92 p-2.5 text-xs text-[#f4edd8] shadow-lg backdrop-blur-md"
            >
              <p className="font-pixel text-[8px] text-yellow-300">
                {predictState === "warming" ? "WAKING SERVER..." : "PREDICTING..."}
              </p>
              <p className="mt-1 text-[11px]">
                The bowler is still lacing up... first prediction can take up to 40 seconds.
              </p>
            </motion.div>
          )}

          {predictState === "error" && errorMessage && (
            <motion.div
              key="error"
              initial={reducedMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="pointer-events-auto border-2 border-red-500 bg-[#2a1215]/95 p-2.5 text-xs text-red-100 shadow-lg"
            >
              <p className="font-pixel text-[8px] text-red-300">API UNREACHABLE</p>
              <p className="mt-1 text-[11px]">{errorMessage}</p>
              <button
                type="button"
                onClick={handlePredict}
                className="mt-2 border border-red-300 bg-red-600 px-2 py-1 font-pixel text-[8px] text-white hover:bg-red-500"
              >
                Retry
              </button>
            </motion.div>
          )}

          {prediction && predictState === "success" && resultExpanded && (
            <motion.div
              key="result-open"
              initial={reducedMotion ? false : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              aria-live="polite"
              className="pointer-events-auto border-2 border-[#6b4423] bg-[#0e1410]/92 p-2.5 text-[#f4edd8] shadow-xl backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#3a423c] pb-1.5">
                <div>
                  <p className="font-pixel text-[9px] text-yellow-300">
                    Projected: {prediction.predicted}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-200">
                    Estimated range: <strong>{prediction.min_score}–{prediction.max_score}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Collapse result tray"
                  onClick={() => setResultExpanded(false)}
                  className="font-pixel text-[8px] text-slate-300 hover:text-white"
                >
                  −
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-[10px]">
                <div>CRR: {prediction.crr.toFixed(2)}</div>
                <div>@CRR: {prediction.crr_projection}</div>
                <div>Req/Ov: {prediction.runs_per_remaining_over.toFixed(2)}</div>
                <div>Balls: {prediction.balls_left}</div>
              </div>
              <div className="mt-1.5">
                <span className="border border-amber-400/60 bg-amber-950/60 px-1.5 py-0.5 font-pixel text-[6px] text-amber-200">
                  {predictionSource === "saved-example"
                    ? "Saved example from the model"
                    : "Live API prediction"}
                </span>
              </div>
            </motion.div>
          )}

          {prediction && predictState === "success" && !resultExpanded && (
            <motion.button
              key="result-chip"
              type="button"
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              onClick={() => setResultExpanded(true)}
              className="pointer-events-auto border-2 border-[#6b4423] bg-[#0e1410]/90 px-2 py-1 font-pixel text-[8px] text-yellow-300 shadow-md backdrop-blur-md hover:bg-[#1a221c]"
            >
              Result: {prediction.predicted} ({prediction.min_score}-{prediction.max_score}) ▼
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
      )}

      {/* LEFT SIMULATE PANEL (collapsible, slides LEFT smoothly while orbiting) */}
      {enteredStadium && (
      <motion.div
        initial={reducedMotion ? false : { x: -120, opacity: 0 }}
        animate={{
          x: isOrbiting ? -260 : 0,
          opacity: isOrbiting ? 0 : 1,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`absolute left-2.5 top-32 z-30 w-44 sm:left-4 sm:top-28 ${
          isOrbiting ? "pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setSimulateOpen((o) => !o)}
          className="flex w-full items-center justify-between border-2 border-[#5c3d22] bg-[#0e1410]/90 px-2.5 py-1.5 font-pixel text-[8px] text-yellow-300 shadow-md backdrop-blur-md hover:bg-[#1a221c]"
        >
          <span>Simulate</span>
          <span>{simulateOpen ? "▲" : "▼"}</span>
        </button>
        {simulateOpen && (
          <div className="mt-1 flex flex-col gap-1.5 border-2 border-[#5c3d22] bg-[#0e1410]/92 p-2 shadow-xl backdrop-blur-md">
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => triggerMatchEvent("bowl")}
                className="border border-[#4b554e] bg-[#242925] px-1.5 py-1 font-pixel text-[7px] text-white hover:bg-[#333c35]"
              >
                Bowl
              </button>
              <button
                type="button"
                onClick={() => triggerMatchEvent("dot")}
                className="border border-slate-500/70 bg-slate-900/80 px-1.5 py-1 font-pixel text-[7px] text-slate-200 hover:bg-slate-800"
              >
                Dot Ball
              </button>
              <button
                type="button"
                onClick={() => triggerMatchEvent("4")}
                className="border border-emerald-500/70 bg-emerald-950/80 px-1.5 py-1 font-pixel text-[7px] text-emerald-300 hover:bg-emerald-900"
              >
                Trigger 4
              </button>
              <button
                type="button"
                onClick={() => triggerMatchEvent("6")}
                className="border border-yellow-400/70 bg-amber-950/80 px-1.5 py-1 font-pixel text-[7px] text-yellow-300 hover:bg-amber-900"
              >
                Trigger 6
              </button>
              <button
                type="button"
                onClick={() => triggerMatchEvent("discuss")}
                className="col-span-2 border border-sky-500/70 bg-sky-950/80 px-1.5 py-1 font-pixel text-[7px] text-sky-300 hover:bg-sky-900"
              >
                Huddle
              </button>
            </div>
            <div className="border-t border-[#3a423c] pt-1.5">
              <p className="mb-1 font-pixel text-[7px] text-red-300">Trigger Wicket</p>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => triggerMatchEvent("wicket")}
                  className="col-span-2 border border-red-500/70 bg-red-950/80 px-1.5 py-1 font-pixel text-[7px] text-red-200 hover:bg-red-900"
                >
                  Random
                </button>
                <button
                  type="button"
                  onClick={() => triggerMatchEvent("wicket", "bowled")}
                  className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[7px] text-red-300 hover:bg-red-900"
                >
                  Bowled
                </button>
                <button
                  type="button"
                  onClick={() => triggerMatchEvent("wicket", "keeper_catch")}
                  className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[7px] text-red-300 hover:bg-red-900"
                >
                  Keeper Catch
                </button>
                <button
                  type="button"
                  onClick={() => triggerMatchEvent("wicket", "fielder_catch")}
                  className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[7px] text-red-300 hover:bg-red-900"
                >
                  Catch
                </button>
                <button
                  type="button"
                  onClick={() => triggerMatchEvent("wicket", "run_out")}
                  className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[7px] text-red-300 hover:bg-red-900"
                >
                  Run Out
                </button>
              </div>
            </div>
          </div>
        )}
      </motion.div>
      )}

      {/* BOTTOM AUTO-PLAY BUTTON + INVENTORY HOTBAR (slides DOWN smoothly while orbiting) */}
      {enteredStadium && (
      <motion.div
        initial={reducedMotion ? false : { y: 120, opacity: 0 }}
        animate={{
          y: isOrbiting ? 180 : 0,
          opacity: isOrbiting ? 0 : 1,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`absolute inset-x-0 bottom-0 z-30 flex flex-col items-center ${
          isOrbiting ? "pointer-events-none" : ""
        }`}
      >
        {/* Auto-Play Match Toggle */}
        <div className="mb-1 flex items-center justify-center px-2">
          <button
            type="button"
            onClick={() => setAutoPlay((a) => !a)}
            aria-pressed={autoPlay}
            className={`border-2 px-3 py-1 font-pixel text-[7px] backdrop-blur-md ${
              autoPlay
                ? "border-yellow-400 bg-yellow-400 text-black"
                : "border-[#5c3d22] bg-[#0e1410]/85 text-sky-300 hover:bg-[#1a221c]"
            }`}
          >
            {autoPlay ? "Stop Auto" : "Auto-Play Match"}
          </button>
        </div>

        {/* Inventory Hotbar */}
        <div className="w-full">
          <Hotbar
            format={format}
            input={input}
            errors={errors}
            onChange={handleInputChange}
            onPredict={handlePredict}
            onSelectPreset={handleSelectPreset}
            apiStatus={apiStatus}
            predictState={predictState}
            activePresetId={activePresetId}
            reducedMotion={reducedMotion}
          />
        </div>
      </motion.div>
      )}

      {/* WOODEN-CREAM PROJECT INFO OVERLAY MODAL */}
      <AnimatePresence>
        {infoOpen && (
          <ProjectInfoModal
            metrics={metrics}
            metricsSource={metricsSource}
            initialFormat={format}
            reducedMotion={reducedMotion}
            onClose={() => setInfoOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ML COMPARISON & ANALYTICS MODAL */}
      <AnimatePresence>
        {analyticsOpen && (
          <AnalyticsModal
            format={format}
            input={input}
            prediction={
              prediction ?? {
                predicted: input.runs + 30,
                min_score: input.runs + 20,
                max_score: input.runs + 40,
                crr: 8.5,
                crr_projection: 170,
                remaining_overs: 5,
                remaining_runs: 30,
                balls_left: 30,
                runs_per_remaining_over: 6.0,
              }
            }
            metrics={metrics}
            reducedMotion={reducedMotion}
            onClose={() => setAnalyticsOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* LBW QUIZ (FAST & SPIN) */}
      <AnimatePresence>
        {lbwQuizOpen && (
          <LbwQuizModal
            reducedMotion={reducedMotion}
            onClose={() => setLbwQuizOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* PLAY REAL CRICKET (BATTING MODE, SEPARATE CAMERA & GRAPHICS) */}
      {realCricketOpen && (
        <RealCricketMode
          reducedMotion={reducedMotion}
          onClose={() => setRealCricketOpen(false)}
        />
      )}
    </div>
  );
}
