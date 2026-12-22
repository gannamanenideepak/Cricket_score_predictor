import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { API_BASE_URL, submitSuperOverScore } from "../api/client";
import { buildVoxelStadium, ScoreboardEventBanner } from "../voxel/stadiumBuilder";
import { createVoxelTextures } from "../voxel/textures";
import { animateRig, BattingShotType, createPlayerRig, RigPose } from "../voxel/playerRig";
import {
  BallRigidBody,
  BOUNDARY_RADIUS,
  checkStumpCollision,
  createPhysicalDelivery,
  DeliveryPhysicsConfig,
  PITCH_GROUND_Y,
  predictFirstBounce,
  resolveBatBallContact,
  stepBallPhysics,
  STUMP_X,
} from "../voxel/cricketPhysics";
import {
  SuperOverBallOutcome,
  SuperOverBanner,
  SuperOverBattingMode,
  SuperOverHud,
  SuperOverLeaderboardEntry,
  SuperOverPhase,
  SuperOverShot,
} from "./SuperOverHud";
import {
  playBatCrack,
  playCrowdCheer,
  playWicketStumps,
  preloadSuperOverAudio,
  stopActiveEventSounds,
} from "../utils/sound";

const API_BASE = API_BASE_URL;

export interface RealCricketModeProps {
  playerName: string;
  onSetPlayerName: (name: string) => void;
  onClose: () => void;
  reducedMotion?: boolean;
}

const MAX_BALLS = 6;
const MAX_WICKETS = 2;
const PERFECT_ZONE = { start: 0.72, end: 0.92 };
const STRIKER_MIN_Z = -1.25;
const STRIKER_MAX_Z = 1.35;
const STRIKER_DEFAULT_Z = 0.42;

const KEEPER_CAM_POS = new THREE.Vector3(-22.0, 5.2, 0.0);
const KEEPER_CAM_LOOK = new THREE.Vector3(6.0, 0.8, 0.0);
const BALL_RELEASE_POS = new THREE.Vector3(14.2, 2.1, 0.65);
const STRIKER_CREASE_X = -12.8;
const KEEPER_POS = new THREE.Vector3(-16.8, 0.14, 0.0);

const SHOT_TO_RIG_POSE: Record<SuperOverShot, BattingShotType> = {
  cover: "cover_drive",
  ondrive: "on_drive",
  punch: "back_foot_punch",
  defense: "forward_defense",
  pull: "pull_shot",
  loft: "straight_drive",
  sweep: "sweep",
};

const BOWLER_START_POS = new THREE.Vector3(23.0, 0.14, 0.85);
const BOWLER_RELEASE_POS = new THREE.Vector3(14.4, 0.14, 0.65);
const NON_STRIKER_HOME_X = 12.8;
const NON_STRIKER_Z = -1.55;

const FIELDER_COORDS: Array<[number, number]> = [
  [14.5, 11.5],   // Mid-Off
  [14.5, -11.5],  // Mid-On
  [3.5, 16.5],    // Extra Cover
  [3.5, -16.5],   // Mid-Wicket
  [29, -24],      // Long-On
];

function playArcadeSfx(kind: "bat" | "four" | "six" | "wicket"): void {
  if (kind === "bat") {
    playBatCrack(true);
  } else if (kind === "four") {
    playBatCrack(true);
    playCrowdCheer(true, "4", true);
  } else if (kind === "six") {
    playBatCrack(true);
    playCrowdCheer(true, "6", true);
  } else {
    playWicketStumps(true);
  }
}

function formatOvers(balls: number): string {
  const completed = Math.floor(balls / 6);
  const rem = balls % 6;
  return `${completed}.${rem}`;
}

