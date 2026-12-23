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
  PredictResponse,
  getRandomRealisticInput,
  validateLstmExtras,
  validateMatchInput,
} from "./types/cricket";
import { API_BASE_URL, ApiError, fetchMetrics, fetchVenues, pingHealth, predictScore } from "./api/client";
import {
  BattingShotType,
  BowlingActionType,
  LbwEvaluation,
  MatchEventType,
  PlayEventOptions,
  StadiumHotspotKind,
  StadiumScene3D,
  StadiumSceneHandle,
  TutorialFocusTarget,
  UmpireDecisionBanner,
  WicketKind,
} from "./voxel/StadiumScene3D";
import type { ScoreboardEventBanner } from "./voxel/stadiumBuilder";
import { GuessGameModal } from "./components/GuessGameModal";
import { Hotbar } from "./components/Hotbar";
import { ProjectInfoModal } from "./components/ProjectInfoModal";
import { AnalyticsModal } from "./components/AnalyticsModal";
import { ThirdUmpireMode, UmpireModeType } from "./components/ThirdUmpireMode";
import { RealCricketMode } from "./components/RealCricketMode";
import { SrhVaultModal } from "./components/SrhVaultModal";
import { SrhFanVoteModal } from "./components/SrhFanVoteModal";
import {
  pauseBgMusic,
  playBatCrack,
  playCardFlip,
  playCrowdCheer,
  playWicketStumps,
  resumeBgMusicAfterDelay,
  setAmbientCrowd,
  stopActiveEventSounds,
} from "./utils/sound";

function getInitialTheme(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("cm_theme_v4") === "night";
}

