import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { API_BASE_URL } from "../api/client";
import { buildVoxelStadium } from "../voxel/stadiumBuilder";
import { createVoxelTextures } from "../voxel/textures";
import { animateRig, createPlayerRig, RigPose } from "../voxel/playerRig";

export type UmpireModeType = "combined" | "lbw" | "runout";
type VerdictChoice = "OUT" | "NOT OUT" | "TIMEOUT";

type GamePhase =
  | "need_name"
  | "loading"
  | "ready"
  | "live"
  | "decide"
  | "replay"
  | "summary";

interface LbwScenarioClient {
  id: string;
  seed: number;
  mode: "lbw";
  difficulty: number;
  bowler_hand: "R" | "L";
  batter_hand: "R" | "L";
  delivery_type: string;
  pace_kmh: number;
  no_ball: boolean;
  front_foot_overstep: number;
  full_toss: boolean;
  shot_offered: boolean;
  close_bat_pad: boolean;
  pitch_x: number;
  pitch_z: number;
  impact_x: number;
  impact_y: number;
  impact_z: number;
  projected_stump_y: number;
  projected_stump_z: number;
  release_z: number;
  bat_contact_t: number | null;
  pad_contact_t: number | null;
  ultraedge_samples: number[];
}

interface RunoutScenarioClient {
  id: string;
  seed: number;
  mode: "runout";
  difficulty: number;
  end: "keeper" | "bowler";
  direct_hit: boolean;
  fielder_has_control: boolean;
  batter_hand: "R" | "L";
  action: "run" | "dive" | "bat_slide";
  throw_angle_deg: number;
  stump_hit_t: number;
  bail_removed_t: number;
  freeze_t: number;
  first_grounded_behind_t: number | null;
  bat_x: number;
  bat_y: number;
  foot_x: number;
  foot_y: number;
}

type UmpireScenario = LbwScenarioClient | RunoutScenarioClient;

interface CheckResult {
  scenario_id: string;
  correct: boolean;
  verdict: "OUT" | "NOT OUT";
  deciding_rule: string;
  explanation: string;
  points_earned: number;
  contact_type?: string | null;
  no_ball?: boolean;
  pitch_label?: string;
  impact_label?: string;
  wickets_label?: string;
  bat_grounded_label?: string;
  bat_grounded_safe?: boolean;
  foot_grounded_label?: string;
  foot_grounded_safe?: boolean;
  crease_label?: string;
  crease_safe?: boolean;
  wicket_label?: string;
  wicket_broken_out?: boolean;
}

interface LeaderboardEntry {
  rank: number;
  player_name: string;
  best_points: number;
  best_time_ms: number;
}

interface RoundSummary {
  total_points: number;
  max_points: number;
  correct_count: number;
  total_time_ms: number;
  rank: number;
  is_top10: boolean;
  leaderboard: LeaderboardEntry[];
}

export interface ThirdUmpireModeProps {
  initialMode: UmpireModeType;
  playerName: string;
  onSetPlayerName: (name: string) => void;
  reducedMotion?: boolean;
  onClose: () => void;
}

const API_BASE = API_BASE_URL;

const LBW_REPLAY_STEPS = [
  { id: "tracking", label: "1. HAWK-EYE BALL TRACKING", durationMs: 3600 },
  { id: "side", label: "2. SIDE-ANGLE BALL PATH", durationMs: 3600 },
  { id: "top", label: "3. TOP-DOWN DEVIATION", durationMs: 3400 },
  { id: "verdict", label: "4. FINAL VERDICT", durationMs: 999999 },
];

const RUNOUT_REPLAY_STEPS = [
  { id: "slowmo", label: "1. SIDE-ON CREASE SLOW-MO", durationMs: 3200 },
  { id: "freeze", label: "2. BAIL REMOVED FREEZE", durationMs: 2800 },
  { id: "zoom", label: "3. CREASE LINE ZOOM", durationMs: 2800 },
  { id: "verdict", label: "4. FINAL VERDICT", durationMs: 999999 },
];