export const RealCricketMode: React.FC<RealCricketModeProps> = ({
  playerName,
  onSetPlayerName,
  onClose,
  reducedMotion = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [leaderboard, setLeaderboard] = useState<SuperOverLeaderboardEntry[]>([]);
  const [playerRank, setPlayerRank] = useState<number | null>(null);
  const [isTop10, setIsTop10] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<"idle" | "submitting" | "saved" | "error">("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [runs, setRuns] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [balls, setBalls] = useState(0);
  const [fours, setFours] = useState(0);
  const [sixes, setSixes] = useState(0);
  const [ballResults, setBallResults] = useState<SuperOverBallOutcome[]>([]);
  const [phase, setPhase] = useState<SuperOverPhase>("ready");
  const [battingMode, setBattingMode] = useState<SuperOverBattingMode>("defense");
  const [selectedShot, setSelectedShot] = useState<SuperOverShot>("cover");
  const [timingProgress, setTimingProgress] = useState(0);
  const [banner, setBanner] = useState<SuperOverBanner | null>(() => ({
    text: playerName ? `Playing as ${playerName}` : "READY AT UPPAL",
    subtext: "Click BOWL! then press a shot button to bat",
    tone: "neutral",
    visible: true,
  }));
  const [isNight, setIsNight] = useState(false);

  // Preload SRH anthem + crowd cheer and fetch Global Top 10 leaderboard on mount
  useEffect(() => {
    preloadSuperOverAudio();
    fetch(`${API_BASE}/leaderboard?game=super_over&limit=10`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }
      })
      .catch(() => {});
  }, []);

  const handleSavePlayerName = useCallback(
    (name: string) => {
      const trimmed = name.trim().slice(0, 24);
      if (!trimmed || !/[A-Za-z0-9]/.test(trimmed)) return;
      onSetPlayerName(trimmed);
      setBanner({
        text: `Playing as ${trimmed}`,
        subtext: "Click BOWL! then press a shot button to bat",
        tone: "neutral",
        visible: true,
      });
    },
    [onSetPlayerName]
  );

  // Submit Super Over score as soon as the over ends (even during the brief result banner)
  const submittedRef = useRef(false);
  const doSubmitScore = useCallback(() => {
    if (!playerName) return;
    setSubmitStatus("submitting");
    setSubmitError(null);
    submitSuperOverScore({
      player_name: playerName,
      runs,
      wickets,
      balls,
    })
      .then((data) => {
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
        if (typeof data.rank === "number") setPlayerRank(data.rank);
        setIsTop10(Boolean(data.is_top10));
        setSubmitStatus("saved");
      })
      .catch((err) => {
        submittedRef.current = false;
        setSubmitStatus("error");
        setSubmitError(err instanceof Error ? err.message : "Could not save score.");
      });
  }, [playerName, runs, wickets, balls]);

  const overComplete = phase === "gameover" || balls >= MAX_BALLS || wickets >= MAX_WICKETS;
  useEffect(() => {
    if (!overComplete) {
      submittedRef.current = false;
      setSubmitStatus("idle");
      setSubmitError(null);
      return;
    }
    if (submittedRef.current || !playerName) return;
    submittedRef.current = true;
    doSubmitScore();
  }, [overComplete, playerName, doSubmitScore]);

  // Mutable simulation state shared with the Three.js real-time physics loop
  const simRef = useRef<{
    phase: SuperOverPhase;
    battingMode: SuperOverBattingMode;
    selectedShot: SuperOverShot;
    strikerZ: number;
    isNight: boolean;
    reducedMotion: boolean;
    runs: number;
    wickets: number;
    balls: number;
    ballResults: SuperOverBallOutcome[];
    lastOutcome: SuperOverBallOutcome;
    playerName: string;
    hitResolved: boolean;
    delivery: DeliveryPhysicsConfig;
    bouncePoint: THREE.Vector3;
    ballBody: BallRigidBody;
    phaseElapsedMs: number;
    runupDurationMs: number;
    swingTriggered: boolean;
    swingProgress: number;
    resultDurationMs: number;
    umpirePose: RigPose;
    crowdExcitement: number;
    wicketCelebrate: boolean;
    cameraShake: number;
    pendingEventBanner: ScoreboardEventBanner | null;
    scoreboardDirty: boolean;
    resetStumpsRequested: boolean;
    scatterStumpsRequested: boolean;
  }>({
    phase: "ready",
    battingMode: "defense",
    selectedShot: "cover",
    strikerZ: STRIKER_DEFAULT_Z,
    isNight: false,
    reducedMotion,
    runs: 0,
    wickets: 0,
    balls: 0,
    ballResults: [],
    lastOutcome: "0",
    playerName: "",
    hitResolved: false,
    delivery: createPhysicalDelivery(BALL_RELEASE_POS),
    bouncePoint: new THREE.Vector3(-4, PITCH_GROUND_Y + 0.04, 0),
    ballBody: {
      pos: BALL_RELEASE_POS.clone(),
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      bounces: 0,
      lastBouncePos: null,
      active: false,
    },
    phaseElapsedMs: 0,
    runupDurationMs: 650,
    swingTriggered: false,
    swingProgress: 0,
    resultDurationMs: 1500,
    umpirePose: "idle",
    crowdExcitement: 0.12,
    wicketCelebrate: false,
    cameraShake: 0,
    pendingEventBanner: null,
    scoreboardDirty: true,
    resetStumpsRequested: false,
    scatterStumpsRequested: false,
  });

  simRef.current.isNight = isNight;
  simRef.current.reducedMotion = reducedMotion;
  simRef.current.playerName = playerName;

  const moveCrease = useCallback((dir: -1 | 1) => {
    const sim = simRef.current;
    if (sim.phase === "ready" || sim.phase === "runup" || sim.phase === "flight") {
      sim.strikerZ = THREE.MathUtils.clamp(
        sim.strikerZ + dir * 0.24,
        STRIKER_MIN_Z,
        STRIKER_MAX_Z
      );
    }
  }, []);

  const selectBattingMode = useCallback((mode: SuperOverBattingMode) => {
    setBattingMode(mode);
    simRef.current.battingMode = mode;
  }, []);

  const resolveOutcome = useCallback(
    (
      outcome: SuperOverBallOutcome,
      bannerText: string,
      subtext: string,
      tone: SuperOverBanner["tone"],
      umpPose: RigPose,
      sbBanner: ScoreboardEventBanner | null
    ) => {
      const sim = simRef.current;
      const runDelta =
        outcome === "6"
          ? 6
          : outcome === "4"
            ? 4
            : outcome === "2"
              ? 2
              : outcome === "1"
                ? 1
                : 0;
      const wicketDelta = outcome === "W" ? 1 : 0;

      const nextRuns = sim.runs + runDelta;
      const nextWickets = sim.wickets + wicketDelta;
      const nextBalls = sim.balls + 1;

      sim.runs = nextRuns;
      sim.wickets = nextWickets;
      sim.balls = nextBalls;
      sim.ballResults = [...sim.ballResults, outcome];
      sim.umpirePose = umpPose;
      sim.pendingEventBanner = sbBanner;
      sim.scoreboardDirty = true;

      setRuns(nextRuns);
      setWickets(nextWickets);
      setBalls(nextBalls);
      if (outcome === "4") setFours((f) => f + 1);
      if (outcome === "6") setSixes((s) => s + 1);
      setBallResults((prev) => [...prev, outcome]);
      setBanner({ text: bannerText, subtext, tone, visible: true });
    },
    []
  );

  const launchHit = useCallback((shot: SuperOverShot, timing: number) => {
    const sim = simRef.current;
    sim.swingTriggered = true;
    sim.swingProgress = 0;

    const contact = resolveBatBallContact({
      ballPos: sim.ballBody.pos,
      ballVel: sim.ballBody.vel,
      strikerX: STRIKER_CREASE_X,
      strikerZ: sim.strikerZ,
      shot,
      mode: sim.battingMode,
      timingProgress: timing,
      perfectZone: PERFECT_ZONE,
    });

    if (!contact.contact) {
      // Missed the ball: ball keeps flying in real-time toward stumps/keeper!
      playArcadeSfx("bat");
      setBanner({
        text: "PLAYED & MISSED!",
        subtext: contact.reason,
        tone: "neutral",
        visible: true,
      });
      return "miss" as const;
    }

    // Real-time 3D bat-on-ball impact!
    sim.ballBody.vel.copy(contact.exitVel);
    sim.ballBody.spin.copy(contact.exitSpin);
    sim.ballBody.bounces = 0;
    sim.ballBody.active = true;
    sim.hitResolved = false;
    sim.lastOutcome = "0";

    sim.phase = "hit";
    sim.phaseElapsedMs = 0;
    setPhase("hit");
    playArcadeSfx("bat");

    setBanner({
      text: contact.edge ? "EDGED!" : `${shot.toUpperCase()}!`,
      subtext: contact.edge ? "Carrying behind!" : "Ball in play — watch the fielders!",
      tone: "delivery",
      visible: true,
    });
    return "contact" as const;
  }, []);

  const selectShot = useCallback(
    (shot: SuperOverShot) => {
      const sim = simRef.current;
      if (sim.swingTriggered) return;
      setSelectedShot(shot);
      sim.selectedShot = shot;
      if (sim.phase === "flight") {
        const travelSpan = BALL_RELEASE_POS.x - STRIKER_CREASE_X;
        const t = THREE.MathUtils.clamp(
          (BALL_RELEASE_POS.x - sim.ballBody.pos.x) / travelSpan,
          0,
          1
        );
        launchHit(shot, t);
      }
    },
    [launchHit]
  );

  const handleAction = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === "ready") {
      preloadSuperOverAudio();
      const nextDelivery = createPhysicalDelivery(BALL_RELEASE_POS);
      sim.delivery = nextDelivery;
      sim.bouncePoint = predictFirstBounce(nextDelivery);
      sim.ballBody.pos.copy(nextDelivery.releasePos);
      sim.ballBody.vel.copy(nextDelivery.initialVel);
      sim.ballBody.spin.copy(nextDelivery.spin);
      sim.ballBody.bounces = 0;
      sim.ballBody.lastBouncePos = null;
      sim.ballBody.active = true;
      sim.hitResolved = false;
      sim.phase = "runup";
      sim.phaseElapsedMs = 0;
      sim.swingTriggered = false;
      sim.swingProgress = 0;
      sim.umpirePose = "idle";
      sim.wicketCelebrate = false;
      sim.crowdExcitement = 0.2;
      sim.pendingEventBanner = null;
      sim.scoreboardDirty = true;
      sim.resetStumpsRequested = true;

      setTimingProgress(0);
      setPhase("runup");
      setBanner({
        text: `${nextDelivery.label} · ${nextDelivery.speedKmh} km/h`,
        subtext: "Adjust ← / → and press a shot button when ball arrives!",
        tone: "delivery",
        visible: true,
      });
      return;
    }
  }, []);

  const handlePlayAgain = useCallback(() => {
    stopActiveEventSounds();
    const sim = simRef.current;
    sim.phase = "ready";
    sim.battingMode = "defense";
    sim.runs = 0;
    sim.wickets = 0;
    sim.balls = 0;
    sim.ballResults = [];
    sim.strikerZ = STRIKER_DEFAULT_Z;
    sim.ballBody.active = false;
    sim.phaseElapsedMs = 0;
    sim.swingTriggered = false;
    sim.swingProgress = 0;
    sim.umpirePose = "idle";
    sim.crowdExcitement = 0.12;
    sim.wicketCelebrate = false;
    sim.cameraShake = 0;
    sim.pendingEventBanner = null;
    sim.scoreboardDirty = true;
    sim.resetStumpsRequested = true;

    setBattingMode("defense");
    setPlayerRank(null);
    setIsTop10(false);
    setRuns(0);
    setWickets(0);
    setBalls(0);
    setFours(0);
    setSixes(0);
    setBallResults([]);
    setTimingProgress(0);
    setPhase("ready");
    setBanner({
      text: "NEW SUPER OVER",
      subtext: "Adjust ← / →, click BOWL!, then press a shot button",
      tone: "neutral",
      visible: true,
    });
  }, []);

  // Keyboard: Left/Right adjust batsman crease position; Escape exits
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toUpperCase();
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
        if (e.code === "Escape") {
          (document.activeElement as HTMLElement)?.blur();
        }
        return;
      }
      if (e.code === "ArrowLeft") {
        e.preventDefault();
        moveCrease(-1);
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        moveCrease(1);
      } else if (e.code === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moveCrease, onClose]);

  // Main Three.js Uppal Stadium + First-Person Batsman POV scene
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isTouchDevice = "ontouchstart" in window || navigator.maxTouchPoints > 0;
    const isMobile = container.clientWidth < 768 || (container.clientWidth < 1024 && isTouchDevice);
    const renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight
    );
    renderer.shadowMap.enabled = !isMobile;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(container.clientHeight || window.innerHeight, 1);
    const baseFov = aspect < 1 ? Math.min(74, 52 / Math.max(aspect, 0.54)) : 52;
    const camera = new THREE.PerspectiveCamera(baseFov, aspect, 0.1, 260);
    camera.position.copy(KEEPER_CAM_POS);
    camera.lookAt(KEEPER_CAM_LOOK);
    scene.add(camera);

    // Lighting (synced with Day / Night toggle)
    const hemiLight = new THREE.HemisphereLight(0xfff7ed, 0x3b7d26, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffe8cc, 1.82);
    sunLight.position.set(-28, 28, -22);
    sunLight.castShadow = !isMobile;
    sunLight.shadow.mapSize.set(1536, 1536);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 120;
    const shadowBound = 60;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    scene.add(sunLight);

    // Build actual Uppal Voxel Stadium
    const textures = createVoxelTextures();
    const stadium = buildVoxelStadium(textures, isMobile);
    scene.add(stadium.root);

    // Extend pitch length exclusively for First-Person Super Over POV (-14.5 to +14.5 stumps)
    const extPitchGroup = new THREE.Group();
    const extPitchGeo = new THREE.BoxGeometry(32.5, 0.04, 5.0);
    const extPitchMat = new THREE.MeshLambertMaterial({ color: 0xd9c28f });
    const extPitchMesh = new THREE.Mesh(extPitchGeo, extPitchMat);
    extPitchMesh.position.set(0, 0.105, 0);
    extPitchMesh.receiveShadow = true;
    extPitchGroup.add(extPitchMesh);

    const extCreaseGeo = new THREE.BoxGeometry(0.16, 0.02, 4.6);
    const extCreaseMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
    [-14.5, -12.8, 12.8, 14.5].forEach((cx) => {
      const c = new THREE.Mesh(extCreaseGeo, extCreaseMat);
      c.position.set(cx, 0.13, 0);
      c.receiveShadow = true;
      extPitchGroup.add(c);
    });

    const extWideGeo = new THREE.BoxGeometry(1.76, 0.02, 0.14);
    [-13.65, 13.65].forEach((wx) => {
      [-1.45, 1.45].forEach((wz) => {
        const w = new THREE.Mesh(extWideGeo, extCreaseMat);
        w.position.set(wx, 0.13, wz);
        w.receiveShadow = true;
        extPitchGroup.add(w);
      });
    });
    scene.add(extPitchGroup);

    // Shift stadium stump sets to ±14.5 so scatterLeftStumps/resetStumps work at extended length
    stadium.leftStumps.group.position.set(-14.5, 0.06, 0);
    stadium.rightStumps.group.position.set(14.5, 0.06, 0);

    // Striker (slightly off-side so both sets of stumps at z=0 are clearly visible) & Wicketkeeper
    const striker = createPlayerRig("batsman", textures.srhShirt);
    striker.root.position.set(STRIKER_CREASE_X, 0.14, 0.42);
    striker.root.rotation.y = Math.PI * 0.5;
    scene.add(striker.root);

    const keeper = createPlayerRig("keeper");
    keeper.root.position.copy(KEEPER_POS);
    keeper.root.rotation.y = Math.PI * 0.5;
    scene.add(keeper.root);

    const nonStriker = createPlayerRig("nonstriker", textures.srhShirt);
    nonStriker.root.position.set(NON_STRIKER_HOME_X, 0.14, NON_STRIKER_Z);
    nonStriker.root.rotation.y = -Math.PI * 0.5;
    scene.add(nonStriker.root);

    const umpireMain = createPlayerRig("umpire");
    umpireMain.root.position.set(16.5, 0.14, 0.0);
    umpireMain.root.rotation.y = -Math.PI * 0.5;
    scene.add(umpireMain.root);

    const bowler = createPlayerRig("bowler");
    bowler.root.position.copy(BOWLER_START_POS);
    bowler.root.rotation.y = -Math.PI * 0.5;
    scene.add(bowler.root);

    const fielders = FIELDER_COORDS.map(([fx, fz]) => {
      const f = createPlayerRig("fielder");
      f.root.position.set(fx, 0.14, fz);
      f.root.lookAt(STRIKER_CREASE_X, 0.14, 0);
      scene.add(f.root);
      return f;
    });

    // Populate SRH Batting Dugout & RCB Bowling Dugout with bench players & staff
    [-3.4, -2.3, -1.2, -0.1, 1.0].forEach((localX) => {
      const p = createPlayerRig("nonstriker", textures.srhShirt);
      p.root.position.set(localX, 0.25, 0.25);
      stadium.battingDugout.add(p.root);
    });
    [2.1, 3.2].forEach((localX) => {
      const s = createPlayerRig("staff");
      s.root.position.set(localX, 0.25, 0.25);
      stadium.battingDugout.add(s.root);
    });

    [-1.6, -0.5, 0.6].forEach((localX) => {
      const p = createPlayerRig("fielder");
      p.root.position.set(localX, 0.25, 0.25);
      stadium.bowlingDugout.add(p.root);
    });
    const rcbStaff = createPlayerRig("staff");
    rcbStaff.root.position.set(1.6, 0.25, 0.25);
    stadium.bowlingDugout.add(rcbStaff.root);

    // Red voxel cricket ball
    const ballGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    const ballMat = new THREE.MeshLambertMaterial({ map: textures.redBall });
    const ballMesh = new THREE.Mesh(ballGeo, ballMat);
    ballMesh.castShadow = true;
    ballMesh.visible = false;
    scene.add(ballMesh);

    // Crisp glowing pitch bounce marker on the sandstone pitch
    const markerGroup = new THREE.Group();
    const markerRingGeo = new THREE.RingGeometry(0.22, 0.36, 20);
    const markerRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    });
    const markerRing = new THREE.Mesh(markerRingGeo, markerRingMat);
    markerRing.rotation.x = -Math.PI * 0.5;

    const markerCoreGeo = new THREE.CircleGeometry(0.14, 16);
    const markerCoreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const markerCore = new THREE.Mesh(markerCoreGeo, markerCoreMat);
    markerCore.rotation.x = -Math.PI * 0.5;
    markerCore.position.y = 0.005;

    markerGroup.add(markerRing, markerCore);
    markerGroup.visible = false;
    scene.add(markerGroup);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(container.clientHeight || window.innerHeight, 1);
      const nextAspect = w / h;
      camera.aspect = nextAspect;
      camera.fov = nextAspect < 1 ? Math.min(74, 52 / Math.max(nextAspect, 0.54)) : 52;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    const hitBallPos = new THREE.Vector3();
    const shakeTarget = new THREE.Vector3();

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const sim = simRef.current;
      sim.phaseElapsedMs += dt * 1000;

      // Sync Day / Night atmosphere
      if (sim.isNight) {
        scene.background = new THREE.Color(0x070d1f);
        scene.fog = new THREE.FogExp2(0x070d1f, 0.0042);
        hemiLight.color.setHex(0xdbeafe);
        hemiLight.intensity = 0.58;
        sunLight.color.setHex(0xfffbeb);
        sunLight.intensity = 0.3;
        sunLight.position.set(22, 46, 26);
      } else {
        scene.background = new THREE.Color(0x93c5fd);
        scene.fog = new THREE.FogExp2(0xfff1e6, 0.0011);
        hemiLight.color.setHex(0xfff7ed);
        hemiLight.intensity = 1.15;
        sunLight.color.setHex(0xffe8cc);
        sunLight.intensity = 1.82;
        sunLight.position.set(-28, 28, -22);
      }
      stadium.updateAtmosphere(elapsed, sim.isNight);

      if (sim.resetStumpsRequested) {
        stadium.resetStumps();
        sim.resetStumpsRequested = false;
      }

      if (sim.scatterStumpsRequested) {
        stadium.scatterLeftStumps();
        sim.scatterStumpsRequested = false;
      }

      if (sim.scoreboardDirty) {
        stadium.updateScoreboard({
          total: sim.runs,
          wickets: sim.wickets,
          overs: formatOvers(sim.balls),
          predicted: null,
          eventBanner: sim.pendingEventBanner,
          superOverBalls: sim.ballResults,
        });
        sim.scoreboardDirty = false;
      }

      // Default poses
      let strikerPose: RigPose = "idle";
      let strikerProgress = 0;
      let strikerX = STRIKER_CREASE_X;
      let nonStrikerPose: RigPose = "idle";
      let bowlerPose: RigPose = "idle";
      let umpPose: RigPose = sim.umpirePose;
      let fielderPose: RigPose = sim.wicketCelebrate ? "celebrate" : "idle";
      let nonStrikerX = NON_STRIKER_HOME_X;
      let chasingFielderIdx = -1;

      if (sim.phase === "ready") {
        bowler.root.position.copy(BOWLER_START_POS);
        ballMesh.visible = false;
        markerGroup.visible = false;
      } else if (sim.phase === "runup") {
        const p = Math.min(1, sim.phaseElapsedMs / sim.runupDurationMs);
        bowler.root.position.lerpVectors(BOWLER_START_POS, BOWLER_RELEASE_POS, p);
        bowlerPose = p < 0.78 ? "run" : "bowl";

        // Show pitch bounce marker at exact physics-predicted first bounce
        markerGroup.visible = true;
        markerGroup.position.set(sim.bouncePoint.x, 0.16, sim.bouncePoint.z);
        markerRingMat.color.setHex(sim.delivery.markerColor);
        const pulse = 1 + Math.sin(elapsed * 10) * 0.14;
        markerGroup.scale.set(pulse, 1, pulse);

        ballMesh.visible = false;

        if (p >= 1) {
          sim.phase = "flight";
          sim.phaseElapsedMs = 0;
          setPhase("flight");
        }
      } else if (sim.phase === "flight") {
        const d = sim.delivery;
        const prevPos = sim.ballBody.pos.clone();
        stepBallPhysics(sim.ballBody, dt, d.restitution, d.seamTurnZ, false);

        const travelSpan = BALL_RELEASE_POS.x - STRIKER_CREASE_X;
        const p = THREE.MathUtils.clamp(
          (BALL_RELEASE_POS.x - sim.ballBody.pos.x) / travelSpan,
          0,
          1
        );
        setTimingProgress(p);

        bowler.root.position.copy(BOWLER_RELEASE_POS);
        bowlerPose = p < 0.22 ? "bowl" : "idle";

        // Non-striker backs up down the pitch
        nonStrikerX = NON_STRIKER_HOME_X - p * 1.9;
        nonStrikerPose = p < 0.85 ? "run" : "idle";

        // Pitch bounce marker stays lit until ball bounces
        markerGroup.visible = sim.ballBody.bounces === 0;
        markerGroup.position.set(sim.bouncePoint.x, 0.16, sim.bouncePoint.z);
        markerRingMat.color.setHex(d.markerColor);
        const pulse = 1 + Math.sin(elapsed * 14) * 0.18;
        markerGroup.scale.set(pulse, 1, pulse);

        ballMesh.visible = true;
        ballMesh.position.copy(sim.ballBody.pos);
        ballMesh.rotation.z += dt * 18;
        ballMesh.rotation.x += dt * 10;

        // Real-time 3D stump collision check
        if (checkStumpCollision(prevPos, sim.ballBody.pos)) {
          ballMesh.visible = false;
          markerGroup.visible = false;
          sim.ballBody.active = false;
          stadium.scatterLeftStumps();
          playArcadeSfx("wicket");
          sim.wicketCelebrate = true;
          sim.crowdExcitement = 0.05;
          sim.cameraShake = 0.24;
          sim.phase = "result";
          sim.phaseElapsedMs = 0;
          sim.resultDurationMs = 2000;
          setPhase("result");
          resolveOutcome(
            "W",
            "CLEAN BOWLED!",
            sim.swingTriggered ? "Beaten all ends up!" : "You left a straight one!",
            "wicket",
            "out_signal",
            "OUT"
          );
        } else if (sim.ballBody.pos.x <= STUMP_X - 1.6) {
          // Ball carried past stumps to the wicketkeeper
          ballMesh.visible = false;
          markerGroup.visible = false;
          sim.ballBody.active = false;
          sim.crowdExcitement = 0.1;
          sim.phase = "result";
          sim.phaseElapsedMs = 0;
          sim.resultDurationMs = 1350;
          setPhase("result");
          resolveOutcome(
            "0",
            sim.swingTriggered ? "PLAYED & MISSED" : "LEFT ALONE · DOT",
            "Through safely to the keeper",
            "neutral",
            "idle",
            null
          );
        }
      } else if (sim.phase === "hit") {
        markerGroup.visible = false;
        ballMesh.visible = true;

        stepBallPhysics(sim.ballBody, dt, 0.54, 0, true);
        hitBallPos.copy(sim.ballBody.pos);
        ballMesh.position.copy(hitBallPos);
        ballMesh.rotation.y += dt * 20;

        // Every fielder watches the ball, and nearest fielder sprints to intercept
        let bestIdx = 0;
        let bestDist = Infinity;
        fielders.forEach((f, idx) => {
          f.root.lookAt(hitBallPos.x, 0.14, hitBallPos.z);
          const dist = Math.hypot(
            f.root.position.x - hitBallPos.x,
            f.root.position.z - hitBallPos.z
          );
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = idx;
          }
        });
        chasingFielderIdx = bestIdx;
        const chaser = fielders[bestIdx];
        if (chaser && !sim.hitResolved) {
          const dx = hitBallPos.x - chaser.root.position.x;
          const dz = hitBallPos.z - chaser.root.position.z;
          const len = Math.hypot(dx, dz);
          if (len > 0.15) {
            const stepDist = Math.min(len, 9.5 * dt);
            chaser.root.position.x += (dx / len) * stepDist;
            chaser.root.position.z += (dz / len) * stepDist;
            chaser.root.lookAt(hitBallPos.x, 0.14, hitBallPos.z);
          }
        }

        // Resolve outcome dynamically from real 3D physics
        if (!sim.hitResolved) {
          const ballRadiusFromCenter = Math.hypot(hitBallPos.x, hitBallPos.z);
          const interceptedByFielder =
            chaser &&
            Math.hypot(
              chaser.root.position.x - hitBallPos.x,
              chaser.root.position.z - hitBallPos.z
            ) <= 1.25;
          const ballStopped =
            sim.ballBody.vel.length() < 1.35 && hitBallPos.y <= 0.35;

          if (ballRadiusFromCenter >= BOUNDARY_RADIUS) {
            sim.hitResolved = true;
            if (sim.ballBody.bounces === 0) {
              sim.lastOutcome = "6";
              sim.crowdExcitement = 1.0;
              sim.cameraShake = 0.22;
              playArcadeSfx("six");
              resolveOutcome(
                "6",
                "MAXIMUM SIX! +6",
                "Sailed cleanly over the Uppal boundary!",
                "boundary",
                "six_signal",
                "SIX"
              );
            } else {
              sim.lastOutcome = "4";
              sim.crowdExcitement = 0.85;
              sim.cameraShake = 0.14;
              playArcadeSfx("four");
              resolveOutcome(
                "4",
                "CRACKING FOUR! +4",
                "Raced across the outfield to the rope",
                "boundary",
                "four_signal",
                "FOUR"
              );
            }
          } else if (
            interceptedByFielder &&
            sim.ballBody.bounces === 0 &&
            hitBallPos.y >= 0.28 &&
            hitBallPos.y <= 2.35 &&
            sim.phaseElapsedMs > 280
          ) {
            sim.hitResolved = true;
            sim.lastOutcome = "W";
            sim.wicketCelebrate = true;
            sim.crowdExcitement = 0.05;
            sim.cameraShake = 0.2;
            playArcadeSfx("wicket");
            resolveOutcome(
              "W",
              "CAUGHT OUT!",
              "Fielder judged the catch cleanly!",
              "wicket",
              "out_signal",
              "OUT"
            );
          } else if (
            ((interceptedByFielder || sim.phaseElapsedMs > 2900) &&
              (hitBallPos.y <= 1.25 || sim.ballBody.bounces > 0)) ||
            ballStopped ||
            sim.phaseElapsedMs > 5200
          ) {
            sim.hitResolved = true;
            const d = Math.hypot(hitBallPos.x - STRIKER_CREASE_X, hitBallPos.z);
            if (d < 16.5) {
              sim.lastOutcome = "0";
              sim.crowdExcitement = 0.15;
              resolveOutcome(
                "0",
                "DOT BALL",
                "Cleanly fielded inside the 30-yard ring",
                "neutral",
                "idle",
                null
              );
            } else if (d < 30.0) {
              sim.lastOutcome = "1";
              sim.crowdExcitement = 0.34;
              resolveOutcome(
                "1",
                "SINGLE! +1",
                "Pushed into the gap for one",
                "run",
                "idle",
                null
              );
            } else {
              sim.lastOutcome = "2";
              sim.crowdExcitement = 0.45;
              resolveOutcome(
                "2",
                "TWO RUNS! +2",
                "Deep outfield placement — easy two!",
                "run",
                "idle",
                null
              );
            }
          }
        }

        // Keep straight camera & batsmen at their creases (no ugly running/camera switch)
        const p = Math.min(1, sim.phaseElapsedMs / 1350);

        if (sim.hitResolved && p >= 1) {
          ballMesh.visible = false;
          sim.ballBody.active = false;
          sim.phase = "result";
          sim.phaseElapsedMs = 0;
          sim.resultDurationMs = 1150;
          setPhase("result");
          fielders.forEach((f, idx) => {
            const [fx, fz] = FIELDER_COORDS[idx];
            f.root.position.set(fx, 0.14, fz);
            f.root.lookAt(STRIKER_CREASE_X, 0.14, 0);
          });
        }
      } else if (sim.phase === "result") {
        ballMesh.visible = false;
        markerGroup.visible = false;
        if (sim.wicketCelebrate) {
          fielderPose = "celebrate";
        }
        if (sim.phaseElapsedMs >= sim.resultDurationMs) {
          const isOver = sim.balls >= MAX_BALLS || sim.wickets >= MAX_WICKETS;
          if (isOver) {
            sim.phase = "gameover";
            setPhase("gameover");
          } else {
            sim.phase = "ready";
            sim.swingTriggered = false;
            sim.swingProgress = 0;
            sim.umpirePose = "idle";
            sim.wicketCelebrate = false;
            sim.crowdExcitement = 0.14;
            setTimingProgress(0);
            setPhase("ready");
            setBanner({
              text: sim.playerName
                ? `Playing as ${sim.playerName} · BALL ${sim.balls + 1}/${MAX_BALLS}`
                : `BALL ${sim.balls + 1} OF ${MAX_BALLS}`,
              subtext: "Click BOWL! then press a shot button to bat",
              tone: "neutral",
              visible: true,
            });
          }
        }
      } else if (sim.phase === "gameover") {
        ballMesh.visible = false;
        markerGroup.visible = false;
        umpPose = sim.wickets >= MAX_WICKETS ? "out_signal" : "idle";
      }

      // Update striker full-body shot animation when swinging
      if (sim.swingTriggered) {
        sim.swingProgress = Math.min(1, sim.swingProgress + dt * 2.5);
        if (sim.swingProgress < 1) {
          strikerPose = SHOT_TO_RIG_POSE[sim.selectedShot];
          strikerProgress = sim.swingProgress;
        }
      }

      // Straight elevated camera behind keeper & aligned with both sets of stumps
      if (sim.cameraShake > 0.002 && !sim.reducedMotion) {
        const sx = (Math.random() - 0.5) * sim.cameraShake;
        const sy = (Math.random() - 0.5) * sim.cameraShake;
        const sz = (Math.random() - 0.5) * sim.cameraShake;
        camera.position.set(
          KEEPER_CAM_POS.x + sx,
          KEEPER_CAM_POS.y + sy,
          KEEPER_CAM_POS.z + sz
        );
        shakeTarget.set(
          KEEPER_CAM_LOOK.x,
          KEEPER_CAM_LOOK.y + sy * 0.6,
          KEEPER_CAM_LOOK.z + sz * 0.6
        );
        camera.lookAt(shakeTarget);
        sim.cameraShake *= Math.pow(0.03, dt);
      } else {
        sim.cameraShake = 0;
        camera.position.copy(KEEPER_CAM_POS);
        camera.lookAt(KEEPER_CAM_LOOK);
      }

      // Animate players, crowd, and stump physics
      striker.root.position.x = strikerX;
      striker.root.position.z = THREE.MathUtils.lerp(
        striker.root.position.z,
        sim.strikerZ,
        Math.min(1, dt * 14)
      );
      animateRig(striker, strikerPose, elapsed, strikerProgress);
      animateRig(keeper, sim.phase === "flight" ? "keeper_catch_stand" : "idle", elapsed);
      nonStriker.root.position.x = nonStrikerX;
      animateRig(nonStriker, nonStrikerPose, elapsed);
      animateRig(umpireMain, umpPose, elapsed);
      animateRig(bowler, bowlerPose, elapsed);
      fielders.forEach((f, idx) => {
        const fPose = idx === chasingFielderIdx ? "run" : fielderPose;
        animateRig(f, fPose, elapsed + idx * 0.35);
      });

      stadium.updateCrowd(elapsed, sim.crowdExcitement, sim.wicketCelebrate);
      stadium.stepStumpPhysics(dt);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      stopActiveEventSounds();
      textures.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [resolveOutcome]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black"
      role="dialog"
      aria-modal="true"
      aria-label="Play Real Cricket — Super Over POV"
    >
      <div ref={containerRef} className="h-full w-full" />

      <SuperOverHud
        playerName={playerName}
        onSavePlayerName={handleSavePlayerName}
        leaderboard={leaderboard}
        playerRank={playerRank}
        isTop10={isTop10}
        submitStatus={submitStatus}
        submitError={submitError}
        onRetrySubmit={doSubmitScore}
        runs={runs}
        wickets={wickets}
        maxWickets={MAX_WICKETS}
        balls={balls}
        maxBalls={MAX_BALLS}
        ballResults={ballResults}
        phase={phase}
        battingMode={battingMode}
        selectedShot={selectedShot}
        timingProgress={timingProgress}
        perfectZone={PERFECT_ZONE}
        banner={banner}
        fours={fours}
        sixes={sixes}
        isNight={isNight}
        onSelectBattingMode={selectBattingMode}
        onSelectShot={selectShot}
        onMoveCrease={moveCrease}
        onAction={handleAction}
        onToggleNight={() => setIsNight((n) => !n)}
        onPlayAgain={handlePlayAgain}
        onExit={onClose}
      />
    </div>
  );
};