function getInitialSound(): boolean {
  return true;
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

const TUTORIAL_STEPS: Array<{
  focus: TutorialFocusTarget;
  title: string;
  line1: string;
  line2: string;
  cardClass: string;
  arrow?: "left" | "down-center" | "down-right" | "up-center";
}> = [
  {
    focus: "pitch",
    title: "1. 3D MATCH SIMULATOR",
    line1: "Click Simulator here and pick Batting or Bowling to trigger live 3D shots, deliveries, and wickets.",
    line2: "Watch fielders, stands, and the scoreboard react in real time.",
    cardClass: "left-4 top-28 sm:left-52 sm:top-16 lg:left-[16.5rem] lg:top-24",
    arrow: "left",
  },
  {
    focus: "scoreboard",
    title: "2. PREDICT FINAL SCORE",
    line1: "Adjust Runs, Wickets, Overs, and choose LSTM, RF, or LR in the bar below.",
    line2: "Click Predict final score to project the total onto the 3D stadium scoreboard.",
    cardClass: "top-28 left-4 sm:top-auto sm:bottom-24 sm:right-24 sm:left-auto lg:bottom-24 lg:right-40",
    arrow: "down-center",
  },
  {
    focus: "guess",
    title: "3. GUESS THE SCORE",
    line1: "Click Play Guess Game below to compete against the LSTM model on real IPL snapshots.",
    line2: "Beat the model's accuracy to climb the Global Top 10 leaderboard.",
    cardClass: "top-28 right-4 sm:top-auto sm:bottom-24 sm:right-3 lg:bottom-24 lg:right-4",
    arrow: "down-right",
  },
  {
    focus: "batsman",
    title: "4. SUPER OVER (STRIKER)",
    line1: "Hover or click the glowing Striker Batsman (or open Play Games) to play a 6-ball Super Over.",
    line2: "Time your shots in real-time 3D and chase down a massive SRH-coded total!",
    cardClass: "right-3 top-28 sm:right-4 sm:top-16 lg:right-6 lg:top-20",
  },
  {
    focus: "umpire",
    title: "5. ACT LIKE UMPIRE",
    line1: "Hover or click any glowing Umpire to enter the Third Umpire box for 6 balls (3 LBW + 3 Run Out).",
    line2: "Make your call in 10s and verify every decision with Hawk-Eye & Crease Zoom.",
    cardClass: "left-3 top-28 sm:left-48 sm:top-16 lg:left-6 lg:top-44",
  },
  {
    focus: "dugout",
    title: "6. SRH STATS (DUGOUT)",
    line1: "Click the glowing SRH Dugout (or SRH Stats at top-right) to explore the 2027 squad & 2024–2026 stats.",
    line2: "Browse all interactive analytics charts in the 3s LinkedIn-style carousel!",
    cardClass: "left-1/2 top-44 -translate-x-1/2",
    arrow: "up-center",
  },
  {
    focus: "fan_stand",
    title: "7. SRH FAN STAND (VOTE)",
    line1: "Click SRH Fan? at top-right or click the glowing Orange Army Fan Stand in the audience.",
    line2: "Vote for your favorite SRH moment in every year and see live fan poll leaders!",
    cardClass: "left-1/2 top-44 -translate-x-1/2",
    arrow: "up-center",
  },
];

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

  const [isNight, setIsNight] = useState<boolean>(getInitialTheme);
  const [enteredStadium, setEnteredStadium] = useState<boolean>(false);
  const [isOrbiting, setIsOrbiting] = useState<boolean>(false);
  const [autoPlay, setAutoPlay] = useState<boolean>(false);
  const [simulateOpen, setSimulateOpen] = useState<boolean>(false);
  const [simulateTab, setSimulateTab] = useState<"batting" | "bowling" | null>(null);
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
  >("idle");
  const [prediction, setPrediction] = useState<PredictResponse | null>(null);
  const [predictionSource, setPredictionSource] = useState<"saved-example" | "live-api" | null>(
    null
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultExpanded, setResultExpanded] = useState<boolean>(false);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [analyticsOpen, setAnalyticsOpen] = useState<boolean>(false);
  const [umpireOpen, setUmpireOpen] = useState<boolean>(false);
  const [umpireInitialMode, setUmpireInitialMode] = useState<UmpireModeType>("combined");
  const [realCricketOpen, setRealCricketOpen] = useState<boolean>(false);
  const [gamesMenuOpen, setGamesMenuOpen] = useState<boolean>(false);
  const [srhFanVoteOpen, setSrhFanVoteOpen] = useState<boolean>(false);
  const [fanStandHovered, setFanStandHovered] = useState<boolean>(false);
  const [fanStandScreenPos, setFanStandScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [isMobilePortrait, setIsMobilePortrait] = useState<boolean>(false);
  const [portraitDismissed, setPortraitDismissed] = useState<boolean>(false);

  useEffect(() => {
    const checkOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      setIsMobilePortrait((coarse || w < 768) && h > w);
    };
    checkOrientation();
    window.addEventListener("resize", checkOrientation);
    window.addEventListener("orientationchange", checkOrientation);
    return () => {
      window.removeEventListener("resize", checkOrientation);
      window.removeEventListener("orientationchange", checkOrientation);
    };
  }, []);

  const tryEnterLandscape = useCallback(async () => {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
      const ori = screen.orientation as ScreenOrientation & {
        lock?: (type: string) => Promise<void>;
      };
      if (ori?.lock) {
        await ori.lock("landscape");
      }
    } catch {
      // iOS Safari & some in-app browsers block orientation.lock; user can rotate device physically
    } finally {
      setPortraitDismissed(true);
    }
  }, []);
  const [srhVaultOpen, setSrhVaultOpen] = useState<boolean>(false);
  const [dugoutHovered, setDugoutHovered] = useState<boolean>(false);
  const [dugoutScreenPos, setDugoutScreenPos] = useState<{ x: number; y: number } | null>(null);
  const [charHotspot, setCharHotspot] = useState<{
    kind: StadiumHotspotKind;
    x: number;
    y: number;
  } | null>(null);
  const hotspotPopupHoveredRef = useRef<boolean>(false);
  const hotspotHideTimerRef = useRef<number | null>(null);

  const handleHotspotChange = useCallback(
    (next: { kind: StadiumHotspotKind; x: number; y: number } | null) => {
      if (hotspotHideTimerRef.current !== null) {
        window.clearTimeout(hotspotHideTimerRef.current);
        hotspotHideTimerRef.current = null;
      }
      if (next) {
        setCharHotspot(next);
      } else {
        hotspotHideTimerRef.current = window.setTimeout(() => {
          if (!hotspotPopupHoveredRef.current) setCharHotspot(null);
        }, 180);
      }
    },
    []
  );

  const handleHotspotLaunch = useCallback((kind: StadiumHotspotKind) => {
    setCharHotspot(null);
    hotspotPopupHoveredRef.current = false;
    if (kind === "batsman") {
      setRealCricketOpen(true);
    } else {
      setUmpireInitialMode("combined");
      setUmpireOpen(true);
    }
  }, []);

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

  // Record anonymous site visit once on mount for admin visitor analytics
  useEffect(() => {
    try {
      let vid = window.localStorage.getItem("cm_visitor_id");
      if (!vid) {
        vid = `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
        window.localStorage.setItem("cm_visitor_id", vid);
      }
      void fetch(`${API_BASE_URL}/analytics/visit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitor_id: vid }),
      }).catch(() => {});
    } catch {
      // ignore
    }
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

  const startTutorial = useCallback(() => {
    setEnteredStadium(true);
    setTutorialStep(0);
    sceneRef.current?.setTutorialFocus(TUTORIAL_STEPS[0].focus);
  }, []);

  const goTutorialStep = useCallback((nextIdx: number) => {
    const clamped = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, nextIdx));
    setTutorialStep(clamped);
    sceneRef.current?.setTutorialFocus(TUTORIAL_STEPS[clamped].focus);
  }, []);

  const endTutorial = useCallback(() => {
    setTutorialStep(null);
    sceneRef.current?.setTutorialFocus(null);
  }, []);

  useEffect(() => {
    if (tutorialStep === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") endTutorial();
      else if (e.key === "ArrowRight") {
        if (tutorialStep < TUTORIAL_STEPS.length - 1) goTutorialStep(tutorialStep + 1);
        else endTutorial();
      } else if (e.key === "ArrowLeft" && tutorialStep > 0) {
        goTutorialStep(tutorialStep - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tutorialStep, endTutorial, goTutorialStep]);

  const onHomeStadium =
    !infoOpen &&
    !analyticsOpen &&
    !guessGameOpen &&
    !umpireOpen &&
    !realCricketOpen &&
    !gamesMenuOpen &&
    !srhVaultOpen &&
    !srhFanVoteOpen;

  useEffect(() => {
    try {
      window.localStorage.setItem("cm_theme_v4", isNight ? "night" : "day");
    } catch {
      // ignore
    }
    setAmbientCrowd(soundOn && onHomeStadium);
    return () => setAmbientCrowd(false);
  }, [isNight, soundOn, onHomeStadium]);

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
        pauseBgMusic();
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
    resumeBgMusicAfterDelay(soundOn && onHomeStadium, 2000);
  }, [soundOn, onHomeStadium]);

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
    <div className="relative h-[100dvh] w-full overflow-hidden bg-[#060b1a] select-none">
      {/* 3D VOXEL MINECRAFT STADIUM SCENE */}
      <StadiumScene3D
        ref={sceneRef}
        isNight={isNight}
        enteredStadium={enteredStadium}
        reducedMotion={reducedMotion}
        overs={input.overs}
        format={format}
        vaultOpen={srhVaultOpen || srhFanVoteOpen}
        onEnterStadium={handleEnterStadium}
        onOrbitActiveChange={setIsOrbiting}
        onBallHit={handleBallHit}
        onLbwResult={handleLbwResult}
        onUmpireDecision={handleUmpireDecision}
        onEventComplete={handleEventComplete}
        onDugoutHover={setDugoutHovered}
        onDugoutScreenPos={setDugoutScreenPos}
        onDugoutClick={() => setSrhVaultOpen(true)}
        onFanStandHover={setFanStandHovered}
        onFanStandScreenPos={setFanStandScreenPos}
        onFanStandClick={() => setSrhFanVoteOpen(true)}
        onHotspotChange={handleHotspotChange}
        onHotspotClick={handleHotspotLaunch}
      />

      {/* SRH DUGOUT HOVER TOOLTIP (Projected just below the SRH dugout, Minecraft Wooden-Cream + SRH Orange) */}
      <AnimatePresence>
        {dugoutHovered && !srhVaultOpen && !srhFanVoteOpen && dugoutScreenPos && (() => {
          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
          const vh = typeof window !== "undefined" ? window.innerHeight : 720;
          const halfW = Math.min(190, Math.max(120, vw / 2 - 12));
          const clampedX = Math.max(halfW, Math.min(vw - halfW, dugoutScreenPos.x));
          const clampedY = Math.max(64, Math.min(vh - 96, dugoutScreenPos.y + 10));
          return (
            <motion.div
              key="srh-dugout-tooltip"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
              onClick={() => {
                setDugoutHovered(false);
                setSrhVaultOpen(true);
              }}
              className="pointer-events-auto fixed z-40 w-max max-w-[175px] -translate-x-1/2 cursor-pointer border-2 border-[#5b3d1e] bg-[#f4edd8]/95 px-2.5 py-1 text-center shadow-[0_8px_24px_rgba(0,0,0,0.6)] hover:bg-[#fffdf5]"
            >
              <p className="font-pixel text-[8px] text-[#c2410c]">
                ★ SRH DUGOUT
              </p>
              <p className="mt-0.5 font-mono text-[10px] font-bold text-[#1f241c]">
                Click for SRH Stats
              </p>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* ORANGE ARMY FAN STAND HOVER TOOLTIP */}
      <AnimatePresence>
        {fanStandHovered && !srhVaultOpen && !srhFanVoteOpen && fanStandScreenPos && (() => {
          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
          const vh = typeof window !== "undefined" ? window.innerHeight : 720;
          const halfW = Math.min(190, Math.max(120, vw / 2 - 12));
          const clampedX = Math.max(halfW, Math.min(vw - halfW, fanStandScreenPos.x));
          const clampedY = Math.max(64, Math.min(vh - 96, fanStandScreenPos.y + 10));
          return (
            <motion.div
              key="srh-fan-stand-tooltip"
              initial={reducedMotion ? false : { opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: reducedMotion ? 0 : 0.16 }}
              style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
              onClick={() => {
                setFanStandHovered(false);
                setSrhFanVoteOpen(true);
              }}
              className="pointer-events-auto fixed z-40 w-max max-w-[185px] -translate-x-1/2 cursor-pointer border-2 border-[#facc15] bg-[#1f241c]/95 px-2.5 py-1 text-center shadow-[0_8px_24px_rgba(0,0,0,0.7)] hover:bg-[#2a3126]"
            >
              <p className="font-pixel text-[8px] text-[#facc15]">
                ★ ORANGE ARMY FANS
              </p>
              <p className="mt-0.5 font-mono text-[10px] font-bold text-[#fed7aa]">
                Vote Best Moment!
              </p>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* 3D CHARACTER HOVER POP-UP (Above head with cute arrow, never cutting body in half) */}
      <AnimatePresence>
        {charHotspot && !srhVaultOpen && !umpireOpen && !realCricketOpen && (() => {
          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
          const vh = typeof window !== "undefined" ? window.innerHeight : 720;
          const halfW = 92;
          const clampedX = Math.max(halfW, Math.min(vw - halfW, charHotspot.x));
          const clampedY = Math.max(104, Math.min(vh - 30, charHotspot.y - 6));
          const isBatsman = charHotspot.kind === "batsman";
          const title = isBatsman ? "★ STRIKER" : "★ UMPIRE";
          const btnLabel = isBatsman ? "Play Super Over →" : "Act Like Umpire →";
          return (
            <div
              key={`hotspot-${charHotspot.kind}`}
              style={{ left: `${clampedX}px`, top: `${clampedY}px` }}
              className="pointer-events-auto fixed z-40 -translate-x-1/2 -translate-y-full"
              onMouseEnter={() => {
                hotspotPopupHoveredRef.current = true;
                if (hotspotHideTimerRef.current !== null) {
                  window.clearTimeout(hotspotHideTimerRef.current);
                  hotspotHideTimerRef.current = null;
                }
              }}
              onMouseLeave={() => {
                hotspotPopupHoveredRef.current = false;
                setCharHotspot(null);
              }}
            >
              <motion.div
                initial={reducedMotion ? false : { opacity: 0, y: 4, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.94 }}
                transition={{ duration: reducedMotion ? 0 : 0.14 }}
                className="relative border-[3px] border-[#5b3d1e] bg-[#f4edd8]/95 px-2 py-1 text-center shadow-[0_8px_20px_rgba(0,0,0,0.55)]"
              >
                <p className="font-pixel text-[6.5px] text-[#c2410c]">{title}</p>
                <button
                  type="button"
                  onClick={() => handleHotspotLaunch(charHotspot.kind)}
                  className="mt-1 w-full whitespace-nowrap border-2 border-[#5b3d1e] bg-[#f26522] px-2 py-0.5 font-pixel text-[7px] text-white shadow-[0_2px_0_#3e2412] hover:bg-[#ff7433]"
                >
                  {btnLabel}
                </button>
                {/* Cute downward pointer arrow */}
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[9px] left-1/2 h-0 w-0 -translate-x-1/2 border-l-[7px] border-r-[7px] border-t-[8px] border-l-transparent border-r-transparent border-t-[#5b3d1e]"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[5px] left-1/2 h-0 w-0 -translate-x-1/2 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-[#f4edd8]"
                />
              </motion.div>
            </div>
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
            className="safe-pad-top safe-pad-x safe-pad-bottom pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-between px-4 py-6 sm:py-10"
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
                ML SCORE PREDICTOR · 3D SIMULATOR · PLAY GAMES
              </motion.p>
            </motion.div>

            {/* Bottom 360 roam & zoom instruction + Tutorial Tour button */}
            <div className="flex flex-col items-center gap-2">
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
                  Scroll or pinch down into the stadium to start
                </p>
              </motion.div>

              <button
                type="button"
                onClick={startTutorial}
                className="pointer-events-auto border-2 border-[#facc15] bg-[#f26522] px-4 py-1.5 font-pixel text-[8px] text-white shadow-[0_3px_0_#3e2412] transition-transform hover:bg-[#ff7433] active:translate-y-0.5 sm:text-[9px]"
              >
                ▶ Tutorial Tour
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* SLIM FLOATING TOP BAR (hidden during intro & SRH Vault; slides UP smoothly while orbiting) */}
      {enteredStadium && !srhVaultOpen && (
      <header className="safe-pad-top safe-pad-x pointer-events-none absolute inset-x-0 top-0 z-30 px-2.5 pt-2 sm:px-4 sm:pt-2.5">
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
            <div className="flex items-center gap-1.5 border-2 border-[#6b4423] bg-[#0e1410]/85 px-1.5 py-0.5 backdrop-blur-md lg:px-2 lg:py-1">
              <img src="/favicon.svg" alt="" className="pixelated h-3.5 w-3.5 lg:h-5 lg:w-5" />
              <span className="font-pixel text-[6.5px] text-[#f4edd8] lg:text-[10px]">
                CREASE MASTER 3D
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
            className={`flex flex-wrap items-center justify-end gap-1 lg:gap-1.5 ${
              isOrbiting ? "pointer-events-none" : "pointer-events-auto"
            }`}
          >
            <button
              type="button"
              onClick={() => sceneRef.current?.resetCamera()}
              title="Return camera to default Pitch View"
              className="flex h-6 items-center justify-center border-2 border-[#4ade80]/80 bg-[#0e1410]/90 px-1.5 font-pixel text-[6px] text-emerald-300 shadow-[0_2px_0_#052e16] backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400 lg:h-8 lg:px-2.5 lg:text-[7px]"
            >
              Pitch View
            </button>
            <button
              type="button"
              onClick={() => setGamesMenuOpen(true)}
              title="Play Games: Guess the Score, Super Over & Act Like Umpire"
              className="flex h-6 items-center justify-center border-2 border-[#facc15] bg-[#f26522] px-2 font-pixel text-[6px] text-white shadow-[0_2px_0_#3e2412] hover:bg-[#ff7433] focus:outline-none focus:ring-2 focus:ring-yellow-400 lg:h-8 lg:px-3 lg:text-[7.5px]"
            >
              Play Games
            </button>
            <button
              type="button"
              onClick={() => sceneRef.current?.focusDugout()}
              title="Focus camera on the SRH Dugout (2027 Squad & Stats)"
              className={`flex h-6 items-center justify-center border-2 border-emerald-400 bg-emerald-950/90 px-1.5 font-pixel text-[6px] text-emerald-200 shadow-[0_2px_0_#052e16] backdrop-blur-md hover:bg-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-400 lg:h-8 lg:px-2.5 lg:text-[7px] ${
                tutorialStep === 5 ? "ring-2 ring-yellow-300 animate-pulse" : ""
              }`}
            >
              SRH Stats
            </button>
            <button
              type="button"
              onClick={() => sceneRef.current?.focusFanStand()}
              title="Focus camera on the Orange Army Fan Stand to vote for best moments"
              className={`flex h-6 items-center justify-center border-2 border-orange-400 bg-orange-950/90 px-1.5 font-pixel text-[6px] text-orange-200 shadow-[0_2px_0_#431407] backdrop-blur-md hover:bg-orange-900 focus:outline-none focus:ring-2 focus:ring-orange-400 lg:h-8 lg:px-2.5 lg:text-[7px] ${
                tutorialStep === 6 ? "ring-2 ring-yellow-300 animate-pulse" : ""
              }`}
            >
              SRH Fan?
            </button>
            <button
              type="button"
              onClick={() => setIsNight((v) => !v)}
              title={isNight ? "Switch to Day" : "Switch to Night"}
              aria-label={isNight ? "Switch to Day" : "Switch to Night"}
              className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#6b4423] bg-[#0e1410]/90 text-[10px] text-yellow-200 shadow-[0_2px_0_#140c06] backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400 lg:h-8 lg:w-8 lg:text-xs"
            >
              {isNight ? "☀" : "☾"}
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              title={soundOn ? "Mute Stadium Audio" : "Enable Stadium Audio"}
              aria-label={soundOn ? "Mute Stadium Audio" : "Enable Stadium Audio"}
              aria-pressed={soundOn}
              className="relative flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#6b4423] bg-[#0e1410]/90 text-xs text-emerald-200 shadow-[0_2px_0_#140c06] backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400 lg:h-8 lg:w-8 lg:text-sm"
            >
              <span className={soundOn ? "text-emerald-300" : "text-slate-400"}>♪</span>
              {!soundOn && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[11px] font-black text-red-400 lg:text-[13px]"
                >
                  ✕
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={handleRandomize}
              title="Randomize match state"
              aria-label="Randomize match state"
              className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#6b4423] bg-[#0e1410]/90 text-[10px] text-slate-200 shadow-[0_2px_0_#140c06] backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400 lg:h-8 lg:w-8 lg:text-xs"
            >
              🎲
            </button>
            <button
              type="button"
              onClick={() => setInfoOpen(true)}
              title="Project info"
              aria-label="Open project info"
              className="flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#eab308] bg-[#0e1410]/90 font-pixel text-[7.5px] text-yellow-300 shadow-[0_2px_0_#140c06] backdrop-blur-md hover:bg-[#1a221c] focus:outline-none focus:ring-2 focus:ring-yellow-400 lg:h-8 lg:w-8 lg:text-[9px]"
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
          {isSampleMatch ? <span /> : <span />}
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
        className={`absolute left-[max(0.625rem,env(safe-area-inset-left))] top-[5.5rem] z-40 w-40 max-w-[calc(100vw-1.25rem)] sm:left-4 sm:top-[3.75rem] sm:w-44 lg:top-20 lg:w-60 ${
          isOrbiting ? "pointer-events-none" : ""
        }`}
      >
        <button
          type="button"
          onClick={() =>
            setSimulateOpen((o) => {
              if (o) setSimulateTab(null);
              return !o;
            })
          }
          className={`flex w-full items-center justify-between border-2 border-[#5c3d22] bg-[#0e1410]/90 px-2 py-1.5 font-pixel text-[6.5px] text-yellow-300 shadow-md backdrop-blur-md hover:bg-[#1a221c] lg:px-2.5 lg:py-1.5 lg:text-[8px] ${
            tutorialStep === 0 ? "ring-2 ring-yellow-300 animate-pulse" : ""
          }`}
        >
          <span>Simulator</span>
          <span>{simulateOpen ? "▲" : "▼"}</span>
        </button>
        <div className="mt-1 flex max-h-[calc(100dvh-16.5rem)] flex-col gap-1.5 overflow-y-auto sm:max-h-[calc(100dvh-10.5rem)] lg:max-h-[calc(100dvh-13rem)]">
        {simulateOpen && (
          <div className="flex flex-col gap-1.5 border-2 border-[#5c3d22] bg-[#0e1410]/95 p-2 shadow-xl backdrop-blur-md">
            {/* BATTING Accordion Section */}
            <button
              type="button"
              onClick={() => setSimulateTab((prev) => (prev === "batting" ? null : "batting"))}
              aria-expanded={simulateTab === "batting"}
              className={`flex w-full items-center justify-between border-2 px-3 py-1.5 font-pixel text-[8px] transition-colors ${
                simulateTab === "batting"
                  ? "border-emerald-400 bg-[#1a3321] text-emerald-200"
                  : "border-emerald-500/70 bg-[#142619] text-emerald-300 hover:bg-[#1c3624]"
              }`}
            >
              <span>BATTING</span>
              <span>{simulateTab === "batting" ? "▲" : "▼"}</span>
            </button>
            <AnimatePresence initial={false}>
              {simulateTab === "batting" && (
                <motion.div
                  key="sim-batting"
                  initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col gap-2 py-1">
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
                </motion.div>
              )}
            </AnimatePresence>

            {/* BOWLING Accordion Section */}
            <button
              type="button"
              onClick={() => setSimulateTab((prev) => (prev === "bowling" ? null : "bowling"))}
              aria-expanded={simulateTab === "bowling"}
              className={`flex w-full items-center justify-between border-2 px-3 py-1.5 font-pixel text-[8px] transition-colors ${
                simulateTab === "bowling"
                  ? "border-sky-400 bg-[#152a3b] text-sky-200"
                  : "border-sky-500/70 bg-[#101f2b] text-sky-300 hover:bg-[#172d3f]"
              }`}
            >
              <span>BOWLING</span>
              <span>{simulateTab === "bowling" ? "▲" : "▼"}</span>
            </button>
            <AnimatePresence initial={false}>
              {simulateTab === "bowling" && (
                <motion.div
                  key="sim-bowling"
                  initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
                  transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col gap-2 py-1">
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
                </motion.div>
              )}
            </AnimatePresence>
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
            <div className="flex flex-col gap-1 border-2 border-[#5c3d22] bg-[#0e1410]/90 p-1.5 shadow-md backdrop-blur-md">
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
        </div>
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
        className={`pointer-events-none absolute right-2.5 z-30 w-[210px] sm:right-4 sm:w-[250px] ${
          modelType === "lstm"
            ? "bottom-[18.25rem] sm:bottom-[9.75rem] lg:bottom-[10.5rem]"
            : "bottom-[11.5rem] sm:bottom-[6.5rem] lg:bottom-[7.5rem]"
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
            apiStatus={apiStatus}
            predictState={predictState}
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

      {/* CURRENT MATCH ANALYTICS MODAL */}
      <AnimatePresence>
        {analyticsOpen && (() => {
          const safeRuns = Number.isFinite(input.runs) ? input.runs : 0;
          const safeOvers = Number.isFinite(input.overs) ? input.overs : 0;
          const compOv = Math.floor(safeOvers);
          const ballsDone = compOv * 6 + Math.min(5, Math.max(0, Math.round((safeOvers - compOv) * 10)));
          const maxOv = FORMAT_CONFIG[format].maxOvers;
          const totalBalls = maxOv * 6;
          const ballsLeft = Math.max(0, totalBalls - ballsDone);
          const effOvers = ballsDone / 6;
          const liveCrr = effOvers > 0 ? safeRuns / effOvers : 0;
          const crrProj = Math.round(liveCrr * maxOv);
          const estFinal = Math.max(safeRuns, crrProj);
          const remOvers = ballsLeft / 6;
          return (
          <AnalyticsModal
            format={format}
            modelType={modelType}
            input={input}
            prediction={
              prediction ?? {
                predicted: estFinal,
                min_score: Math.max(safeRuns, estFinal - 10),
                max_score: estFinal + 10,
                crr: liveCrr,
                crr_projection: crrProj,
                remaining_overs: remOvers,
                remaining_runs: Math.max(0, estFinal - safeRuns),
                balls_left: ballsLeft,
                runs_per_remaining_over: remOvers > 0 ? Math.max(0, estFinal - safeRuns) / remOvers : 0,
              }
            }
            metrics={metrics}
            reducedMotion={reducedMotion}
            onClose={() => setAnalyticsOpen(false)}
          />
          );
        })()}
      </AnimatePresence>

      {/* GUIDED 6-STEP TUTORIAL TOUR OVERLAY (moves beside each target, never blocking 3D focus) */}
      <AnimatePresence>
        {tutorialStep !== null && !srhVaultOpen && !umpireOpen && !realCricketOpen && (() => {
          const step = TUTORIAL_STEPS[tutorialStep];
          const anchorPos =
            step.focus === "dugout"
              ? dugoutScreenPos
              : step.focus === "fan_stand"
                ? fanStandScreenPos
                : null;
          const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
          const vh = typeof window !== "undefined" ? window.innerHeight : 720;
          const isAnchoredSide = Boolean(anchorPos);
          const placeOnLeft = anchorPos ? anchorPos.x > vw * 0.52 : false;
          const dynamicStyle = anchorPos
            ? placeOnLeft
              ? ({
                  right: `${Math.max(16, vw - anchorPos.x + 100)}px`,
                  top: `${Math.max(88, Math.min(vh - 230, anchorPos.y - 16))}px`,
                } as const)
              : ({
                  left: `${Math.min(vw - 320, Math.max(16, anchorPos.x + 100))}px`,
                  top: `${Math.max(88, Math.min(vh - 230, anchorPos.y - 16))}px`,
                } as const)
            : undefined;
          return (
          <motion.div
            key={`tutorial-step-${tutorialStep}`}
            initial={reducedMotion ? false : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, scale: 0.95 }}
            transition={{ duration: reducedMotion ? 0 : 0.2 }}
            style={dynamicStyle}
            className={`pointer-events-auto fixed z-40 w-[76vw] max-w-[250px] border-[3px] border-[#5b3d1e] bg-[#f4edd8] p-2 text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_6px_0_#3e2412] lg:max-w-sm lg:border-4 lg:p-3.5 ${
              dynamicStyle ? "" : step.cardClass
            }`}
          >
            {/* Left-pointing arrow (Simulator or anchored right of Dugout/Fan Stand) */}
            {(step.arrow === "left" || (isAnchoredSide && !placeOnLeft)) && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -left-[12px] top-5 h-0 w-0 border-b-[9px] border-r-[10px] border-t-[9px] border-b-transparent border-r-[#5b3d1e] border-t-transparent"
                />
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -left-[7px] top-[22px] h-0 w-0 border-b-[7px] border-r-[8px] border-t-[7px] border-b-transparent border-r-[#f4edd8] border-t-transparent"
                />
              </>
            )}

            {/* Right-pointing arrow (when anchored left of Dugout/Fan Stand) */}
            {isAnchoredSide && placeOnLeft && (
              <>
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -right-[12px] top-5 h-0 w-0 border-b-[9px] border-l-[10px] border-t-[9px] border-b-transparent border-l-[#5b3d1e] border-t-transparent"
                />
                <span
                  aria-hidden="true"
                  className="hidden sm:block absolute -right-[7px] top-[22px] h-0 w-0 border-b-[7px] border-l-[8px] border-t-[7px] border-b-transparent border-l-[#f4edd8] border-t-transparent"
                />
              </>
            )}

            {/* Downward-pointing arrow toward Predict / Play Guess Game */}
            {(step.arrow === "down-center" || step.arrow === "down-right") && (
              <>
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-[12px] h-0 w-0 border-l-[9px] border-r-[9px] border-t-[10px] border-l-transparent border-r-transparent border-t-[#5b3d1e] ${
                    step.arrow === "down-right" ? "right-10" : "left-1/2 -translate-x-1/2"
                  }`}
                />
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-[7px] h-0 w-0 border-l-[7px] border-r-[7px] border-t-[8px] border-l-transparent border-r-transparent border-t-[#f4edd8] ${
                    step.arrow === "down-right" ? "right-[42px]" : "left-1/2 -translate-x-1/2"
                  }`}
                />
              </>
            )}

            <div className="flex items-center justify-between gap-2 border-b-2 border-[#5b3d1e]/25 pb-2">
              <span className="border-2 border-[#9a3412] bg-[#f26522] px-2 py-0.5 font-pixel text-[7.5px] text-white">
                STEP {tutorialStep + 1} / {TUTORIAL_STEPS.length}
              </span>
              <div className="flex items-center gap-1">
                {TUTORIAL_STEPS.map((s, idx) => (
                  <button
                    key={s.focus}
                    type="button"
                    aria-label={`Go to tutorial step ${idx + 1}`}
                    onClick={() => goTutorialStep(idx)}
                    className={`h-2 w-2 transition-all ${
                      idx === tutorialStep
                        ? "w-4 bg-[#f26522]"
                        : "bg-[#cbbd99] hover:bg-[#8c7352]"
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={endTutorial}
                className="border-2 border-[#5b3d1e] bg-[#e5d9b8] px-2 py-0.5 font-pixel text-[7px] text-[#3e2412] hover:bg-[#d6c59d]"
              >
                Skip
              </button>
            </div>

            <div className="mt-1.5 lg:mt-2.5">
              <h3 className="font-pixel text-[7.5px] text-[#c2410c] lg:text-[9px]">{step.title}</h3>
              <p className="mt-1 font-mono text-[9.5px] font-semibold leading-snug text-[#2b1d0e] lg:mt-1.5 lg:text-[11px]">
                {step.line1}
              </p>
              <p className="mt-0.5 font-mono text-[9.5px] leading-snug text-[#5b3d1e] lg:mt-1 lg:text-[11px]">
                {step.line2}
              </p>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 lg:mt-3">
              <button
                type="button"
                disabled={tutorialStep === 0}
                onClick={() => goTutorialStep(tutorialStep - 1)}
                className="border-2 border-[#5b3d1e] bg-[#e5d9b8] px-2 py-1 font-pixel text-[6.5px] text-[#2b1d0e] hover:bg-[#d6c59d] disabled:cursor-not-allowed disabled:opacity-45 lg:px-3 lg:py-1.5 lg:text-[7.5px]"
              >
                ← Prev
              </button>
              <button
                type="button"
                onClick={() => {
                  if (tutorialStep < TUTORIAL_STEPS.length - 1) {
                    goTutorialStep(tutorialStep + 1);
                  } else {
                    endTutorial();
                  }
                }}
                className="border-2 border-[#5b3d1e] bg-[#f26522] px-2.5 py-1 font-pixel text-[6.5px] text-white shadow-[0_2px_0_#3e2412] hover:bg-[#ff7433] lg:px-3.5 lg:py-1.5 lg:text-[7.5px]"
              >
                {tutorialStep < TUTORIAL_STEPS.length - 1 ? "Next →" : "Finish ✓"}
              </button>
            </div>
          </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* MOBILE PORTRAIT -> ROTATE TO LANDSCAPE PROMPT (non-blocking, with 1-tap Android fullscreen+lock & iOS fallback) */}
      {isMobilePortrait && !portraitDismissed && (
        <div className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-3">
          <div className="w-full max-w-sm border-4 border-[#eab308] bg-[#0e1410]/95 p-4 text-center text-[#f4edd8] shadow-[0_16px_48px_rgba(0,0,0,0.85)] backdrop-blur-md">
            <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center border-2 border-[#facc15] bg-[#f26522] font-pixel text-base text-white">
              ↻
            </div>
            <p className="font-pixel text-[9px] text-yellow-300">
              ROTATE FOR BEST STADIUM VIEW
            </p>
            <p className="mt-1.5 font-mono text-[11px] leading-snug text-[#f4edd8]/90">
              Crease Master 3D is built for horizontal (landscape) screens, just like on a laptop.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void tryEnterLandscape()}
                className="w-full border-2 border-[#facc15] bg-[#f26522] px-3 py-2 font-pixel text-[8px] text-white shadow-[0_3px_0_#3e2412] hover:bg-[#ff7433]"
              >
                Switch to Landscape ↻
              </button>
              <button
                type="button"
                onClick={() => setPortraitDismissed(true)}
                className="w-full border border-[#5c3d22] bg-[#1a221c] px-3 py-1.5 font-mono text-[11px] font-semibold text-slate-300 hover:text-white"
              >
                Continue in Portrait
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PLAY GAMES HUB (3 GAMES: GUESS THE SCORE, SUPER OVER, ACT LIKE UMPIRE) */}
      {gamesMenuOpen && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-2.5 sm:p-4">
          <div className="max-h-[calc(100dvh-1.25rem)] w-full max-w-lg overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-3.5 text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_8px_0_#3e2412] sm:p-5">
            <div className="flex items-center justify-between border-b-2 border-[#5b3d1e]/30 pb-2">
              <div className="font-pixel text-[10px] text-[#c2410c] sm:text-xs">PLAY GAMES</div>
              <button
                type="button"
                onClick={() => setGamesMenuOpen(false)}
                className="flex min-h-[36px] min-w-[36px] items-center justify-center border-2 border-[#5b3d1e] bg-[#e5d9b8] px-2.5 py-1 font-pixel text-[8px] hover:bg-[#d6c59d]"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 grid gap-2 sm:mt-4 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  setGamesMenuOpen(false);
                  setGuessGameOpen(true);
                }}
                className="flex items-center justify-between gap-2 border-4 border-[#854d0e] bg-[#facc15] p-2.5 text-left shadow-[0_4px_0_#713f12] hover:bg-[#fde047] sm:p-3.5"
              >
                <div className="min-w-0">
                  <div className="font-pixel text-[9px] text-[#422006] sm:text-[10px]">1. GUESS THE SCORE</div>
                  <div className="mt-0.5 font-mono text-[11px] font-bold text-[#713f12] sm:mt-1 sm:text-xs">
                    Predict IPL match totals &amp; compete with the LSTM model
                  </div>
                </div>
                <span className="shrink-0 font-pixel text-xs text-[#422006]">→</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGamesMenuOpen(false);
                  setRealCricketOpen(true);
                }}
                className="flex items-center justify-between gap-2 border-4 border-[#9a3412] bg-[#f26522] p-2.5 text-left text-white shadow-[0_4px_0_#431407] hover:bg-[#ff7433] sm:p-3.5"
              >
                <div className="min-w-0">
                  <div className="font-pixel text-[9px] sm:text-[10px]">2. SUPER OVER</div>
                  <div className="mt-0.5 font-mono text-[11px] font-bold text-orange-100 sm:mt-1 sm:text-xs">
                    Real-time 3D batting POV — 6 balls, shot timing &amp; physics
                  </div>
                </div>
                <span className="shrink-0 font-pixel text-xs">→</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setGamesMenuOpen(false);
                  setUmpireInitialMode("combined");
                  setUmpireOpen(true);
                }}
                className="flex items-center justify-between gap-2 border-4 border-[#1e293b] bg-[#0f172a] p-2.5 text-left text-white shadow-[0_4px_0_#020617] hover:bg-[#1e293b] sm:p-3.5"
              >
                <div>
                  <div className="font-pixel text-[10px] text-amber-300">
                    3. ACT LIKE UMPIRE
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold text-slate-200">
                    6 balls (3 LBW + 3 Run Out) — make the call in 10s
                  </div>
                </div>
                <span className="font-pixel text-xs text-amber-300">→</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* THIRD UMPIRE CRAFT (LBW + RUN OUT) */}
      {umpireOpen && (
        <ThirdUmpireMode
          initialMode={umpireInitialMode}
          playerName={playerName}
          onSetPlayerName={(name) => {
            setPlayerName(name);
            try {
              if (name) window.localStorage.setItem("crease_player_name", name);
              else window.localStorage.removeItem("crease_player_name");
            } catch {
              // ignore storage errors
            }
          }}
          reducedMotion={reducedMotion}
          onClose={() => setUmpireOpen(false)}
        />
      )}

      {/* PLAY REAL CRICKET (BATTING MODE, SEPARATE CAMERA & GRAPHICS) */}
      {realCricketOpen && (
        <RealCricketMode
          playerName={playerName}
          onSetPlayerName={(name) => {
            setPlayerName(name);
            try {
              if (name) window.localStorage.setItem("crease_player_name", name);
              else window.localStorage.removeItem("crease_player_name");
            } catch {
              // ignore storage errors
            }
          }}
          reducedMotion={reducedMotion}
          onClose={() => setRealCricketOpen(false)}
        />
      )}

      {/* FIERY SRH EAGLE VAULT (STATS ONLY) */}
      <AnimatePresence>
        {srhVaultOpen && (
          <SrhVaultModal
            reducedMotion={reducedMotion}
            onClose={() => setSrhVaultOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* ORANGE ARMY FAN STAND VOTING MODAL */}
      <AnimatePresence>
        {srhFanVoteOpen && (
          <SrhFanVoteModal
            reducedMotion={reducedMotion}
            onClose={() => setSrhFanVoteOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