export const ThirdUmpireMode: React.FC<ThirdUmpireModeProps> = ({
  initialMode,
  playerName,
  onSetPlayerName,
  reducedMotion = false,
  onClose,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<UmpireModeType>(initialMode);
  const [phase, setPhase] = useState<GamePhase>(playerName ? "loading" : "need_name");
  const [nameInput, setNameInput] = useState("");
  const [scenarios, setScenarios] = useState<UmpireScenario[]>([]);
  const [roundIdx, setRoundIdx] = useState(0);
  const [timerMs, setTimerMs] = useState(10000);
  const [checkResult, setCheckResult] = useState<CheckResult | null>(null);
  const [replayStep, setReplayStep] = useState(0);
  const [answers, setAnswers] = useState<
    Array<{ scenario_id: string; choice: VerdictChoice; decision_time_ms: number }>
  >([]);
  const [summary, setSummary] = useState<RoundSummary | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSubmittingRef = useRef(false);
  const isAdvancingRef = useRef(false);
  const roundReqIdRef = useRef(0);
  const checkReqIdRef = useRef(0);
  const submitReqIdRef = useRef(0);
  const decideStartRef = useRef(0);
  const initialFetchedRef = useRef(false);
  const resetStumpsRef = useRef<(() => void) | null>(null);

  const simRef = useRef<{
    mode: UmpireModeType;
    phase: GamePhase;
    scenario: UmpireScenario | null;
    replayStep: number;
    animT: number; // normalized [0..1] playback progress
    stumpsScattered: boolean;
    reducedMotion: boolean;
  }>({
    mode: initialMode,
    phase: playerName ? "loading" : "need_name",
    scenario: null,
    replayStep: 0,
    animT: 0,
    stumpsScattered: false,
    reducedMotion,
  });

  const currentScenario = scenarios[roundIdx] ?? null;
  const scenarioMode: "lbw" | "runout" =
    currentScenario?.mode ?? (mode === "runout" ? "runout" : "lbw");
  simRef.current.mode = scenarioMode;
  simRef.current.phase = phase;
  simRef.current.scenario = currentScenario;
  simRef.current.replayStep = replayStep;
  simRef.current.reducedMotion = reducedMotion;

  const fetchRound = useCallback(
    async (targetMode: UmpireModeType, pName: string) => {
      if (!pName.trim()) return;
      initialFetchedRef.current = true;
      const reqId = ++roundReqIdRef.current;
      checkReqIdRef.current++; // invalidate any in-flight /check
      submitReqIdRef.current++; // invalidate any in-flight /submit
      isSubmittingRef.current = false;
      isAdvancingRef.current = false;
      setIsSubmitting(false);

      setPhase("loading");
      setScenarios([]);
      setErrorMsg(null);
      setCheckResult(null);
      setSummary(null);
      setAnswers([]);
      setRoundIdx(0);
      setReplayStep(0);
      simRef.current.animT = 0;
      simRef.current.stumpsScattered = false;
      resetStumpsRef.current?.();

      try {
        const [roundRes, lbRes] = await Promise.all([
          fetch(`${API_BASE}/game/umpire/round`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ player_name: pName.trim(), mode: targetMode }),
          }),
          fetch(`${API_BASE}/game/umpire/leaderboard?mode=${targetMode}&limit=10`),
        ]);
        if (reqId !== roundReqIdRef.current) return;
        if (!roundRes.ok) throw new Error("Failed to load umpire scenarios.");
        const roundData = await roundRes.json();
        if (reqId !== roundReqIdRef.current) return;

        if (lbRes.ok) {
          const lbData = await lbRes.json();
          if (Array.isArray(lbData.leaderboard)) setLeaderboard(lbData.leaderboard);
        }
        const loaded: UmpireScenario[] = roundData.scenarios || [];
        if (loaded.length === 0) throw new Error("No scenarios returned by server.");
        setScenarios(loaded);
        simRef.current.animT = 0;
        simRef.current.stumpsScattered = false;
        setPhase("ready");
      } catch (err) {
        if (reqId !== roundReqIdRef.current) return;
        setErrorMsg(err instanceof Error ? err.message : "Network error");
      }
    },
    []
  );

  useEffect(() => {
    if (playerName && !initialFetchedRef.current) {
      initialFetchedRef.current = true;
      void fetchRound(mode, playerName);
    }
  }, [playerName, mode, fetchRound]);

  // Live delivery timer -> transitions to "decide" once 1.45s..2.15s live play finishes
  useEffect(() => {
    if (phase !== "live") return;
    simRef.current.animT = 0;
    simRef.current.stumpsScattered = false;
    const liveDurationMs = scenarioMode === "lbw" ? 2150 : 1400;
    const start = performance.now();
    const id = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const t = Math.min(1, elapsed / liveDurationMs);
      simRef.current.animT = t;
      if (t >= 1) {
        window.clearInterval(id);
        decideStartRef.current = performance.now();
        setTimerMs(10000);
        setPhase("decide");
      }
    }, 16);
    return () => window.clearInterval(id);
  }, [phase, scenarioMode, roundIdx]);

  const submitDecision = useCallback(
    async (choice: VerdictChoice) => {
      if (!currentScenario || phase !== "decide" || isSubmittingRef.current) return;
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      const reqId = ++checkReqIdRef.current;
      const decisionMs = Math.min(
        10000,
        Math.max(0, Math.round(performance.now() - decideStartRef.current))
      );

      try {
        const res = await fetch(`${API_BASE}/game/umpire/check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode,
            scenario_id: currentScenario.id,
            choice,
            decision_time_ms: decisionMs,
          }),
        });
        if (reqId !== checkReqIdRef.current) return;
        if (!res.ok) throw new Error("Check failed");
        const data: CheckResult = await res.json();
        if (reqId !== checkReqIdRef.current) return;

        setAnswers((prev) => [
          ...prev,
          { scenario_id: currentScenario.id, choice, decision_time_ms: decisionMs },
        ]);
        setCheckResult(data);
        setReplayStep(0);
        simRef.current.animT = 0;
        simRef.current.stumpsScattered = false;
        setPhase("replay");
      } catch {
        if (reqId !== checkReqIdRef.current) return;
        setErrorMsg("Failed to check verdict with server. Please try again.");
      } finally {
        if (reqId === checkReqIdRef.current) {
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        }
      }
    },
    [currentScenario, phase, mode]
  );

  // 10-second decision countdown (pauses immediately when submitting)
  useEffect(() => {
    if (phase !== "decide" || isSubmitting) return;
    if (decideStartRef.current <= 0) decideStartRef.current = performance.now();
    const id = window.setInterval(() => {
      if (isSubmittingRef.current) {
        window.clearInterval(id);
        return;
      }
      const rem = Math.max(0, 10000 - (performance.now() - decideStartRef.current));
      setTimerMs(rem);
      if (rem <= 0) {
        window.clearInterval(id);
        void submitDecision("TIMEOUT");
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [phase, isSubmitting, submitDecision]);

  // Auto-advance replay steps
  useEffect(() => {
    if (phase !== "replay") return;
    const steps = scenarioMode === "lbw" ? LBW_REPLAY_STEPS : RUNOUT_REPLAY_STEPS;
    const curr = steps[replayStep];
    if (!curr || replayStep >= steps.length - 1) {
      if (scenarioMode === "runout" && currentScenario) {
        simRef.current.animT = (currentScenario as RunoutScenarioClient).freeze_t;
      } else {
        simRef.current.animT = 1.0;
      }
      return;
    }

    if (scenarioMode === "runout" && (curr.id === "freeze" || curr.id === "zoom")) {
      const ro = currentScenario as RunoutScenarioClient | null;
      simRef.current.animT = ro ? ro.freeze_t : 0.74;
      const id = window.setTimeout(() => {
        setReplayStep((s) => Math.min(steps.length - 1, s + 1));
      }, curr.durationMs);
      return () => window.clearTimeout(id);
    }

    const ro = scenarioMode === "runout" ? (currentScenario as RunoutScenarioClient | null) : null;
    const slowMoEnd = ro ? ro.freeze_t : 0.74;
    simRef.current.animT = scenarioMode === "runout" && curr.id === "slowmo" ? 0.42 : 0;
    const stepStart = performance.now();
    const tick = window.setInterval(() => {
      const elapsed = performance.now() - stepStart;
      const p = Math.min(1, elapsed / curr.durationMs);
      if (scenarioMode === "runout" && curr.id === "slowmo") {
        simRef.current.animT = 0.42 + p * (slowMoEnd - 0.42);
      } else {
        simRef.current.animT = p;
      }
      if (elapsed >= curr.durationMs) {
        window.clearInterval(tick);
        setReplayStep((s) => Math.min(steps.length - 1, s + 1));
      }
    }, 16);
    return () => window.clearInterval(tick);
  }, [phase, replayStep, scenarioMode, currentScenario]);

  const handleNextScenario = useCallback(async () => {
    if (isAdvancingRef.current) return;
    isAdvancingRef.current = true;

    if (roundIdx + 1 < scenarios.length) {
      setRoundIdx((i) => i + 1);
      setCheckResult(null);
      setReplayStep(0);
      simRef.current.animT = 0;
      simRef.current.stumpsScattered = false;
      resetStumpsRef.current?.();
      setPhase("ready");
      isAdvancingRef.current = false;
      return;
    }

    // Completed 3 scenarios -> submit to server leaderboard
    const reqId = ++submitReqIdRef.current;
    setPhase("summary");
    try {
      const res = await fetch(`${API_BASE}/game/umpire/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          player_name: playerName.trim(),
          mode,
          answers,
        }),
      });
      if (reqId !== submitReqIdRef.current) return;
      if (!res.ok) throw new Error("Failed to submit round score.");
      const data: RoundSummary = await res.json();
      if (reqId !== submitReqIdRef.current) return;
      setSummary(data);
      setLeaderboard(data.leaderboard);
    } catch {
      if (reqId !== submitReqIdRef.current) return;
      setErrorMsg("Could not save score to leaderboard.");
    } finally {
      if (reqId === submitReqIdRef.current) {
        isAdvancingRef.current = false;
      }
    }
  }, [roundIdx, scenarios.length, playerName, mode, answers]);

  // Main Three.js 3D Stadium + Umpire Live & Replay Scene
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isMobile = container.clientWidth < 768;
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
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x93c5fd);
    scene.fog = new THREE.FogExp2(0xfff1e6, 0.0012);

    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(container.clientHeight || window.innerHeight, 1);
    const fov = aspect < 1 ? Math.min(68, 44 / Math.max(aspect, 0.56)) : 44;
    const camera = new THREE.PerspectiveCamera(fov, aspect, 0.1, 240);
    scene.add(camera);

    const hemiLight = new THREE.HemisphereLight(0xfff7ed, 0x3b7d26, 1.15);
    scene.add(hemiLight);
    const sunLight = new THREE.DirectionalLight(0xffe8cc, 1.75);
    sunLight.position.set(-28, 28, -22);
    scene.add(sunLight);

    const textures = createVoxelTextures();
    const stadium = buildVoxelStadium(textures, isMobile);
    scene.add(stadium.root);
    resetStumpsRef.current = () => {
      stadium.resetStumps();
      simRef.current.stumpsScattered = false;
    };

    // Players
    const batter = createPlayerRig("batsman", textures.srhShirt);
    const nonStriker = createPlayerRig("nonstriker", textures.srhShirt);
    const bowler = createPlayerRig("bowler");
    const keeper = createPlayerRig("keeper");
    const umpireMain = createPlayerRig("umpire");
    const fielder = createPlayerRig("fielder");
    const ringFielders = [
      [11, 10.5],    // Mid-Off
      [11, -10.5],   // Mid-On
      [2, 15.5],     // Extra Cover
      [2, -15.5],    // Mid-Wicket
      [-6.5, 14.5],  // Point
      [-18, -14],    // Fine Leg
      [27, -24],     // Long-On
    ].map(([fx, fz]) => {
      const f = createPlayerRig("fielder");
      f.root.position.set(fx, 0.14, fz);
      f.root.lookAt(-8.8, 0.14, 0);
      scene.add(f.root);
      return f;
    });
    scene.add(
      batter.root,
      nonStriker.root,
      bowler.root,
      keeper.root,
      umpireMain.root,
      fielder.root
    );

    // Cricket ball
    const ballMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.22, 0.22),
      new THREE.MeshLambertMaterial({ map: textures.redBall })
    );
    scene.add(ballMesh);

    // Hawk-Eye Ball-Tracking group: purple stump corridor + thick red (pre-impact) & blue (projected) 3D tubes
    const trackGroup = new THREE.Group();
    const corridorMat = new THREE.MeshBasicMaterial({
      color: 0x6366f1,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const corridorMatMesh = new THREE.Mesh(new THREE.PlaneGeometry(21.0, 0.84), corridorMat);
    corridorMatMesh.rotation.x = -Math.PI * 0.5;
    corridorMatMesh.position.set(0, 0.145, 0);

    const redTubeMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const blueTubeMat = new THREE.MeshLambertMaterial({ color: 0x2563eb });
    let redTubeMesh: THREE.Mesh | null = null;
    let blueTubeMesh: THREE.Mesh | null = null;

    const pitchMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 20),
      new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide })
    );
    pitchMarker.rotation.x = -Math.PI * 0.5;
    const impactMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xf97316 })
    );
    trackGroup.add(corridorMatMesh, pitchMarker, impactMarker);
    trackGroup.visible = false;
    scene.add(trackGroup);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(container.clientHeight || window.innerHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const sim = simRef.current;
      stadium.updateAtmosphere(elapsed, false);
      stadium.updateCrowd(elapsed, 0.2, false);
      stadium.stepStumpPhysics(dt);

      const sc = sim.scenario;
      trackGroup.visible = false;
      camera.up.set(0, 1, 0);

      if (!sc) {
        camera.position.set(22, 4.0, 0);
        camera.lookAt(-10.5, 0.8, 0);
        renderer.render(scene, camera);
        return;
      }

      if (sc.mode === "lbw") {
        if (sim.stumpsScattered) {
          stadium.resetStumps();
          sim.stumpsScattered = false;
        }
        // World pitch: bowler end x = +10.5 (crease +8.8), striker end x = -10.5 (crease -8.8)
        const isReplay = sim.phase === "replay";
        const t = sim.phase === "decide" ? 1.0 : sim.animT;
        const handSign = sc.batter_hand === "R" ? 1 : -1;

        // Batsman stands squarely covering the stumps (centered in idle, aligned in forward_defense; no negative scale)
        batter.root.visible = !isReplay;
        const stanceZ = t > 0.56 && sc.shot_offered ? -0.10 : 0.0;
        batter.root.position.set(-8.8, 0.14, stanceZ);
        batter.root.rotation.y = Math.PI * 0.5;
        batter.root.scale.set(1, 1, 1);

        nonStriker.root.visible = !isReplay;
        nonStriker.root.position.set(8.8, 0.14, -1.55);
        nonStriker.root.rotation.y = -Math.PI * 0.5;

        umpireMain.root.visible = !isReplay;
        umpireMain.root.position.set(12.0, 0.14, 0.0);
        umpireMain.root.rotation.y = -Math.PI * 0.5;

        // Keep keeper & bowler frozen as statues during replay so batting vs bowling ends & no-ball overstepping are unmistakable!
        keeper.root.visible = true;
        keeper.root.position.set(-12.4, 0.14, 0);
        keeper.root.rotation.y = Math.PI * 0.5;

        fielder.root.visible = false;
        bowler.root.visible = true;
        ringFielders.forEach((f) => {
          f.root.visible = !isReplay;
          if (!isReplay) animateRig(f, "idle", elapsed);
        });

        // Uniform 1.0x X scale (matches generator collinearity) + exact 1:1 3D stump scale (z=±0.36, y=1.21)
        const scaleZ = 0.36 / 0.1143; // ~3.15
        const scaleY = 1.15 / 0.711;  // ~1.62
        const bounceX = -10.5 + sc.pitch_x;
        const bounceZ = sc.pitch_z * scaleZ;
        const impX = -10.5 + sc.impact_x;
        const impY = Math.max(0.22, sc.impact_y * scaleY);
        const impZ = sc.impact_z * scaleZ;
        // Clear No-Ball overstepping past x=8.72 vs fair behind x=8.88
        const relX =
          8.8 -
          (sc.front_foot_overstep > 0
            ? sc.front_foot_overstep * 2.2 + 0.25
            : sc.front_foot_overstep * 2.2 - 0.25);
        const relZ = sc.release_z * scaleZ * 0.65;
        const stumpZ = sc.projected_stump_z * scaleZ;
        const stumpY = Math.max(0.2, sc.projected_stump_y * scaleY);

        const relY = 2.38; // matches raised fingers of bowling hand

        if (isReplay) {
          // Freeze bowler at exact high-arm ball-release pose (hand overhead, delivery stride)
          bowler.root.position.set(relX, 0.14, relZ);
          bowler.root.rotation.y = -Math.PI * 0.5;
          animateRig(bowler, "idle", 0);
          bowler.bodyGroup.rotation.set(0.12, 0, 0);
          bowler.rightArm.rotation.set(-2.95, 0, 0); // arm raised straight overhead
          bowler.leftArm.rotation.set(-0.65, 0, 0);
          bowler.leftLeg.rotation.set(-0.45, 0, 0);
          bowler.rightLeg.rotation.set(0.45, 0, 0);
          animateRig(keeper, "keeper_catch_stand", 0);
        } else if (sim.phase === "ready") {
          bowler.root.position.set(17.5, 0.14, relZ);
          bowler.root.rotation.y = -Math.PI * 0.5;
          animateRig(bowler, "idle", elapsed);
          animateRig(keeper, "keeper_catch_stand", elapsed);
        } else {
          // Bowler run-up -> single bowl release -> idle (NEVER spins arm endlessly!)
          const runP = Math.min(1, t / 0.38);
          bowler.root.position.set(THREE.MathUtils.lerp(17.5, relX, runP), 0.14, relZ);
          bowler.root.rotation.y = -Math.PI * 0.5;
          const bowlerPose: RigPose = t < 0.34 ? "run" : t < 0.50 ? "bowl" : "idle";
          animateRig(bowler, bowlerPose, elapsed);
          animateRig(keeper, "keeper_catch_stand", elapsed);
        }
        animateRig(nonStriker, "idle", elapsed);
        animateRig(umpireMain, "idle", elapsed);

        // Batter plays a straight defensive stride (never steps off the leg stump!)
        const batterPose: RigPose =
          t > 0.56 && sc.shot_offered ? "forward_defense" : "idle";
        animateRig(batter, batterPose, elapsed, t > 0.56 ? Math.min(1, (t - 0.56) / 0.3) : 0);

        // Helper: continuous path (turns ONLY at pitch bounce, passes EXACTLY through (impX, impY, impZ) at u=0.75!)
        const samplePathPoint = (u: number): THREE.Vector3 => {
          const swingCurve =
            sc.delivery_type === "outswinger"
              ? 0.24 * handSign
              : sc.delivery_type === "inswinger"
                ? -0.24 * handSign
                : 0;
          if (sc.full_toss) {
            if (u <= 0.75) {
              const s = u / 0.75;
              return new THREE.Vector3(
                THREE.MathUtils.lerp(relX, impX, s),
                THREE.MathUtils.lerp(relY, impY, s),
                THREE.MathUtils.lerp(relZ, impZ, s) + Math.sin(s * Math.PI) * swingCurve
              );
            }
            const s = (u - 0.75) / 0.25;
            return new THREE.Vector3(
              THREE.MathUtils.lerp(impX, -10.5, s),
              THREE.MathUtils.lerp(impY, stumpY, s),
              THREE.MathUtils.lerp(impZ, stumpZ, s)
            );
          }

          if (u <= 0.45) {
            const s = u / 0.45;
            return new THREE.Vector3(
              THREE.MathUtils.lerp(relX, bounceX, s),
              THREE.MathUtils.lerp(relY, 0.22, s * s),
              THREE.MathUtils.lerp(relZ, bounceZ, s) + Math.sin(s * Math.PI) * swingCurve
            );
          }
          if (u <= 0.75) {
            const s = (u - 0.45) / 0.30;
            return new THREE.Vector3(
              THREE.MathUtils.lerp(bounceX, impX, s),
              THREE.MathUtils.lerp(0.22, impY, s),
              THREE.MathUtils.lerp(bounceZ, impZ, s)
            );
          }
          const s = (u - 0.75) / 0.25;
          return new THREE.Vector3(
            THREE.MathUtils.lerp(impX, -10.5, s),
            THREE.MathUtils.lerp(impY, stumpY, s),
            THREE.MathUtils.lerp(impZ, stumpZ, s)
          );
        };

        if (!isReplay) {
          if (t < 0.35) {
            ballMesh.visible = false;
          } else if (t <= 0.78) {
            ballMesh.visible = true;
            const liveU = ((t - 0.35) / (0.78 - 0.35)) * 0.75;
            ballMesh.position.copy(samplePathPoint(liveU));
          } else {
            ballMesh.visible = true;
            const dropU = Math.min(1, (t - 0.78) / 0.22);
            const dropX = impX + dropU * 0.85;
            const dropY = Math.max(0.22, impY * (1 - dropU * dropU) + 0.22 * dropU);
            const dropZ = impZ + handSign * 0.55 * dropU;
            ballMesh.position.set(dropX, dropY, dropZ);
          }
          camera.position.set(17.2, 4.4, 0.55);
          camera.lookAt(-8.5, 0.75, 0);
        } else {
          // HAWK-EYE REPLAY (Batsman hidden): thick red pre-impact tube + blue projected tube
          trackGroup.visible = true;
          const traceProgress = sim.replayStep === 0 ? Math.min(1, t * 1.15) : 1.0;

          // Determine if missing stumps so blue tube visibly passes past/beside/over the wickets
          const hitsWicket3D = Math.abs(stumpZ) <= 0.41 && stumpY <= 1.18;
          const pastFactor = hitsWicket3D ? 1.0 : 2.1;
          const endX = impX + (-10.5 - impX) * pastFactor;
          const endY = Math.max(0.18, impY + (stumpY - impY) * pastFactor);
          const endZ = impZ + (stumpZ - impZ) * pastFactor;

          if (redTubeMesh) {
            trackGroup.remove(redTubeMesh);
            redTubeMesh.geometry.dispose();
            redTubeMesh = null;
          }
          const maxPreU = Math.min(0.75, traceProgress);
          if (maxPreU >= 0.02) {
            const prePts: THREE.Vector3[] = [];
            const preSteps = Math.max(2, Math.floor((maxPreU / 0.75) * 24));
            for (let i = 0; i <= preSteps; i++) {
              prePts.push(samplePathPoint((i / preSteps) * maxPreU));
            }
            if (!sc.full_toss && maxPreU > 0.45) {
              // Ensure exact pitch bounce vertex is included
              prePts.push(samplePathPoint(0.45));
              prePts.sort((a, b) => b.x - a.x);
            }
            redTubeMesh = new THREE.Mesh(
              new THREE.TubeGeometry(new THREE.CatmullRomCurve3(prePts), 24, 0.065, 8, false),
              redTubeMat
            );
            trackGroup.add(redTubeMesh);
            ballMesh.position.copy(prePts[prePts.length - 1]);
          } else {
            ballMesh.position.copy(samplePathPoint(0));
          }

          if (blueTubeMesh) {
            trackGroup.remove(blueTubeMesh);
            blueTubeMesh.geometry.dispose();
            blueTubeMesh = null;
          }
          if (traceProgress > 0.75) {
            const postP = (traceProgress - 0.75) / 0.25;
            const postPts = [
              new THREE.Vector3(impX, impY, impZ),
              new THREE.Vector3(
                THREE.MathUtils.lerp(impX, endX, postP),
                THREE.MathUtils.lerp(impY, endY, postP),
                THREE.MathUtils.lerp(impZ, endZ, postP)
              ),
            ];
            blueTubeMesh = new THREE.Mesh(
              new THREE.TubeGeometry(new THREE.CatmullRomCurve3(postPts), 8, 0.065, 8, false),
              blueTubeMat
            );
            trackGroup.add(blueTubeMesh);
            ballMesh.position.copy(postPts[1]);
          }
          ballMesh.visible = true;

          pitchMarker.visible = !sc.full_toss && traceProgress >= 0.45;
          pitchMarker.position.set(bounceX, 0.16, bounceZ);
          impactMarker.visible = traceProgress >= 0.75;
          impactMarker.position.set(impX, impY, impZ);

          if (sim.replayStep === 0) {
            // 1. Hawk-Eye front view
            camera.position.set(4.5, 2.75, 0.0);
            camera.lookAt(-10.5, 0.65, 0.0);
          } else if (sim.replayStep === 1) {
            // 2. Zoomed-out lowered side-angle view (aimed slightly below pitch so pitch sits cleanly above bottom HUD bar)
            camera.position.set(0.0, 4.4, -21.0);
            camera.lookAt(-1.5, 0.0, 0.0);
          } else {
            // 3. Top-down overhead view with explicit up vector (zero gimbal lock, clear of bottom HUD)
            camera.up.set(0, 0, -1);
            camera.position.set(-1.5, 22.0, 1.5);
            camera.lookAt(-1.5, 0.2, 1.5);
          }
        }
      } else {
        // RUN OUT MODE
        batter.root.visible = true;
        batter.root.scale.set(1, 1, 1);
        nonStriker.root.visible = false;
        umpireMain.root.visible = false;
        ringFielders.forEach((f) => {
          f.root.visible = false;
        });

        const isLivePhase = sim.phase === "live" || sim.phase === "decide";
        const t =
          sim.phase === "ready"
            ? 0
            : sim.phase === "decide"
              ? 1.0
              : sim.animT;
        const isKeeperEnd = sc.end === "keeper";
        const creaseX = isKeeperEnd ? -8.8 : 8.8;
        const stumpsX = isKeeperEnd ? -10.5 : 10.5;
        const dirSign = isKeeperEnd ? -1 : 1; // direction batter runs toward safety

        bowler.root.visible = !isKeeperEnd;
        keeper.root.visible = isKeeperEnd;
        fielder.root.visible = true;

        const isFrozen = sim.phase === "replay" && sim.replayStep >= 1;
        const animClock = isFrozen ? t * 2.8 : elapsed;

        // Target bat-tip & foot positions at freeze_t (1m -> 2.4 units, accounting for ±0.08 white crease half-width)
        const scaleCrease = 2.4;
        const isBackFootSafe = sc.foot_y === 0 && sc.foot_x > 0 && sc.bat_y > 0.05;
        const isDiveOrSlide = !isBackFootSafe; // use forward-kinematic dive/slide/lunge for all bat-decided cases!
        const reachOffset = isDiveOrSlide ? 3.226 : -0.32; // bat tip at +3.226, or back foot at -0.32

        const edgeOffset =
          sc.bat_x > 0.005 ? 0.14 : sc.bat_x < -0.005 ? -0.12 : 0.0;
        const targetTipX = isBackFootSafe
          ? creaseX + dirSign * (0.14 + sc.foot_x * scaleCrease)
          : creaseX + dirSign * (edgeOffset + sc.bat_x * scaleCrease);
        const targetRootX = targetTipX - dirSign * reachOffset;
        const startRootX = creaseX - dirSign * 6.2;

        const prog = Math.min(1, t / Math.max(0.1, sc.freeze_t));
        const postU =
          isLivePhase && t > sc.freeze_t
            ? THREE.MathUtils.clamp((t - sc.freeze_t) / Math.max(0.05, 1.0 - sc.freeze_t), 0, 1)
            : 0;
        // Slide all the way PAST the stumps (stumpsX + dirSign * 2.3) so batter finishes & stands AFTER the wickets
        const finalPastWicketsX = stumpsX + dirSign * 2.3;
        const slideSpan = finalPastWicketsX - targetRootX;
        const slideU = Math.min(1, postU / 0.55);
        const extraRunDist = isLivePhase
          ? slideSpan * (1 - Math.pow(1 - slideU, 2))
          : 0;
        const currX = THREE.MathUtils.lerp(startRootX, targetRootX, prog) + extraRunDist;

        // Compute realistic height (including grounded_then_bounced touching ground first!)
        let batLiftY = sc.bat_y * 1.9;
        if (
          sc.first_grounded_behind_t !== null &&
          sc.bat_y > 0.02 &&
          t < sc.freeze_t
        ) {
          const bounceSpan = Math.max(0.05, sc.freeze_t - sc.first_grounded_behind_t);
          const bU = THREE.MathUtils.clamp((t - sc.first_grounded_behind_t) / bounceSpan, 0, 1);
          batLiftY = sc.bat_y * 1.9 * bU;
        } else if (isLivePhase && postU > 0) {
          batLiftY = batLiftY * (1 - Math.min(1, postU / 0.25));
        }

        batter.root.position.set(currX, 0.14, 0.22);
        batter.root.rotation.y = isKeeperEnd ? -Math.PI * 0.5 : Math.PI * 0.5;

        if (isDiveOrSlide && postU > 0.55) {
          // Live play recovery: batter gets back up on his feet AFTER sliding past the wickets
          const standU = THREE.MathUtils.smoothstep(postU, 0.55, 1.0);
          batter.bodyGroup.rotation.set(THREE.MathUtils.lerp(1.42, 0.0, standU), 0, 0);
          batter.bodyGroup.position.set(0, THREE.MathUtils.lerp(-0.72, 0.0, standU), 0);
          batter.head.rotation.set(THREE.MathUtils.lerp(-0.55, 0.0, standU), 0, 0);
          batter.leftArm.rotation.set(THREE.MathUtils.lerp(-2.65, -0.15, standU), 0, 0);
          batter.rightArm.rotation.set(THREE.MathUtils.lerp(-2.65, -0.15, standU), 0, 0);
          batter.leftLeg.rotation.set(THREE.MathUtils.lerp(0.55, 0.0, standU), 0, 0);
          batter.rightLeg.rotation.set(THREE.MathUtils.lerp(0.25, 0.0, standU), 0, 0);
          if (batter.batPivot) {
            batter.batPivot.rotation.set(THREE.MathUtils.lerp(-0.7112, -0.25, standU), 0, 0);
          }
        } else if (isDiveOrSlide && postU > 0) {
          // High-speed slide past the crease/wickets onto the turf
          const settleU = Math.min(1, postU / 0.35);
          batter.bodyGroup.rotation.set(THREE.MathUtils.lerp(1.15, 1.42, settleU), 0, 0);
          batter.bodyGroup.position.set(
            0,
            THREE.MathUtils.lerp(-0.634 + batLiftY, -0.72, settleU),
            0
          );
          batter.head.rotation.set(-0.55, 0, 0);
          batter.leftArm.rotation.set(-2.65, 0, 0);
          batter.rightArm.rotation.set(-2.65, 0, 0);
          batter.leftLeg.rotation.set(0.55, 0, 0);
          batter.rightLeg.rotation.set(0.25, 0, 0);
          if (batter.batPivot) {
            batter.batPivot.rotation.set(-0.7112, 0, 0);
          }
        } else if (isDiveOrSlide && t > 0.28) {
          const diveMix = Math.min(1, (t - 0.28) / 0.22);
          batter.bodyGroup.rotation.set(diveMix * 1.15, 0, 0);
          batter.bodyGroup.position.set(0, -0.634 * diveMix + batLiftY * diveMix, 0);
          batter.head.rotation.set(-0.55 * diveMix, 0, 0);
          batter.leftArm.rotation.set(-2.65 * diveMix, 0, 0);
          batter.rightArm.rotation.set(-2.65 * diveMix, 0, 0);
          batter.leftLeg.rotation.set(0.55 * diveMix, 0, 0);
          batter.rightLeg.rotation.set(0.25 * diveMix, 0, 0);
          if (batter.batPivot) {
            batter.batPivot.rotation.set(-0.7112 * diveMix, 0, 0);
          }
        } else if (isBackFootSafe && postU > 0.75) {
          animateRig(batter, "idle", animClock);
        } else if (isBackFootSafe && t > 0.35 && (!isLivePhase || t <= sc.freeze_t)) {
          // Stride pose with back foot planted firmly behind crease and bat held up in the air
          batter.bodyGroup.rotation.set(0.15, 0, 0);
          batter.bodyGroup.position.set(0, -0.04, 0);
          batter.head.rotation.set(0, 0, 0);
          batter.leftLeg.rotation.set(-0.45, 0, 0);
          batter.rightLeg.rotation.set(0.42, 0, 0);
          batter.leftArm.rotation.set(-0.4, 0, 0);
          batter.rightArm.rotation.set(-0.95, 0, 0);
          if (batter.batPivot) {
            batter.batPivot.rotation.set(-0.55, 0, 0);
          }
        } else {
          animateRig(batter, "run", animClock);
        }

        // Keeper / Bowler ALWAYS behind the wickets (frozen when isFrozen)
        const breaker = isKeeperEnd ? keeper : bowler;
        breaker.root.position.set(stumpsX + dirSign * 1.35, 0.14, 0.18);
        breaker.root.rotation.y = isKeeperEnd ? Math.PI * 0.5 : -Math.PI * 0.5;
        animateRig(breaker, "keeper_catch_stand", animClock);

        // Fielder throwing from outfield angle
        const angRad = THREE.MathUtils.degToRad(sc.throw_angle_deg);
        const fX = stumpsX + Math.cos(angRad) * 16;
        const fZ = Math.sin(angRad) * 16;
        fielder.root.position.set(fX, 0.14, fZ);
        fielder.root.lookAt(stumpsX, 0.14, 0);
        animateRig(fielder, "idle", animClock);

        // Ball thrown into stumps at t == stump_hit_t, then deflects aside onto the turf during live play
        ballMesh.visible = t > 0.02;
        if (t <= sc.stump_hit_t) {
          const ballP = Math.min(1, t / Math.max(0.1, sc.stump_hit_t));
          ballMesh.position.set(
            THREE.MathUtils.lerp(fX, stumpsX, ballP),
            THREE.MathUtils.lerp(1.5, 0.72, ballP) + Math.sin(ballP * Math.PI) * 1.0,
            THREE.MathUtils.lerp(fZ, 0, ballP)
          );
        } else {
          const deflectU = Math.min(1, (t - sc.stump_hit_t) / Math.max(0.08, 1 - sc.stump_hit_t));
          const sideSign = sc.throw_angle_deg >= 0 ? -1 : 1;
          ballMesh.position.set(
            stumpsX + dirSign * 0.75 * deflectU,
            Math.max(0.18, 0.72 - 0.54 * deflectU * deflectU),
            sideSign * 0.95 * deflectU
          );
        }

        // Zing bails turn RED at stump_hit_t and POP OFF at bail_removed_t (starts at 0.35 so freeze_t shows bails visibly airborne!)
        const zingEnd = isKeeperEnd ? "left" : "right";
        const bailsLit = t >= sc.stump_hit_t;
        const bailsPopped = t >= sc.bail_removed_t;
        const popU = bailsPopped
          ? Math.min(1, 0.35 + (t - sc.bail_removed_t) / 0.12)
          : 0;
        stadium.setZingBails(zingEnd, bailsLit, bailsPopped, popU);

        // Camera: Square-leg side-on -> Slow-mo -> Tight Crease Line Zoom
        if (sim.phase === "replay" && sim.replayStep >= 2) {
          // Tight Crease Line Zoom showing bat tip / foot vs white crease line + red bails
          camera.position.set(creaseX, 1.15, -4.4);
          camera.lookAt(creaseX, 0.30, 0);
        } else if (sim.phase === "replay") {
          // Side-on slow-mo & freeze frame
          camera.position.set(creaseX, 1.85, -10.5);
          camera.lookAt(creaseX, 0.55, 0);
        } else {
          // Live Square-leg umpire view
          camera.position.set(creaseX, 2.35, -16.5);
          camera.lookAt(creaseX, 0.75, 0);
        }
      }

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      resetStumpsRef.current = null;
      redTubeMat.dispose();
      blueTubeMat.dispose();
      textures.dispose();
      const disposeMat = (m: THREE.Material) => {
        const mapMat = m as THREE.Material & { map?: THREE.Texture | null };
        mapMat.map?.dispose();
        m.dispose();
      };
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
          if ("geometry" in obj && obj.geometry) obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach(disposeMat);
          else if (obj.material) disposeMat(obj.material);
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeSteps = scenarioMode === "lbw" ? LBW_REPLAY_STEPS : RUNOUT_REPLAY_STEPS;

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-black select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Third Umpire Craft"
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top HUD Bar */}
      <div className="safe-pad-top safe-pad-x pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-2.5 sm:p-3.5">
        <div className="pointer-events-auto flex min-w-0 flex-1 flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="min-w-0 max-w-full truncate border-4 border-[#5b3d1e] bg-[#f4edd8]/95 px-2.5 py-1.5 font-pixel text-[7.5px] text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_4px_0_#3e2412] sm:px-3 sm:text-[8px]">
            ACT LIKE UMPIRE · {playerName ? `Playing as ${playerName}` : "GUEST"}
          </div>
          {mode === "combined" ? (
            <div className="border-4 border-[#5b3d1e] bg-[#2a1b0e]/95 px-2 py-1 font-pixel text-[7px] text-[#facc15] shadow-[0_4px_0_#140c06] sm:px-2.5 sm:text-[7.5px]">
              6 BALLS · 3 LBW + 3 RUN OUT
            </div>
          ) : (
            <div className="flex border-4 border-[#5b3d1e] bg-[#f4edd8]/95 shadow-[0_4px_0_#3e2412]">
              <button
                type="button"
                onClick={() => {
                  setMode("lbw");
                  void fetchRound("lbw", playerName);
                }}
                className={`min-h-[38px] px-2.5 py-1 font-pixel text-[8px] ${
                  mode === "lbw" ? "bg-[#f26522] text-white" : "text-[#3e2412]"
                }`}
              >
                LBW
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("runout");
                  void fetchRound("runout", playerName);
                }}
                className={`min-h-[38px] px-2.5 py-1 font-pixel text-[8px] ${
                  mode === "runout" ? "bg-[#f26522] text-white" : "text-[#3e2412]"
                }`}
              >
                RUN OUT
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto min-h-[38px] shrink-0 border-4 border-[#5b3d1e] bg-[#f26522] px-3 py-1.5 font-pixel text-[8px] text-white shadow-[inset_2px_2px_0_#fdba74,0_4px_0_#3e2412] hover:bg-[#ff7433]"
        >
          ← Back
        </button>
      </div>

      {/* Ready Pre-Bowl Banner + BOWL Button */}
      {phase === "ready" && currentScenario && (
        <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-40 w-[92vw] max-w-md -translate-x-1/2 border-4 border-[#5b3d1e] bg-[#f4edd8]/95 p-2.5 text-center text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_6px_0_#3e2412] sm:bottom-6 sm:p-4">
          <div className="font-pixel text-[8px] text-[#c2410c] sm:text-[9px]">
            BALL {roundIdx + 1} / {scenarios.length || 6} ·{" "}
            {scenarioMode === "lbw" ? "LBW APPEAL" : "RUN OUT APPEAL"} ·{" "}
            {"★".repeat(currentScenario.difficulty)}
          </div>
          {scenarioMode === "lbw" ? (
            <div className="mt-1.5 border-2 border-[#7f1d1d] bg-[#dc2626] px-2 py-1 font-pixel text-[7.5px] text-white sm:mt-2 sm:px-2.5 sm:py-1.5 sm:text-[8px]">
              BAT IS NOT INVOLVED — PAD-ONLY LBW (ALL CASES)
            </div>
          ) : (
            <div className="mt-1.5 border-2 border-[#5b3d1e] bg-[#fbf6e8] px-2 py-1 font-pixel text-[7.5px] text-[#3e2412] sm:mt-2 sm:px-2.5 sm:py-1.5 sm:text-[8px]">
              SQUARE-LEG RUN OUT CALL
            </div>
          )}
          <button
            type="button"
            onClick={() => {
              simRef.current.animT = 0;
              simRef.current.stumpsScattered = false;
              setPhase("live");
            }}
            className="mt-2 w-full border-4 border-[#5b3d1e] bg-[#f26522] py-2 font-pixel text-xs text-white shadow-[0_4px_0_#3e2412] hover:bg-[#ff7433] active:translate-y-0.5 sm:mt-3 sm:py-2.5"
          >
            {scenarioMode === "lbw" ? "BOWL" : "PLAY"}
          </button>
        </div>
      )}

      {/* Live Scenario Indicator */}
      {(phase === "live" || phase === "decide") && currentScenario && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-30 w-[90vw] max-w-md -translate-x-1/2 border-4 border-[#5b3d1e] bg-[#2a1b0e]/90 px-3 py-1 text-center text-[#facc15] shadow-[0_4px_0_#140c06] sm:top-16 sm:px-4 sm:py-1.5">
          <div className="font-pixel text-[8px] sm:text-[9px]">
            BALL {roundIdx + 1} / {scenarios.length || 6} ·{" "}
            {scenarioMode === "lbw" ? "LBW" : "RUN OUT"} ·{" "}
            {"★".repeat(currentScenario.difficulty)}
          </div>
          <div className="mt-0.5 font-mono text-[10px] text-[#f4edd8] sm:text-[11px]">
            {phase === "live" ? "WATCH LIVE — ONE PLAY ONLY" : "MAKE YOUR CALL!"}
          </div>
        </div>
      )}

      {/* 10s Decision Overlay */}
      {phase === "decide" && (
        <div className="pointer-events-auto fixed bottom-2.5 left-1/2 z-40 w-[92vw] max-w-md -translate-x-1/2 border-4 border-[#5b3d1e] bg-[#f4edd8]/95 p-2.5 text-center text-[#2b1d0e] shadow-[inset_2px_2px_0_#fffdf5,0_6px_0_#3e2412] sm:bottom-6 sm:p-4">
          <div className="font-pixel text-[9px] text-[#c2410c]">
            TIME LEFT: {(timerMs / 1000).toFixed(1)}s
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden border-2 border-[#5b3d1e] bg-[#2a1b0e]">
            <div
              className="h-full bg-[#f26522] transition-all duration-75"
              style={{ width: `${(timerMs / 10000) * 100}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitDecision("OUT")}
              className="border-4 border-[#7f1d1d] bg-[#dc2626] py-3 font-pixel text-xs text-white shadow-[0_4px_0_#450a0a] hover:bg-[#ef4444] disabled:opacity-60"
            >
              OUT ☝
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void submitDecision("NOT OUT")}
              className="border-4 border-[#14532d] bg-[#16a34a] py-3 font-pixel text-xs text-white shadow-[0_4px_0_#052e16] hover:bg-[#22c55e] disabled:opacity-60"
            >
              NOT OUT
            </button>
          </div>
        </div>
      )}

      {/* LBW Hawk-Eye Compact Bottom Bar (never overlaps the pitch in Side-Angle or Top-Down views) */}
      {phase === "replay" && scenarioMode === "lbw" && checkResult && currentScenario && (
        <div className="pointer-events-auto fixed bottom-1.5 left-1/2 z-40 max-h-[42dvh] w-[96vw] max-w-4xl -translate-x-1/2 overflow-y-auto border-4 border-[#1e293b] bg-[#0f172a] px-2.5 py-1.5 text-white shadow-[0_6px_0_#020617] sm:bottom-2.5 sm:px-3 sm:py-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-1">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span
                className={`shrink-0 px-1.5 py-0.5 font-pixel text-[7px] ${
                  checkResult.correct ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.correct ? `CORRECT +${checkResult.points_earned}` : "WRONG (0)"}
              </span>
              <span className="truncate font-mono text-[10px] font-bold text-amber-300 sm:text-[11px]">
                {activeSteps[replayStep]?.label}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {replayStep < activeSteps.length - 1 && (
                <button
                  type="button"
                  onClick={() => setReplayStep(activeSteps.length - 1)}
                  className="min-h-[34px] border-2 border-slate-500 bg-slate-800 px-2.5 py-1 font-pixel text-[7px] text-slate-200"
                >
                  Skip
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleNextScenario()}
                className="min-h-[34px] border-2 border-[#fdba74] bg-[#f26522] px-3 py-1 font-pixel text-[8px] text-white hover:bg-[#ff7433]"
              >
                {roundIdx + 1 < scenarios.length ? "Next →" : "Finish"}
              </button>
            </div>
          </div>

          <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">BAT</div>
              <div className="flex-1 bg-[#dc2626] px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white">
                NO (PAD)
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">DELIVERY</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.no_ball ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.no_ball ? "NO BALL" : "FAIR"}
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">PITCHING</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.pitch_label === "OUTSIDE LEG" ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.pitch_label || "IN-LINE"}
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">IMPACT</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.impact_label === "OUTSIDE LEG" ||
                  checkResult.impact_label === "OUTSIDE OFF (SHOT)"
                    ? "bg-[#16a34a]"
                    : "bg-[#dc2626]"
                }`}
              >
                {checkResult.impact_label || "IN-LINE"}
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">WICKETS</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.wickets_label === "HITTING" ? "bg-[#dc2626]" : "bg-[#16a34a]"
                }`}
              >
                {checkResult.wickets_label || "HITTING"}
              </div>
            </div>
            <div
              className={`flex flex-col border px-1.5 py-0.5 ${
                checkResult.verdict === "OUT"
                  ? "border-red-400 bg-[#991b1b]"
                  : "border-emerald-400 bg-[#166534]"
              }`}
            >
              <div className="font-pixel text-[6px] text-white">DECISION</div>
              <div className="flex-1 font-mono text-[10px] font-extrabold text-white">
                {checkResult.verdict}
              </div>
            </div>
          </div>

          <div className="mt-1 truncate font-mono text-[9.5px] text-slate-200 lg:whitespace-normal">
            {checkResult.deciding_rule}: {checkResult.explanation}
          </div>
        </div>
      )}

      {/* Run-Out 3rd Umpire Justification Bar */}
      {phase === "replay" && scenarioMode === "runout" && checkResult && currentScenario && (
        <div className="pointer-events-auto fixed bottom-1.5 left-1/2 z-40 max-h-[42dvh] w-[96vw] max-w-4xl -translate-x-1/2 overflow-y-auto border-4 border-[#1e293b] bg-[#0f172a] px-2.5 py-1.5 text-white shadow-[0_6px_0_#020617] sm:bottom-2.5 sm:px-3 sm:py-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-700 pb-1">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <span
                className={`shrink-0 px-1.5 py-0.5 font-pixel text-[7px] ${
                  checkResult.correct ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.correct ? `CORRECT +${checkResult.points_earned}` : "WRONG (0)"}
              </span>
              <span className="truncate font-mono text-[10px] font-bold text-amber-300 sm:text-[11px]">
                {activeSteps[replayStep]?.label}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {replayStep < activeSteps.length - 1 && (
                <button
                  type="button"
                  onClick={() => setReplayStep(activeSteps.length - 1)}
                  className="min-h-[34px] border-2 border-slate-500 bg-slate-800 px-2.5 py-1 font-pixel text-[7px] text-slate-200"
                >
                  Skip
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleNextScenario()}
                className="min-h-[34px] border-2 border-[#fdba74] bg-[#f26522] px-3 py-1 font-pixel text-[8px] text-white hover:bg-[#ff7433]"
              >
                {roundIdx + 1 < scenarios.length ? "Next →" : "Finish"}
              </button>
            </div>
          </div>

          <div className="mt-1.5 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">BAT GROUNDED</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.bat_grounded_safe ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.bat_grounded_label || "NO (IN AIR)"}
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">FOOT GROUNDED</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.foot_grounded_safe ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.foot_grounded_label || "NO (IN AIR)"}
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">CREASE LINE</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.crease_safe ? "bg-[#16a34a]" : "bg-[#dc2626]"
                }`}
              >
                {checkResult.crease_label || "SHORT OF LINE"}
              </div>
            </div>
            <div className="flex flex-col border border-slate-700 bg-[#1e293b]">
              <div className="bg-[#0284c7] px-1.5 py-0.5 font-pixel text-[6px] text-white">WICKET</div>
              <div
                className={`flex-1 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white ${
                  checkResult.wicket_broken_out ? "bg-[#dc2626]" : "bg-[#16a34a]"
                }`}
              >
                {checkResult.wicket_label || "BAIL REMOVED"}
              </div>
            </div>
            <div
              className={`col-span-2 flex flex-col border px-1.5 py-0.5 sm:col-span-1 ${
                checkResult.verdict === "OUT"
                  ? "border-red-400 bg-[#991b1b]"
                  : "border-emerald-400 bg-[#166534]"
              }`}
            >
              <div className="font-pixel text-[6px] text-white">DECISION</div>
              <div className="flex-1 font-mono text-[10px] font-extrabold text-white">
                {checkResult.verdict}
              </div>
            </div>
          </div>

          <div className="mt-1 truncate font-mono text-[9.5px] text-slate-200 lg:whitespace-normal">
            {checkResult.deciding_rule}: {checkResult.explanation}
          </div>
        </div>
      )}

      {/* Nickname Prompt (first-time players) */}
      {phase === "need_name" && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 sm:items-center sm:p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = nameInput.trim().slice(0, 24);
              if (!trimmed || !/[A-Za-z0-9]/.test(trimmed)) return;
              onSetPlayerName(trimmed);
              void fetchRound(mode, trimmed);
            }}
            className="my-auto max-h-[calc(100dvh-1.5rem)] w-full max-w-sm overflow-y-auto border-4 border-[#5b3d1e] bg-[#f4edd8] p-4 text-center text-[#2b1d0e] shadow-[0_8px_0_#3e2412] sm:p-5"
          >
            <div className="mx-auto inline-block border-2 border-[#9a3412] bg-[#f26522] px-3 py-1 font-pixel text-[9px] text-white">
              THIRD UMPIRE CRAFT
            </div>
            <p className="mt-3 font-mono text-xs font-bold text-[#6b4226]">
              Enter your Twitter / X name (shared across all games & Global Top 10):
            </p>
            <input
              type="text"
              maxLength={24}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. @Manoj_SRH"
              autoFocus
              className="mt-3 w-full border-[3px] border-[#5b3d1e] bg-[#fffdf5] px-3 py-2 font-mono text-base font-bold outline-none focus:border-[#f26522] sm:text-sm"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="submit"
                disabled={!nameInput.trim() || !/[A-Za-z0-9]/.test(nameInput)}
                className="flex-1 border-4 border-[#5b3d1e] bg-[#f26522] py-2 font-pixel text-[9px] text-white shadow-[0_3px_0_#3e2412]"
              >
                ENTER BOX
              </button>
              <button
                type="button"
                onClick={onClose}
                className="border-4 border-[#5b3d1e] bg-[#e5d9b8] px-3 py-2 font-pixel text-[9px]"
              >
                Exit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Round Summary + Global Top 10 (pinned footer so Next 6 Balls / Exit are always reachable) */}
      {phase === "summary" && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2.5 sm:p-3">
          <div className="flex max-h-[calc(100dvh-1.25rem)] w-full max-w-md flex-col border-4 border-[#5b3d1e] bg-[#f4edd8] p-3 text-center text-[#2b1d0e] shadow-[0_8px_0_#3e2412] sm:p-4">
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              <div className="mx-auto inline-block border-2 border-[#9a3412] bg-[#f26522] px-3 py-1 font-pixel text-[9px] text-white">
                {mode === "combined" ? "ACT LIKE UMPIRE (6 BALLS)" : mode === "lbw" ? "LBW" : "RUN OUT"} SCORECARD
              </div>

              {summary ? (
                <>
                  <div className="mt-2 font-mono text-3xl font-extrabold">
                    {summary.total_points} / {summary.max_points} PTS
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold text-[#6b4226]">
                    {summary.correct_count}/{scenarios.length || (mode === "combined" ? 6 : 3)} Correct ·{" "}
                    {(summary.total_time_ms / 1000).toFixed(2)}s
                  </div>
                  {(() => {
                    const total = scenarios.length || (mode === "combined" ? 6 : 3);
                    if (summary.correct_count >= total - 1) {
                      return (
                        <div className="mt-2 border-2 border-[#14532d] bg-[#16a34a] px-3 py-1.5 font-pixel text-[8px] leading-relaxed text-white shadow-[0_3px_0_#052e16]">
                          &ldquo;Clean &amp; unbiased! You rejected the contract from MI management.&rdquo;
                        </div>
                      );
                    }
                    if (summary.correct_count <= 2) {
                      return (
                        <div className="mt-2 border-2 border-[#7f1d1d] bg-[#dc2626] px-3 py-1.5 font-pixel text-[8px] leading-relaxed text-white shadow-[0_3px_0_#450a0a]">
                          &ldquo;Every call went the other way — you are definitely from MI management!&rdquo;
                        </div>
                      );
                    }
                    return null;
                  })()}
                  {summary.is_top10 && (
                    <div className="mt-2 inline-block border-2 border-[#854d0e] bg-[#facc15] px-2.5 py-0.5 font-pixel text-[8px]">
                      🏆 GLOBAL TOP 10 · RANK #{summary.rank}
                    </div>
                  )}
                </>
              ) : errorMsg ? (
                <div className="mt-4 border-2 border-red-400 bg-red-100 p-2.5 text-xs font-bold text-red-900">
                  <p>{errorMsg}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg(null);
                      void handleNextScenario();
                    }}
                    className="mt-2 border-2 border-red-700 bg-red-600 px-3 py-1 font-pixel text-[8px] text-white"
                  >
                    Retry Submit
                  </button>
                </div>
              ) : (
                <div className="mt-4 font-mono text-sm">Calculating score...</div>
              )}

              <div className="mt-2.5 border-2 border-[#5b3d1e] bg-[#fbf6e8] p-2 text-left">
                <div className="font-pixel text-[7.5px] text-[#c2410c]">
                  GLOBAL TOP 10 ({mode === "combined" ? "ACT LIKE UMPIRE" : mode.toUpperCase()})
                </div>
                <div className="mt-1.5 max-h-28 space-y-0.5 overflow-y-auto font-mono text-[11px]">
                  {leaderboard.map((entry) => (
                    <div
                      key={`${entry.rank}-${entry.player_name}`}
                      className={`flex items-center justify-between gap-2 px-1.5 py-0.5 ${
                        entry.player_name.toLowerCase() === playerName.toLowerCase()
                          ? "bg-[#f26522]/20 font-bold text-[#9a3412]"
                          : ""
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        #{entry.rank} {entry.player_name}
                      </span>
                      <span className="shrink-0">
                        {entry.best_points} pts · {(entry.best_time_ms / 1000).toFixed(1)}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-2.5 flex shrink-0 gap-2 border-t-2 border-[#5b3d1e]/20 pt-2.5">
              <button
                type="button"
                onClick={() => void fetchRound(mode, playerName)}
                className="flex-1 border-4 border-[#5b3d1e] bg-[#f26522] py-2 font-pixel text-[9px] text-white shadow-[0_3px_0_#3e2412]"
              >
                {mode === "combined" ? "Next 6 Balls" : "Next 3 Scenarios"}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="border-4 border-[#5b3d1e] bg-[#e5d9b8] px-4 py-2 font-pixel text-[9px]"
              >
                Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="pointer-events-auto fixed bottom-4 right-4 z-50 flex items-center gap-2 border-2 border-red-700 bg-red-100 px-3 py-2 font-mono text-xs text-red-900">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchRound(mode, playerName)}
            className="border border-red-700 bg-red-700 px-2 py-0.5 font-bold text-white"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
};
