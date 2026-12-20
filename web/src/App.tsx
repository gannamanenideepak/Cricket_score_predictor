import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AllMetricsResponse,
  CricketFormat,
  DEFAULT_VENUES,
  FALLBACK_METRICS,
  FORMAT_CONFIG,
  LstmExtras,
  MatchInput,
  ModelType,
  PresetScenario,
  PredictResponse,
  getRandomRealisticInput,
  validateLstmExtras,
  validateMatchInput,
} from "./types/cricket";
import { ApiError, fetchMetrics, fetchVenues, pingHealth, predictScore } from "./api/client";
import {
  BattingShotType,
  BowlingActionType,
  LbwEvaluation,
  MatchEventType,
  PlayEventOptions,
  StadiumScene3D,
  StadiumSceneHandle,
  UmpireDecisionBanner,
  WicketKind,
} from "./voxel/StadiumScene3D";
import type { ScoreboardEventBanner } from "./voxel/stadiumBuilder";
import { GuessGameModal } from "./components/GuessGameModal";
import { Hotbar } from "./components/Hotbar";
import { ProjectInfoModal } from "./components/ProjectInfoModal";
import { AnalyticsModal } from "./components/AnalyticsModal";
import { LbwQuizModal } from "./components/LbwQuizModal";
import { RealCricketMode } from "./components/RealCricketMode";
import { SrhVaultModal } from "./components/SrhVaultModal";
import {
  playBatCrack,
  playCardFlip,
  playCrowdCheer,
  playWicketStumps,
  setAmbientCrowd,
  stopActiveEventSounds,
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

interface BattingActionDef {
  label: string;
  shot: BattingShotType;
  bowling: BowlingActionType;
  ev: "4" | "6" | "dot";
}

const BATTING_GROUPS: { title: string; items: BattingActionDef[] }[] = [
  {
    title: "Front-Foot",
    items: [
      { label: "Cover Drive", shot: "cover_drive", bowling: "good_length", ev: "4" },
      { label: "Straight Drive", shot: "straight_drive", bowling: "good_length", ev: "4" },
      { label: "Sweep", shot: "sweep", bowling: "offspin", ev: "4" },
      { label: "Forward Defense", shot: "forward_defense", bowling: "good_length", ev: "dot" },
      { label: "On Drive", shot: "on_drive", bowling: "inswinger", ev: "4" },
    ],
  },
  {
    title: "Back-Foot",
    items: [
      { label: "Pull Shot", shot: "pull_shot", bowling: "bouncer", ev: "6" },
      { label: "Square Cut", shot: "square_cut", bowling: "seam", ev: "4" },
      { label: "Back-Foot Punch", shot: "back_foot_punch", bowling: "good_length", ev: "4" },
    ],
  },
  {
    title: "Unorthodox",
    items: [
      { label: "Reverse Sweep", shot: "reverse_sweep", bowling: "legspin", ev: "4" },
      { label: "Scoop", shot: "scoop", bowling: "yorker", ev: "6" },
      { label: "Upper Cut", shot: "upper_cut", bowling: "bouncer", ev: "6" },
      { label: "Helicopter", shot: "helicopter_shot", bowling: "yorker", ev: "6" },
    ],
  },
];

const PACE_ACTIONS: { label: string; bowling: BowlingActionType }[] = [
  { label: "Yorker", bowling: "yorker" },
  { label: "Bouncer", bowling: "bouncer" },
  { label: "Good Length", bowling: "good_length" },
  { label: "Seam", bowling: "seam" },
  { label: "Outswinger", bowling: "outswinger" },
  { label: "Inswinger", bowling: "inswinger" },
  { label: "Wide", bowling: "wide" },
];

const SPIN_ACTIONS: { label: string; bowling: BowlingActionType }[] = [
  { label: "Off-Spin", bowling: "offspin" },
  { label: "Leg-Spin", bowling: "legspin" },
];

interface BowlingOutcome {
  ev: MatchEventType;
  shot?: BattingShotType;
  wicketMode?: WicketKind;
}

const BOWLING_OUTCOME_TABLE: Record<BowlingActionType, BowlingOutcome[]> = {
  bouncer: [
    { ev: "6", shot: "pull_shot" },
    { ev: "6", shot: "pull_shot" },
    { ev: "6", shot: "upper_cut" },
    { ev: "wicket", shot: "pull_shot", wicketMode: "fielder_catch" },
    { ev: "dot", shot: "forward_defense" },
  ],
  yorker: [
    { ev: "6", shot: "helicopter_shot" },
    { ev: "6", shot: "scoop" },
    { ev: "wicket", wicketMode: "bowled" },
    { ev: "dot", shot: "forward_defense" },
  ],
  offspin: [
    { ev: "4", shot: "sweep" },
    { ev: "6", shot: "reverse_sweep" },
    { ev: "wicket", shot: "sweep", wicketMode: "fielder_catch" },
    { ev: "dot", shot: "forward_defense" },
  ],
  legspin: [
    { ev: "4", shot: "reverse_sweep" },
    { ev: "6", shot: "sweep" },
    { ev: "wicket", shot: "cover_drive", wicketMode: "keeper_catch" },
    { ev: "dot", shot: "forward_defense" },
  ],
  good_length: [
    { ev: "4", shot: "cover_drive" },
    { ev: "4", shot: "straight_drive" },
    { ev: "dot", shot: "forward_defense" },
    { ev: "wicket", wicketMode: "bowled" },
  ],
  seam: [
    { ev: "4", shot: "back_foot_punch" },
    { ev: "4", shot: "square_cut" },
    { ev: "dot", shot: "forward_defense" },
    { ev: "wicket", shot: "cover_drive", wicketMode: "keeper_catch" },
  ],
  outswinger: [
    { ev: "4", shot: "cover_drive" },
    { ev: "4", shot: "square_cut" },
    { ev: "dot", shot: "forward_defense" },
    { ev: "wicket", shot: "cover_drive", wicketMode: "keeper_catch" },
  ],
  inswinger: [
    { ev: "4", shot: "on_drive" },
    { ev: "4", shot: "straight_drive" },
    { ev: "dot", shot: "forward_defense" },
    { ev: "wicket", wicketMode: "bowled" },
  ],
  wide: [{ ev: "wide" }],
};

function resolveBowlingOutcome(bowling: BowlingActionType): BowlingOutcome {
  const pool = BOWLING_OUTCOME_TABLE[bowling];
  return pool[Math.floor(Math.random() * pool.length)];
}

export default function App() {
  const sceneRef = useRef<StadiumSceneHandle | null>(null);
  const audioTimerRef = useRef<number | null>(null);

  const [format] = useState<CricketFormat>("ipl");
  const [modelType, setModelType] = useState<ModelType>("rf");
  const [venues, setVenues] = useState<string[]>(DEFAULT_VENUES);
  const [lstmExtras, setLstmExtras] = useState<LstmExtras>({
    venue: DEFAULT_VENUES[0],
    runs_last_5: 48,
    wickets_last_5: 1,
  });
  const [initialSample] = useState<MatchInput>(() => ({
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
  const [simulateTab, setSimulateTab] = useState<"batting" | "bowling">("batting");
  const [soundOn, setSoundOn] = useState<boolean>(getInitialSound);
  const [reducedMotion] = useState<boolean>(getInitialReducedMotion);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return window.localStorage.getItem("crease_player_name") || "";
    } catch {
      return "";
    }
  });
  const [guessGameOpen, setGuessGameOpen] = useState<boolean>(false);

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
  const [srhVaultOpen, setSrhVaultOpen] = useState<boolean>(false);
  const [dugoutHovered, setDugoutHovered] = useState<boolean>(false);
  const [dugoutScreenPos, setDugoutScreenPos] = useState<{ x: number; y: number } | null>(null);

  const [metrics, setMetrics] = useState<AllMetricsResponse>(FALLBACK_METRICS);
  const [metricsSource, setMetricsSource] = useState<"live" | "saved">("saved");

  // DRS Review & 2-second 3D Scoreboard Event Flash state
  const [reviewWindowSec, setReviewWindowSec] = useState<number>(0);
  const [reviewActive, setReviewActive] = useState<boolean>(false);
  const [lastBallContext, setLastBallContext] = useState<{
    event: MatchEventType;
    onFieldOut: boolean;
    eligibleReviewSide: "batting" | "bowling" | null;
    lbwEval?: LbwEvaluation;
  } | null>(null);
  const [drsVerdictBadge, setDrsVerdictBadge] = useState<{
    side: "batting" | "bowling";
    pitching: string;
    impact: string;
    wickets: string;
    finalDecision: string;
    overturned: boolean;
  } | null>(null);

  const predictionRef = useRef<PredictResponse | null>(prediction);
  predictionRef.current = prediction;
  const activeBannerRef = useRef<ScoreboardEventBanner | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const reviewVerdictTimerRef = useRef<number | null>(null);
  const reviewEndTimerRef = useRef<number | null>(null);
  const pendingLbwOnlyRef = useRef<boolean>(false);
  const pendingReviewBallRef = useRef<"batting" | "bowling" | null>(null);
  const reviewActiveRef = useRef<boolean>(false);
  reviewActiveRef.current = reviewActive;

  const clearScoreboardBanner = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    if (activeBannerRef.current !== null) {
      activeBannerRef.current = null;
      const cur = inputRef.current;
      sceneRef.current?.updateScore({
        total: Number.isNaN(cur.runs) ? 0 : cur.runs,
        wickets: Number.isNaN(cur.wickets) ? 0 : cur.wickets,
        overs: Number.isNaN(cur.overs) ? "0.0" : cur.overs.toFixed(1),
        predicted: predictionRef.current?.predicted ?? null,
        eventBanner: null,
      });
    }
  }, []);

  const clearReviewState = useCallback(() => {
    pendingReviewBallRef.current = null;
    setLastBallContext(null);
    if (reviewVerdictTimerRef.current !== null) {
      window.clearTimeout(reviewVerdictTimerRef.current);
      reviewVerdictTimerRef.current = null;
    }
    if (reviewEndTimerRef.current !== null) {
      window.clearTimeout(reviewEndTimerRef.current);
      reviewEndTimerRef.current = null;
    }
    setReviewActive(false);
    setReviewWindowSec(0);
    setDrsVerdictBadge(null);
  }, []);

  const flashScoreboardBanner = useCallback((banner: ScoreboardEventBanner) => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    activeBannerRef.current = banner;
    const cur = inputRef.current;
    sceneRef.current?.updateScore({
      total: Number.isNaN(cur.runs) ? 0 : cur.runs,
      wickets: Number.isNaN(cur.wickets) ? 0 : cur.wickets,
      overs: Number.isNaN(cur.overs) ? "0.0" : cur.overs.toFixed(1),
      predicted: predictionRef.current?.predicted ?? null,
      eventBanner: banner,
    });
    bannerTimerRef.current = window.setTimeout(() => {
      bannerTimerRef.current = null;
      activeBannerRef.current = null;
      const latest = inputRef.current;
      sceneRef.current?.updateScore({
        total: Number.isNaN(latest.runs) ? 0 : latest.runs,
        wickets: Number.isNaN(latest.wickets) ? 0 : latest.wickets,
        overs: Number.isNaN(latest.overs) ? "0.0" : latest.overs.toFixed(1),
        predicted: predictionRef.current?.predicted ?? null,
        eventBanner: null,
      });
    }, 2500);
  }, []);

  // Sync live score to 3D Voxel Stadium Scoreboard
  useEffect(() => {
    sceneRef.current?.updateScore({
      total: Number.isNaN(input.runs) ? 0 : input.runs,
      wickets: Number.isNaN(input.wickets) ? 0 : input.wickets,
      overs: Number.isNaN(input.overs) ? "0.0" : input.overs.toFixed(1),
      predicted: prediction?.predicted ?? null,
      ...(activeBannerRef.current ? { eventBanner: activeBannerRef.current } : {}),
    });
  }, [input, prediction]);

  // 15-second DRS review window countdown after a ball is bowled
  useEffect(() => {
    if (reviewWindowSec <= 0 || reviewActive) return;
    const id = window.setInterval(() => {
      setReviewWindowSec((sec) => (sec <= 1 ? 0 : sec - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [reviewWindowSec, reviewActive]);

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
        const [liveMetrics, liveVenues] = await Promise.all([fetchMetrics(), fetchVenues()]);
        if (active && liveMetrics) {
          setMetrics(liveMetrics);
          setMetricsSource("live");
        }
        if (active && liveVenues && liveVenues.length > 0) {
          setVenues(liveVenues);
          setLstmExtras((prev) =>
            liveVenues.includes(prev.venue) ? prev : { ...prev, venue: liveVenues[0] }
          );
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
  const lstmErrors = useMemo(
    () => (modelType === "lstm" ? validateLstmExtras(input, lstmExtras) : {}),
    [modelType, input, lstmExtras]
  );

  const scheduleAudio = useCallback((fn: () => void, delayMs = 1500) => {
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
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      if (reviewVerdictTimerRef.current !== null) {
        window.clearTimeout(reviewVerdictTimerRef.current);
      }
      if (reviewEndTimerRef.current !== null) {
        window.clearTimeout(reviewEndTimerRef.current);
      }
    };
  }, []);

  const triggerMatchEvent = useCallback(
    (ev: MatchEventType, options?: WicketKind | PlayEventOptions) => {
      const maxOvers = FORMAT_CONFIG[format].maxOvers;
      const cur = inputRef.current;
      const inningsOver =
        (Number.isFinite(cur.wickets) && cur.wickets >= 10) ||
        (Number.isFinite(cur.overs) && cur.overs >= maxOvers);

      if (
        inningsOver &&
        (ev === "1" ||
          ev === "2" ||
          ev === "4" ||
          ev === "6" ||
          ev === "misfield" ||
          ev === "wicket" ||
          ev === "dot" ||
          ev === "bowl" ||
          ev === "wide" ||
          ev === "run")
      ) {
        setAutoPlay(false);
        return;
      }

      setIsSampleMatch(false);
      const wicketMode =
        typeof options === "string" ? options : options?.wicketMode;
      const isExplicitLbw = ev === "wicket" && wicketMode === "lbw";
      pendingLbwOnlyRef.current = isExplicitLbw;

      if (ev !== "discuss") {
        clearScoreboardBanner();
        stopActiveEventSounds();
        clearReviewState();
        const eligibleSide: "batting" | "bowling" | null =
          ev === "wicket"
            ? isExplicitLbw
              ? null // resolved on pad impact by handleLbwResult
              : "batting"
            : ev === "dot"
              ? "bowling"
              : null; // "1", "2", "4", "6", "misfield", "wide", "bowl", "run"

        pendingReviewBallRef.current = eligibleSide;
        setLastBallContext({
          event: ev,
          onFieldOut: ev === "wicket" && !isExplicitLbw,
          eligibleReviewSide: eligibleSide,
          lbwEval: undefined,
        });
      }

      const deliveryMs = sceneRef.current?.playEvent(ev, options) ?? 1500;
      const isInningsDone = (prev: MatchInput) =>
        (Number.isFinite(prev.wickets) && prev.wickets >= 10) ||
        (Number.isFinite(prev.overs) && prev.overs >= maxOvers);

      if (ev === "4" || ev === "6") {
        const runsAdd = ev === "6" ? 6 : 4;
        const prevStriker = Number.isFinite(inputRef.current.striker) ? inputRef.current.striker : 0;
        const nextStriker = prevStriker + runsAdd;
        const hitMilestone =
          (prevStriker < 50 && nextStriker >= 50) ||
          (prevStriker < 100 && nextStriker >= 100);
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
        // Sync crowd roar (+ parallel SRH theme on 6 or 50/100 milestone) with bat contact
        scheduleAudio(() => {
          playCrowdCheer(soundOn, ev === "6" ? "6" : "4", ev === "6" || hitMilestone);
        }, deliveryMs);
      } else if (ev === "wide") {
        // Wide adds +1 to team total without advancing overs
        setInput((prev) => {
          if (isInningsDone(prev)) return prev;
          const safeRuns = Number.isFinite(prev.runs) ? prev.runs : 0;
          return {
            ...prev,
            runs: safeRuns + 1,
          };
        });
      } else if (ev === "1" || ev === "2" || ev === "misfield" || ev === "run") {
        const runsAdd = ev === "2" || ev === "misfield" ? 2 : 1;
        const prevStriker = Number.isFinite(inputRef.current.striker) ? inputRef.current.striker : 0;
        const nextStriker = prevStriker + runsAdd;
        const hitMilestone =
          (prevStriker < 50 && nextStriker >= 50) ||
          (prevStriker < 100 && nextStriker >= 100);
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
        if (hitMilestone) {
          scheduleAudio(() => {
            playCrowdCheer(soundOn, "6", true);
          }, deliveryMs);
        }
      } else if (ev === "wicket") {
        if (isExplicitLbw) {
          // Advance overs now; handleLbwResult decides OUT vs NOT OUT on pad impact
          setInput((prev) => {
            if (isInningsDone(prev)) return prev;
            return {
              ...prev,
              overs: Math.min(maxOvers, advanceCricketOvers(prev.overs)),
            };
          });
        } else {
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
        }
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
    [format, soundOn, scheduleAudio, clearScoreboardBanner, clearReviewState]
  );

  const handleUmpireDecision = useCallback(
    (decision: UmpireDecisionBanner) => {
      flashScoreboardBanner(decision);
      if (decision === "OUT" && !reviewActiveRef.current) {
        playWicketStumps(soundOn);
      }
    },
    [flashScoreboardBanner, soundOn]
  );

  const handleEventComplete = useCallback(() => {
    if (pendingReviewBallRef.current !== null) {
      pendingReviewBallRef.current = null;
      setReviewWindowSec(15);
    }
  }, []);

  const handleLbwResult = useCallback(
    (res: LbwEvaluation) => {
      const wasExplicitLbw = pendingLbwOnlyRef.current;
      pendingLbwOnlyRef.current = false;

      const isOut = res.onFieldDecision === "OUT";
      const eligibleSide: "batting" | "bowling" = isOut ? "batting" : "bowling";
      pendingReviewBallRef.current = eligibleSide;
      setLastBallContext({
        event: "wicket",
        onFieldOut: isOut,
        eligibleReviewSide: eligibleSide,
        lbwEval: res,
      });

      if (res.onFieldDecision === "OUT") {
        if (wasExplicitLbw) {
          setInput((prev) => {
            const safeWickets = Number.isFinite(prev.wickets) ? prev.wickets : 0;
            return {
              ...prev,
              wickets: Math.min(10, safeWickets + 1),
              striker: 0,
            };
          });
        }
      } else if (!wasExplicitLbw) {
        // Random wicket chose LBW and umpire gave NOT_OUT: roll back optimistic wicket
        setInput((prev) => {
          const safeWickets = Number.isFinite(prev.wickets) ? prev.wickets : 0;
          return {
            ...prev,
            wickets: Math.max(0, safeWickets - 1),
          };
        });
      }
    },
    []
  );

  const handleTriggerReview = useCallback(
    (side: "batting" | "bowling") => {
      if (
        reviewWindowSec <= 0 ||
        reviewActive ||
        !lastBallContext ||
        lastBallContext.eligibleReviewSide !== side
      ) {
        return;
      }
      if (reviewVerdictTimerRef.current !== null) {
        window.clearTimeout(reviewVerdictTimerRef.current);
      }
      if (reviewEndTimerRef.current !== null) {
        window.clearTimeout(reviewEndTimerRef.current);
      }

      pendingReviewBallRef.current = null;
      setReviewWindowSec(0);
      setReviewActive(true);
      flashScoreboardBanner("REVIEW");

      const lbwEval = lastBallContext.lbwEval;
      const durationMs =
        sceneRef.current?.triggerReview(side, lbwEval, lastBallContext.onFieldOut) ?? 3400;

      const formatZone = (z: string) => z.replace(/_/g, " ");
      const verdictInfo = lbwEval
        ? {
            side,
            pitching: formatZone(lbwEval.pitching),
            impact: formatZone(lbwEval.impact),
            wickets: formatZone(lbwEval.wickets),
            finalDecision:
              lbwEval.drsVerdict === "UMPIRES_CALL"
                ? `UMPIRE'S CALL (${lbwEval.onFieldDecision.replace(/_/g, " ")})`
                : lbwEval.drsVerdict.replace(/_/g, " "),
            overturned: lbwEval.overturned,
          }
        : {
            side,
            pitching: "FAIR DELIVERY",
            impact: lastBallContext.onFieldOut ? "EDGE / STUMPS" : "NO EDGE",
            wickets: lastBallContext.onFieldOut ? "OUT" : "NOT OUT",
            finalDecision: lastBallContext.onFieldOut ? "OUT" : "NOT OUT",
            overturned: false,
          };

      reviewVerdictTimerRef.current = window.setTimeout(() => {
        reviewVerdictTimerRef.current = null;
        setDrsVerdictBadge(verdictInfo);

        if (lbwEval?.overturned) {
          if (lbwEval.drsVerdict === "OUT") {
            setInput((prev) => {
              const safeWickets = Number.isFinite(prev.wickets) ? prev.wickets : 0;
              return {
                ...prev,
                wickets: Math.min(10, safeWickets + 1),
                striker: 0,
              };
            });
            playWicketStumps(soundOn);
            flashScoreboardBanner("OUT");
          } else {
            setInput((prev) => {
              const safeWickets = Number.isFinite(prev.wickets) ? prev.wickets : 0;
              return {
                ...prev,
                wickets: Math.max(0, safeWickets - 1),
              };
            });
            flashScoreboardBanner("NOT OUT");
          }
        } else {
          const upheldOut = lbwEval
            ? lbwEval.onFieldDecision === "OUT"
            : lastBallContext.onFieldOut;
          flashScoreboardBanner(upheldOut ? "OUT" : "NOT OUT");
        }
      }, 2200);

      reviewEndTimerRef.current = window.setTimeout(() => {
        reviewEndTimerRef.current = null;
        setReviewActive(false);
      }, durationMs);
    },
    [reviewWindowSec, reviewActive, lastBallContext, soundOn, flashScoreboardBanner]
  );

  // Auto-Play Match Loop
  useEffect(() => {
    if (!autoPlay) return;
    const events: MatchEventType[] = [
      "bowl",
      "1",
      "dot",
      "4",
      "2",
      "discuss",
      "6",
      "misfield",
      "wicket",
    ];
    let idx = 0;
    const id = window.setInterval(() => {
      triggerMatchEvent(events[idx % events.length]);
      idx += 1;
    }, 3600);
    return () => window.clearInterval(id);
  }, [autoPlay, triggerMatchEvent]);

  const handleInputChange = (next: MatchInput) => {
    setInput(next);
    setIsSampleMatch(false);
    setActivePresetId(null);
  };

  const handleSelectPreset = (preset: PresetScenario) => {
    clearScoreboardBanner();
    stopActiveEventSounds();
    clearReviewState();
    setInput(preset.input);
    setLstmExtras((prev) => ({
      ...prev,
      runs_last_5: Math.min(45, preset.input.runs),
      wickets_last_5: Math.min(2, preset.input.wickets),
    }));
    setIsSampleMatch(false);
    setActivePresetId(preset.id);
    setErrorMessage(null);

    setPrediction(preset.savedIplResult);
    setPredictionSource("saved-example");
    setPredictState("success");
    setResultExpanded(true);

    if (preset.mood === "collapse") {
      sceneRef.current?.playEvent("wicket");
    } else if (preset.mood === "explosive") {
      const deliveryMs = sceneRef.current?.playEvent("6") ?? 1500;
      scheduleAudio(() => playCrowdCheer(soundOn, "6"), deliveryMs);
    } else if (preset.mood === "boundary") {
      const deliveryMs = sceneRef.current?.playEvent("4") ?? 1500;
      scheduleAudio(() => playCrowdCheer(soundOn, "4"), deliveryMs);
    } else {
      sceneRef.current?.playEvent("bowl");
    }
  };

  const handleRandomize = () => {
    clearScoreboardBanner();
    const fresh = getRandomRealisticInput(format);
    setInput(fresh);
    setLstmExtras((prev) => ({
      ...prev,
      runs_last_5: Math.min(fresh.runs, Math.max(12, Math.round(fresh.runs * 0.35))),
      wickets_last_5: Math.min(fresh.wickets, 2),
    }));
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
    clearScoreboardBanner();
    stopActiveEventSounds();
    clearReviewState();
    setLastBallContext(null);
    setInput(initialSample);
    setLstmExtras((prev) => ({
      ...prev,
      runs_last_5: Math.min(48, initialSample.runs),
      wickets_last_5: Math.min(1, initialSample.wickets),
    }));
    setIsSampleMatch(true);
    setActivePresetId(null);
    setPrediction(null);
    setPredictionSource(null);
    setPredictState("idle");
    setErrorMessage(null);
    setResultExpanded(false);
  };

  const handlePredict = async () => {
    if (Object.keys(errors).length > 0 || Object.keys(lstmErrors).length > 0) return;
    setErrorMessage(null);
    setPredictState(apiStatus === "warming" ? "warming" : "loading");
    setResultExpanded(true);

    try {
      const res = await predictScore(
        format,
        input,
        {
          model_type: modelType,
          venue: lstmExtras.venue,
          runs_last_5: lstmExtras.runs_last_5,
          wickets_last_5: lstmExtras.wickets_last_5,
        },
        60000
      );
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
      clearScoreboardBanner();
      stopActiveEventSounds();
      if (input.wickets >= 5 || res.predicted < par - 25) {
        sceneRef.current?.playEvent("wicket");
      } else if (res.predicted >= par + 25) {
        const deliveryMs = sceneRef.current?.playEvent("6") ?? 1500;
        scheduleAudio(() => playCrowdCheer(soundOn, "6"), deliveryMs);
      } else if (res.predicted >= par) {
        const deliveryMs = sceneRef.current?.playEvent("4") ?? 1500;
        scheduleAudio(() => playCrowdCheer(soundOn, "4"), deliveryMs);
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
        vaultOpen={srhVaultOpen}
        onEnterStadium={handleEnterStadium}
        onOrbitActiveChange={setIsOrbiting}
        onBallHit={handleBallHit}
        onLbwResult={handleLbwResult}
        onUmpireDecision={handleUmpireDecision}
        onEventComplete={handleEventComplete}
        onDugoutHover={setDugoutHovered}
        onDugoutScreenPos={setDugoutScreenPos}
        onDugoutClick={() => setSrhVaultOpen(true)}
      />

      {/* SRH DUGOUT HOVER TOOLTIP (Projected just below the SRH dugout, Minecraft Wooden-Cream + SRH Orange) */}
      <AnimatePresence>
        {dugoutHovered && !srhVaultOpen && dugoutScreenPos && (() => {
          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
          const vh = typeof window !== "undefined" ? window.innerHeight : 720;
          const halfW = Math.min(190, Math.max(120, vw / 2 - 12));
          const clampedX = Math.max(halfW, Math.min(vw - halfW, dugoutScreenPos.x));
          const clampedY = Math.max(16, Math.min(vh - 92, dugoutScreenPos.y + 10));
          return (
            <motion.div
              key="srh-dugout-tooltip"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
              className="pointer-events-none fixed z-40 w-max max-w-[calc(100vw-24px)] -translate-x-1/2 border-4 border-[#5b3d1e] bg-[#f4edd8]/95 px-4 py-2.5 text-center shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
            >
              <p className="font-pixel text-[10px] text-[#c2410c] sm:text-xs">
                ★ SRH DUGOUT
              </p>
              <p className="mt-1 font-mono text-xs font-bold text-[#1f241c]">
                Click to enter the SRH Vault (2026 &amp; Historic Stats)
              </p>
            </motion.div>
          );
        })()}
      </AnimatePresence>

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
              className="flex w-full max-w-[calc(100vw-2rem)] flex-col items-center text-center"
            >
              <div className="max-w-full border-2 border-[#eab308]/80 bg-[#0e1410]/75 px-3 py-2 shadow-2xl backdrop-blur-sm sm:px-6 sm:py-3">
                <h1 className="font-pixel text-base tracking-wider text-[#fde047] drop-shadow-[0_3px_0_rgba(0,0,0,0.95)] sm:text-3xl">
                  CREASE MASTER
                </h1>
              </div>
              <motion.p
                initial={reducedMotion ? false : { opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18, duration: 0.45 }}
                className="mt-2.5 max-w-full break-words border border-[#6b4423] bg-[#0e1410]/80 px-3 py-1 font-pixel text-[8px] leading-relaxed tracking-wide text-[#f4edd8] shadow-lg backdrop-blur-sm sm:text-[10px]"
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
              className="max-w-[calc(100vw-2rem)] border-2 border-[#eab308]/85 bg-[#0e1410]/85 px-3.5 py-2 text-center shadow-xl backdrop-blur-md sm:px-5 sm:py-2.5"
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

      {/* SLIM FLOATING TOP BAR (hidden during intro & SRH Vault; slides UP smoothly while orbiting) */}
      {enteredStadium && !srhVaultOpen && (
      <header className="pointer-events-none absolute inset-x-0 top-0 z-30 px-2.5 pt-2 sm:px-4 sm:pt-2.5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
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

            <div className="inline-flex min-h-[28px] items-center border-2 border-[#eab308] bg-[#2a2210]/90 px-2 py-0.5 font-pixel text-[8px] text-yellow-300">
              IPL T20
            </div>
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
            className={`flex flex-wrap items-center justify-end gap-1 ${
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

      {/* LEFT SIMULATE PANEL (collapsible, slides LEFT smoothly while orbiting) */}
      {enteredStadium && !srhVaultOpen && (
      <motion.div
        initial={reducedMotion ? false : { x: -120, opacity: 0 }}
        animate={{
          x: isOrbiting ? -280 : 0,
          opacity: isOrbiting ? 0 : 1,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`absolute left-2.5 top-32 z-40 w-56 max-w-[calc(100vw-1.25rem)] sm:left-4 sm:top-28 sm:w-60 ${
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
          <div className="mt-1 flex max-h-[calc(100vh-14.5rem)] flex-col gap-2 overflow-y-auto border-2 border-[#5c3d22] bg-[#0e1410]/95 p-2 shadow-xl backdrop-blur-md">
            {/* Two clear tabs: Batting Actions & Bowling Actions */}
            <div className="grid grid-cols-2 gap-1 border-b border-[#3a423c] pb-1.5">
              <button
                type="button"
                onClick={() => setSimulateTab("batting")}
                aria-pressed={simulateTab === "batting"}
                className={`border px-1.5 py-1 font-pixel text-[7px] transition-colors ${
                  simulateTab === "batting"
                    ? "border-[#eab308] bg-[#2a2210] text-yellow-300"
                    : "border-[#4b554e] bg-[#161c17] text-slate-300 hover:bg-[#222b24]"
                }`}
              >
                Batting
              </button>
              <button
                type="button"
                onClick={() => setSimulateTab("bowling")}
                aria-pressed={simulateTab === "bowling"}
                className={`border px-1.5 py-1 font-pixel text-[7px] transition-colors ${
                  simulateTab === "bowling"
                    ? "border-[#eab308] bg-[#2a2210] text-yellow-300"
                    : "border-[#4b554e] bg-[#161c17] text-slate-300 hover:bg-[#222b24]"
                }`}
              >
                Bowling
              </button>
            </div>

            {simulateTab === "batting" ? (
              <div className="flex flex-col gap-2">
                <div>
                  <p className="mb-1 font-pixel text-[6px] uppercase tracking-wider text-emerald-300/90">
                    Run / Match Outcomes
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("dot")}
                      className="border border-slate-500/70 bg-slate-900/80 px-1.5 py-1 font-pixel text-[6.5px] text-slate-200 hover:bg-slate-800"
                    >
                      Dot (0)
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("1")}
                      className="border border-sky-500/70 bg-sky-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-sky-200 hover:bg-sky-900"
                    >
                      1 Run
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("2")}
                      className="border border-cyan-500/70 bg-cyan-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-cyan-200 hover:bg-cyan-900"
                    >
                      2 Runs
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("4")}
                      className="border border-emerald-500/70 bg-emerald-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-emerald-300 hover:bg-emerald-900"
                    >
                      4 Runs
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("6")}
                      className="border border-yellow-400/70 bg-amber-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-yellow-300 hover:bg-amber-900"
                    >
                      6 Runs
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("misfield")}
                      className="border border-orange-500/70 bg-orange-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-orange-200 hover:bg-orange-900"
                    >
                      Misfield (+2)
                    </button>
                  </div>
                </div>

                {BATTING_GROUPS.map((group) => (
                  <div key={group.title}>
                    <p className="mb-1 font-pixel text-[6px] uppercase tracking-wider text-amber-300/90">
                      {group.title}
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      {group.items.map((item) => (
                        <button
                          key={item.shot}
                          type="button"
                          onClick={() =>
                            triggerMatchEvent(item.ev, {
                              bowling: item.bowling,
                              shot: item.shot,
                            })
                          }
                          className={`border px-1.5 py-1 text-left font-pixel text-[6.5px] leading-tight transition-colors ${
                            item.ev === "6"
                              ? "border-yellow-400/70 bg-amber-950/75 text-yellow-200 hover:bg-amber-900"
                              : item.ev === "4"
                              ? "border-emerald-500/70 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900"
                              : "border-slate-500/70 bg-slate-900/80 text-slate-200 hover:bg-slate-800"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div>
                  <p className="mb-1 font-pixel text-[6px] uppercase tracking-wider text-sky-300/90">
                    Pace (30yd run-up)
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {PACE_ACTIONS.map((item) => (
                      <button
                        key={item.bowling}
                        type="button"
                        onClick={() => {
                          const outcome = resolveBowlingOutcome(item.bowling);
                          triggerMatchEvent(outcome.ev, {
                            bowling: item.bowling,
                            shot: outcome.shot,
                            wicketMode: outcome.wicketMode,
                          });
                        }}
                        className="border border-sky-500/60 bg-sky-950/75 px-1.5 py-1 text-left font-pixel text-[6.5px] leading-tight text-sky-200 hover:bg-sky-900"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1 font-pixel text-[6px] uppercase tracking-wider text-purple-300/90">
                    Spin (slow + turn)
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {SPIN_ACTIONS.map((item) => (
                      <button
                        key={item.bowling}
                        type="button"
                        onClick={() => {
                          const outcome = resolveBowlingOutcome(item.bowling);
                          triggerMatchEvent(outcome.ev, {
                            bowling: item.bowling,
                            shot: outcome.shot,
                            wicketMode: outcome.wicketMode,
                          });
                        }}
                        className="border border-purple-500/60 bg-purple-950/75 px-1.5 py-1 text-left font-pixel text-[6.5px] leading-tight text-purple-200 hover:bg-purple-900"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[#3a423c] pt-1.5">
                  <button
                    type="button"
                    onClick={() => triggerMatchEvent("discuss")}
                    className="w-full border border-sky-500/70 bg-sky-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-sky-300 hover:bg-sky-900"
                  >
                    Huddle
                  </button>
                </div>

                <div className="border-t border-[#3a423c] pt-1.5">
                  <p className="mb-1 font-pixel text-[6px] uppercase tracking-wider text-red-300">
                    Trigger Wicket
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("wicket")}
                      className="col-span-2 border border-red-500/70 bg-red-950/80 px-1.5 py-1 font-pixel text-[6.5px] text-red-200 hover:bg-red-900"
                    >
                      Random
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("wicket", "bowled")}
                      className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[6.5px] text-red-300 hover:bg-red-900"
                    >
                      Bowled
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("wicket", "keeper_catch")}
                      className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[6.5px] text-red-300 hover:bg-red-900"
                    >
                      Keeper Catch
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("wicket", "fielder_catch")}
                      className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[6.5px] text-red-300 hover:bg-red-900"
                    >
                      Catch
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("wicket", "run_out")}
                      className="border border-red-500/60 bg-red-950/60 px-1.5 py-1 font-pixel text-[6.5px] text-red-300 hover:bg-red-900"
                    >
                      Run Out
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerMatchEvent("wicket", "lbw")}
                      className="col-span-2 border border-amber-500/70 bg-amber-950/70 px-1.5 py-1 font-pixel text-[6.5px] text-amber-200 hover:bg-amber-900"
                    >
                      LBW
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* DRS Review Bar (enabled for 15s only when the delivery is review-eligible) */}
        {(() => {
          const eligibleSide = lastBallContext?.eligibleReviewSide ?? null;
          const canBattingReview =
            reviewWindowSec > 0 && !reviewActive && eligibleSide === "batting";
          const canBowlingReview =
            reviewWindowSec > 0 && !reviewActive && eligibleSide === "bowling";
          const showReviewBar =
            reviewActive ||
            drsVerdictBadge !== null ||
            canBattingReview ||
            canBowlingReview;
          if (!showReviewBar) return null;
          return (
            <div className="mt-1 flex flex-col gap-1 border-2 border-[#5c3d22] bg-[#0e1410]/90 p-1.5 shadow-md backdrop-blur-md">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-pixel text-[6.5px] uppercase tracking-wider text-amber-300">
                  DRS Review
                </span>
                <span className="font-pixel text-[6.5px] text-slate-300">
                  {reviewActive
                    ? "REVIEWING..."
                    : reviewWindowSec > 0
                      ? `${reviewWindowSec}s`
                      : "DONE"}
                </span>
              </div>
              {(canBattingReview || canBowlingReview) && (
                <div className="grid grid-cols-1 gap-1">
                  {canBattingReview && (
                    <button
                      type="button"
                      disabled={!canBattingReview}
                      onClick={() => handleTriggerReview("batting")}
                      className="border border-emerald-400/80 bg-emerald-950/85 px-1.5 py-1 font-pixel text-[6px] text-emerald-200 transition-colors hover:bg-emerald-900"
                    >
                      {`Batting Review (${reviewWindowSec}s)`}
                    </button>
                  )}
                  {canBowlingReview && (
                    <button
                      type="button"
                      disabled={!canBowlingReview}
                      onClick={() => handleTriggerReview("bowling")}
                      className="border border-sky-400/80 bg-sky-950/85 px-1.5 py-1 font-pixel text-[6px] text-sky-200 transition-colors hover:bg-sky-900"
                    >
                      {`Bowling Review (${reviewWindowSec}s)`}
                    </button>
                  )}
                </div>
              )}

              {drsVerdictBadge && (
                <div className="mt-0.5 border border-amber-400/70 bg-[#121a14]/95 p-1.5 text-[9px] text-slate-200">
                  <div className="mb-1 flex items-center justify-between border-b border-slate-700/70 pb-0.5">
                    <span className="font-pixel text-[6px] uppercase text-yellow-300">
                      Hawk-Eye ({drsVerdictBadge.side})
                    </span>
                    <button
                      type="button"
                      onClick={() => setDrsVerdictBadge(null)}
                      className="font-pixel text-[6px] text-slate-400 hover:text-white"
                      aria-label="Dismiss DRS verdict"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono text-[9px]">
                    <span className="text-slate-400">Pitching:</span>
                    <span className="text-right font-semibold text-sky-300">
                      {drsVerdictBadge.pitching}
                    </span>
                    <span className="text-slate-400">Impact:</span>
                    <span className="text-right font-semibold text-sky-300">
                      {drsVerdictBadge.impact}
                    </span>
                    <span className="text-slate-400">Wickets:</span>
                    <span className="text-right font-semibold text-amber-300">
                      {drsVerdictBadge.wickets}
                    </span>
                    <span className="text-slate-400">Decision:</span>
                    <span
                      className={`text-right font-bold ${
                        drsVerdictBadge.finalDecision.startsWith("OUT")
                          ? "text-red-400"
                          : "text-emerald-400"
                      }`}
                    >
                      {drsVerdictBadge.finalDecision}
                      {drsVerdictBadge.overturned ? " (OVERTURNED)" : ""}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </motion.div>
      )}

      {/* BOTTOM-RIGHT RESULT CARD (above right side of Hotbar, slides RIGHT while orbiting) */}
      {enteredStadium && !srhVaultOpen && (
      <motion.div
        initial={reducedMotion ? false : { x: 120, opacity: 0 }}
        animate={{
          x: isOrbiting ? 280 : 0,
          opacity: isOrbiting ? 0 : 1,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className={`pointer-events-none absolute right-2.5 z-30 w-[220px] sm:right-4 sm:w-[250px] ${
          modelType === "lstm"
            ? "bottom-[12.5rem] sm:bottom-[9.5rem]"
            : "bottom-[9.25rem] sm:bottom-[6.25rem]"
        } ${isOrbiting ? "pointer-events-none" : ""}`}
      >
        <AnimatePresence mode="wait">
          {(predictState === "warming" || predictState === "loading") && (
            <motion.div
              key="loading"
              initial={reducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="status"
              aria-live="polite"
              className="pointer-events-auto border-2 border-[#eab308] bg-[#0e1410]/95 p-2.5 text-xs text-[#f4edd8] shadow-lg backdrop-blur-md"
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
              initial={reducedMotion ? false : { opacity: 0, y: 4 }}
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
              initial={reducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              aria-live="polite"
              className="pointer-events-auto border-2 border-[#6b4423] bg-[#0e1410]/95 p-2.5 text-[#f4edd8] shadow-xl backdrop-blur-md"
            >
              <div className="flex items-start justify-between gap-2 border-b border-[#3a423c] pb-1.5">
                <div>
                  <p className="font-pixel text-[9px] text-yellow-300">
                    Projected: {prediction.predicted}
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-200">
                    Range: <strong>{prediction.min_score}–{prediction.max_score}</strong>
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
                <span className="border border-amber-400/60 bg-amber-950/80 px-1.5 py-0.5 font-pixel text-[6px] text-amber-200">
                  {predictionSource === "saved-example"
                    ? "Saved example"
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
              className="pointer-events-auto w-full border-2 border-[#6b4423] bg-[#0e1410]/95 px-2 py-1.5 font-pixel text-[8px] text-yellow-300 shadow-md backdrop-blur-md hover:bg-[#1a221c]"
            >
              Result: {prediction.predicted} ({prediction.min_score}-{prediction.max_score}) ▲
            </motion.button>
          )}
        </AnimatePresence>
      </motion.div>
      )}

      {/* BOTTOM AUTO-PLAY BUTTON + INVENTORY HOTBAR (slides DOWN smoothly while orbiting) */}
      {enteredStadium && !srhVaultOpen && (
      <motion.div
        initial={reducedMotion ? false : { y: 120, opacity: 0 }}
        animate={{
          y: isOrbiting ? 180 : 0,
          opacity: isOrbiting ? 0 : 1,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex flex-col items-center"
      >
        {/* Auto-Play Match Toggle */}
        <div className={`mb-1 flex items-center justify-center px-2 ${isOrbiting ? "pointer-events-none" : "pointer-events-auto"}`}>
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
        <div className={`w-full ${isOrbiting ? "pointer-events-none" : "pointer-events-auto"}`}>
          <Hotbar
            format={format}
            input={input}
            errors={errors}
            modelType={modelType}
            onModelChange={setModelType}
            lstmExtras={lstmExtras}
            lstmErrors={lstmErrors}
            onLstmExtrasChange={setLstmExtras}
            venues={venues}
            onChange={handleInputChange}
            onPredict={handlePredict}
            onSelectPreset={handleSelectPreset}
            apiStatus={apiStatus}
            predictState={predictState}
            activePresetId={activePresetId}
            reducedMotion={reducedMotion}
            onOpenGuessGame={() => setGuessGameOpen(true)}
            onOpenAnalytics={() => setAnalyticsOpen(true)}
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
            reducedMotion={reducedMotion}
            onClose={() => setInfoOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* GUESS THE SCORE + TOP 10 LEADERBOARD MODAL */}
      <AnimatePresence>
        {guessGameOpen && (
          <GuessGameModal
            playerName={playerName}
            onSetPlayerName={(name) => {
              setPlayerName(name);
              try {
                if (name) {
                  window.localStorage.setItem("crease_player_name", name);
                } else {
                  window.localStorage.removeItem("crease_player_name");
                }
              } catch {
                // ignore storage errors
              }
            }}
            reducedMotion={reducedMotion}
            onClose={() => setGuessGameOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ML COMPARISON & ANALYTICS MODAL */}
      <AnimatePresence>
        {analyticsOpen && (() => {
          const safeRuns = Number.isFinite(input.runs) ? input.runs : 0;
          return (
          <AnalyticsModal
            format={format}
            modelType={modelType}
            input={input}
            prediction={
              prediction ?? {
                predicted: safeRuns + 30,
                min_score: safeRuns + 20,
                max_score: safeRuns + 40,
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
          );
        })()}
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

      {/* FIERY SRH EAGLE VAULT */}
      <AnimatePresence>
        {srhVaultOpen && (
          <SrhVaultModal
            reducedMotion={reducedMotion}
            onClose={() => setSrhVaultOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
