import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createVoxelTextures } from "./textures";
import { buildVoxelStadium, ScoreboardState, SkyMode } from "./stadiumBuilder";
import { buildEagleBanner } from "./eagleBanner";
import { animateRig, BattingShotType, createPlayerRig, PlayerRig, RigPose } from "./playerRig";
import { evaluateLBW, type LBWResult } from "./lbwEngine";
import type { CricketFormat } from "../types/cricket";

export type { BattingShotType };
export type LbwEvaluation = LBWResult;
export type MatchEventType = "bowl" | "4" | "6" | "wicket" | "run" | "1" | "2" | "misfield" | "dot" | "wide" | "discuss";
export type WicketKind = "bowled" | "keeper_catch" | "fielder_catch" | "run_out" | "lbw";
export type BowlingActionType =
  | "yorker"
  | "bouncer"
  | "good_length"
  | "seam"
  | "outswinger"
  | "inswinger"
  | "offspin"
  | "legspin"
  | "wide";

export interface PlayEventOptions {
  wicketMode?: WicketKind;
  shot?: BattingShotType;
  bowling?: BowlingActionType;
}

export type UmpireDecisionBanner = "FOUR" | "SIX" | "OUT" | "WIDE" | "NOT OUT";

export type StadiumHotspotKind = "batsman" | "umpire_main" | "umpire_leg";
export type TutorialFocusTarget =
  | "pitch"
  | "scoreboard"
  | "analytics"
  | "guess"
  | "batsman"
  | "umpire"
  | "dugout"
  | "fan_stand";

export interface StadiumSceneHandle {
  updateScore: (state: ScoreboardState) => void;
  playEvent: (eventType: MatchEventType, options?: WicketKind | PlayEventOptions) => number;
  triggerReview: (
    side: "batting" | "bowling",
    lbwEval?: LbwEvaluation,
    onFieldOut?: boolean
  ) => number;
  resetCamera: () => void;
  focusDugout: () => void;
  focusFanStand: () => void;
  setTutorialFocus: (target: TutorialFocusTarget | null) => void;
  enterBirdsEye: () => void;
  exitBirdsEye: () => void;
  updateMatchContext: (overs: number, format: CricketFormat) => void;
}

interface StadiumScene3DProps {
  isNight?: boolean;
  skyMode?: SkyMode;
  enteredStadium: boolean;
  reducedMotion: boolean;
  overs?: number;
  format?: CricketFormat;
  vaultOpen?: boolean;
  onEnterStadium?: () => void;
  onOrbitActiveChange?: (active: boolean) => void;
  onBallHit?: () => void;
  onLbwResult?: (res: LbwEvaluation) => void;
  onUmpireDecision?: (decision: UmpireDecisionBanner) => void;
  onEventComplete?: () => void;
  onDugoutHover?: (hovered: boolean) => void;
  onDugoutScreenPos?: (pos: { x: number; y: number } | null) => void;
  onDugoutClick?: () => void;
  onFanStandHover?: (hovered: boolean) => void;
  onFanStandScreenPos?: (pos: { x: number; y: number } | null) => void;
  onFanStandClick?: () => void;
  onHotspotChange?: (hotspot: { kind: StadiumHotspotKind; x: number; y: number } | null) => void;
  onHotspotClick?: (kind: StadiumHotspotKind) => void;
}

export const StadiumScene3D = forwardRef<StadiumSceneHandle, StadiumScene3DProps>(
  (
    {
      isNight = false,
      skyMode,
      enteredStadium,
      reducedMotion,
      overs = 15.4,
      format = "ipl",
      vaultOpen = false,
      onEnterStadium,
      onOrbitActiveChange,
      onBallHit,
      onLbwResult,
      onUmpireDecision,
      onEventComplete,
      onDugoutHover,
      onDugoutScreenPos,
      onDugoutClick,
      onFanStandHover,
      onFanStandScreenPos,
      onFanStandClick,
      onHotspotChange,
      onHotspotClick,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const isNightRef = useRef(isNight);
    const skyModeRef = useRef<SkyMode>(skyMode ?? (isNight ? "night" : "day"));
    const enteredStadiumRef = useRef(enteredStadium);
    const reducedMotionRef = useRef(reducedMotion);
    const oversRef = useRef(overs);
    const formatRef = useRef<CricketFormat>(format);
    const vaultOpenRef = useRef(vaultOpen);
    const onEnterStadiumRef = useRef(onEnterStadium);
    const onOrbitActiveChangeRef = useRef(onOrbitActiveChange);
    const onBallHitRef = useRef(onBallHit);
    const onLbwResultRef = useRef(onLbwResult);
    const onUmpireDecisionRef = useRef(onUmpireDecision);
    const onEventCompleteRef = useRef(onEventComplete);
    const onDugoutHoverRef = useRef(onDugoutHover);
    const onDugoutScreenPosRef = useRef(onDugoutScreenPos);
    const onDugoutClickRef = useRef(onDugoutClick);
    const onFanStandHoverRef = useRef(onFanStandHover);
    const onFanStandScreenPosRef = useRef(onFanStandScreenPos);
    const onFanStandClickRef = useRef(onFanStandClick);
    const onHotspotChangeRef = useRef(onHotspotChange);
    const onHotspotClickRef = useRef(onHotspotClick);

    isNightRef.current = isNight;
    skyModeRef.current = skyMode ?? (isNight ? "night" : "day");
    enteredStadiumRef.current = enteredStadium;
    reducedMotionRef.current = reducedMotion;
    oversRef.current = overs;
    formatRef.current = format;
    vaultOpenRef.current = vaultOpen;
    onEnterStadiumRef.current = onEnterStadium;
    onOrbitActiveChangeRef.current = onOrbitActiveChange;
    onBallHitRef.current = onBallHit;
    onLbwResultRef.current = onLbwResult;
    onUmpireDecisionRef.current = onUmpireDecision;
    onEventCompleteRef.current = onEventComplete;
    onDugoutHoverRef.current = onDugoutHover;
    onDugoutScreenPosRef.current = onDugoutScreenPos;
    onDugoutClickRef.current = onDugoutClick;
    onFanStandHoverRef.current = onFanStandHover;
    onFanStandScreenPosRef.current = onFanStandScreenPos;
    onFanStandClickRef.current = onFanStandClick;
    onHotspotChangeRef.current = onHotspotChange;
    onHotspotClickRef.current = onHotspotClick;

    const apiRef = useRef<{
      updateScore: (s: ScoreboardState) => void;
      playEvent: (e: MatchEventType, options?: WicketKind | PlayEventOptions) => number;
      triggerReview: (
        side: "batting" | "bowling",
        lbwEval?: LbwEvaluation,
        onFieldOut?: boolean
      ) => number;
      resetCamera: () => void;
      focusDugout: () => void;
      focusFanStand: () => void;
      setTutorialFocus: (target: TutorialFocusTarget | null) => void;
      enterBirdsEye: () => void;
      exitBirdsEye: () => void;
      updateMatchContext: (overs: number, format: CricketFormat) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      updateScore: (state) => apiRef.current?.updateScore(state),
      playEvent: (eventType, options) => apiRef.current?.playEvent(eventType, options) ?? 1500,
      triggerReview: (side, lbwEval, onFieldOut) =>
        apiRef.current?.triggerReview(side, lbwEval, onFieldOut) ?? 3400,
      resetCamera: () => apiRef.current?.resetCamera(),
      focusDugout: () => apiRef.current?.focusDugout(),
      focusFanStand: () => apiRef.current?.focusFanStand(),
      setTutorialFocus: (target) => apiRef.current?.setTutorialFocus(target),
      enterBirdsEye: () => apiRef.current?.enterBirdsEye(),
      exitBirdsEye: () => apiRef.current?.exitBirdsEye(),
      updateMatchContext: (ov, fmt) => apiRef.current?.updateMatchContext(ov, fmt),
    }));

    useEffect(() => {
      apiRef.current?.updateMatchContext(overs, format);
    }, [overs, format]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const isMobile = container.clientWidth < 768;
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
      } catch {
        const fallback = document.createElement("div");
        fallback.className =
          "flex h-full w-full items-center justify-center bg-[#0b140d] p-6 text-center text-[#f4edd8]";
        fallback.innerHTML =
          '<div class="max-w-md border-4 border-[#5b3d1e] bg-[#141a15]/95 p-5 shadow-2xl"><p class="font-pixel text-xs text-[#f26522]">3D WEBGL DISABLED</p><p class="mt-2 font-mono text-xs text-slate-200">Your browser blocked WebGL (Hardware Acceleration or Brave Shields). Enable WebGL / Hardware Acceleration and refresh to view the 3D Uppal Stadium.</p></div>';
        container.appendChild(fallback);
        return () => {
          fallback.remove();
        };
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.shadowMap.enabled = !isMobile;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(
        52,
        container.clientWidth / Math.max(container.clientHeight, 1),
        0.5,
        450
      );

      const isPortraitInit = container.clientWidth < container.clientHeight;
      const broadcastPos = new THREE.Vector3(0, 21.0, 27.5);
      const broadcastTarget = new THREE.Vector3(0, 4.5, -12);
      const aerialPos = isPortraitInit
        ? new THREE.Vector3(0, 88.0, 66.0)
        : new THREE.Vector3(0, 74.0, 56.0);
      const aerialTarget = new THREE.Vector3(0, 2.0, -2.0);

      camera.position.copy(enteredStadiumRef.current ? broadcastPos : aerialPos);
      camera.lookAt(enteredStadiumRef.current ? broadcastTarget : aerialTarget);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(enteredStadiumRef.current ? broadcastTarget : aerialTarget);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.zoomSpeed = 1.25;
      controls.enablePan = false;
      controls.minPolarAngle = 0.08;
      controls.maxPolarAngle = Math.PI * 0.34; // Keep camera above the stadium rim; never show outer wall
      controls.minDistance = 22; // Both batsmen remain visible at max zoom-in
      controls.maxDistance = isPortraitInit ? 118 : 105; // Full R=48 circular stadium visible at max zoom-out
      controls.enabled = true; // Always allow 360 orbit & zoom

      let orbitIdleTimer: number | null = null;
      let firstInteractAt: number | null = null;
      const handleOrbitStart = () => {
        resettingCamera = false;
        hotspotSpotlight = null;
        if (dugoutSpotlight) {
          dugoutSpotlight = false;
          if (!dugoutHovered) onDugoutHoverRef.current?.(false);
        }
        if (firstInteractAt === null) {
          firstInteractAt = performance.now();
        }
        if (orbitIdleTimer !== null) {
          window.clearTimeout(orbitIdleTimer);
          orbitIdleTimer = null;
        }
        if (enteredStadiumRef.current) {
          onOrbitActiveChangeRef.current?.(true);
        }
      };
      const handleOrbitEnd = () => {
        if (orbitIdleTimer !== null) {
          window.clearTimeout(orbitIdleTimer);
        }
        orbitIdleTimer = window.setTimeout(() => {
          onOrbitActiveChangeRef.current?.(false);
          orbitIdleTimer = null;
        }, 450);
      };
      controls.addEventListener("start", handleOrbitStart);
      controls.addEventListener("end", handleOrbitEnd);

      // Bright Daytime & Night Lights
      const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x3b7d26, 1.15);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
      sunLight.position.set(22, 46, 26);
      sunLight.castShadow = !isMobile;
      sunLight.shadow.mapSize.set(1536, 1536);
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 120;
      const d = 60;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      scene.add(sunLight);

      // Build procedural textures & stadium
      const textures = createVoxelTextures();
      const stadium = buildVoxelStadium(textures, isMobile);
      scene.add(stadium.root);
      const eagleBanner = buildEagleBanner();
      scene.add(eagleBanner.root);

      // Build articulated Minecraft player rigs
      const batsman = createPlayerRig("batsman", textures.srhShirt);
      batsman.root.position.set(-8.6, 0.14, -0.18);
      batsman.root.rotation.y = Math.PI * 0.5; // face +X (right)

      const nonStriker = createPlayerRig("nonstriker", textures.srhShirt);
      nonStriker.root.position.set(8.8, 0.14, -1.35);
      nonStriker.root.rotation.y = -Math.PI * 0.5; // face -X (left)

      const bowler = createPlayerRig("bowler");
      bowler.root.position.set(14.5, 0.14, 0);
      bowler.root.rotation.y = -Math.PI * 0.5; // face -X (left)

      const keeper = createPlayerRig("keeper");
      keeper.root.position.set(-13.2, 0.14, 0);
      keeper.root.rotation.y = Math.PI * 0.5;

      const umpireMain = createPlayerRig("umpire");
      umpireMain.root.position.set(13.8, 0.14, -1.2);
      umpireMain.root.rotation.y = -Math.PI * 0.5;

      const umpireLeg = createPlayerRig("umpire");
      umpireLeg.root.position.set(-8, 0.08, -10);
      umpireLeg.root.rotation.y = 0;

      // 9 realistic fielding positions (+ 1 bowler + 1 keeper = 11 bowling-team players)
      // Powerplay: max 2 fielders outside 30-yard circle (r = 21.5), positioned ON THE ROPE (r ≈ 45.0)
      const POWERPLAY_COORDS: Array<[number, number]> = [
        [-15.5, 4.2],   // 0: Slip (inside)
        [-10.5, 11.2],  // 1: Gully / Point (inside)
        [-1.5, 13.5],   // 2: Cover / Captain (inside)
        [9.5, 9.5],     // 3: Mid-Off (inside)
        [9.5, -9.2],    // 4: Mid-On (inside)
        [2.0, -13.8],   // 5: Mid-Wicket (inside)
        [-9.5, -13.2],  // 6: Square Leg (inside)
        [-35.7, -27.4], // 7: Deep Fine Leg ON THE ROPE (r ≈ 45.0)
        [35.2, -28.0],  // 8: Deep Long-On ON THE ROPE (r ≈ 45.0)
      ];
      // Non-Powerplay: 4 inside 30-yard circle, 5 positioned cleanly ON THE ROPE (r ≈ 45.0)
      const NON_POWERPLAY_COORDS: Array<[number, number]> = [
        [-15.5, 4.2],   // 0: Slip / Short Third (inside)
        [-4.0, 14.5],   // 1: Point / Cover (inside)
        [10.0, 10.5],   // 2: Mid-Off / Captain (inside)
        [10.0, -10.2],  // 3: Mid-On (inside)
        [-10.5, 43.7],  // 4: Deep Cover ON THE ROPE (r ≈ 45.0)
        [33.6, 29.9],   // 5: Deep Long-Off ON THE ROPE (r ≈ 45.0)
        [8.4, -44.2],   // 6: Deep Mid-Wicket ON THE ROPE (r ≈ 45.0)
        [-35.7, -27.4], // 7: Deep Fine Leg ON THE ROPE (r ≈ 45.0)
        [35.2, -28.0],  // 8: Deep Long-On ON THE ROPE (r ≈ 45.0)
      ];

      const getFieldCoords = (ov: number, fmt: CricketFormat) => {
        const safeOv = Number.isFinite(ov) && ov >= 0 ? ov : 0;
        const ppLimit = fmt === "odi" ? 10 : 6;
        return safeOv < ppLimit ? POWERPLAY_COORDS : NON_POWERPLAY_COORDS;
      };

      const initialCoords = getFieldCoords(oversRef.current, formatRef.current);
      const fielderTargets: THREE.Vector3[] = initialCoords.map(
        ([fx, fz]) => new THREE.Vector3(fx, 0.08, fz)
      );
      const fielders: PlayerRig[] = initialCoords.map(([fx, fz]) => {
        const f = createPlayerRig("fielder");
        f.root.position.set(fx, 0.08, fz);
        f.root.lookAt(-8.6, 0.08, 0.2);
        return f;
      });

      // SRH Batting Team Dugout: 5 orange bench players + 2 support staff SIDE BY SIDE inside shelter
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

      // Bowling Team Dugout: 2 red bench players + 1 support staff SIDE BY SIDE inside shelter
      [-1.3, -0.1].forEach((localX) => {
        const p = createPlayerRig("fielder");
        p.root.position.set(localX, 0.25, 0.25);
        stadium.bowlingDugout.add(p.root);
      });
      const bowlStaff = createPlayerRig("staff");
      bowlStaff.root.position.set(1.2, 0.25, 0.25);
      stadium.bowlingDugout.add(bowlStaff.root);

      [batsman, nonStriker, bowler, keeper, umpireMain, umpireLeg, ...fielders].forEach(
        (r) => scene.add(r.root)
      );

      // Blocky red cricket ball
      const ballMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.32, 0.32),
        new THREE.MeshLambertMaterial({ map: textures.redBall })
      );
      ballMesh.castShadow = true;
      ballMesh.visible = false;
      scene.add(ballMesh);

      // Event animation state
      let activeEvent: MatchEventType | null = null;
      let eventTime = 0;
      let hitTriggered = false;
      let crowdExcitement = 0;
      let wicketCelebrate = false;
      let shakeTimer = 0;
      let isPowerplay =
        (Number.isFinite(oversRef.current) && oversRef.current >= 0 ? oversRef.current : 0) <
        (formatRef.current === "odi" ? 10 : 6);
      let powerplaySignalTimer = 0;
      let lastLbwResult: LbwEvaluation | null = null;
      let reviewActive = false;
      let reviewTime = 0;
      let reviewSide: "batting" | "bowling" = "batting";
      let reviewEval: LbwEvaluation | null = null;
      let reviewOnFieldOut = false;
      let decisionEmitted = false;
      let lbwShotOffered = true;
      let activeBowling: BowlingActionType = "good_length";
      let isSpinBowling = false;
      let bowlerStartX = 21.5;
      let runUpDuration = 1.05;
      let deliveryDuration = 0.45;
      let releaseZ = 0.1;
      let bounceX = -3.8;
      let bounceZ = 0.35;
      let batContactY = 0.95;
      let batZ = 0.35;
      let shotRad = 0;
      let sixPeakY = 13;
      let activeShotPose: BattingShotType = "cover_drive";
      let wicketKind: WicketKind = "bowled";
      let runOutStumpsBroken = false;
      let wicketBatMood: "sad" | "angry" = "sad";
      let dotKind: "block" | "play_and_miss" = "block";
      let keeperEdgeZ = 1.65;
      let ballStart = new THREE.Vector3();
      let ballEnd = new THREE.Vector3();
      let activeFielderIdx = 2;
      let chaserIdx = 2;
      const chaserPos = new THREE.Vector3();
      const returnThrowTarget = new THREE.Vector3(-12.5, 1.0, 0);
      let returnThrow = false;
      const misfieldEnd = new THREE.Vector3();
      let fielderMid = new THREE.Vector3();

      const findNearestFielder = (target: THREE.Vector3): number => {
        let bestIdx = 0;
        let bestDistSq = Infinity;
        for (let i = 0; i < fielders.length; i++) {
          const dSq = fielders[i].root.position.distanceToSquared(target);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestIdx = i;
          }
        }
        return bestIdx;
      };

      const ALL_BOWLING_ACTIONS: BowlingActionType[] = [
        "yorker",
        "bouncer",
        "good_length",
        "seam",
        "outswinger",
        "inswinger",
        "offspin",
        "legspin",
      ];

      const getShotAngleDeg = (shot: BattingShotType): number => {
        const randRange = (min: number, max: number) => min + Math.random() * (max - min);
        switch (shot) {
          case "cover_drive":
            return randRange(35, 65);
          case "straight_drive":
            return randRange(-12, 12);
          case "on_drive":
            return randRange(-42, -18);
          case "sweep":
            return randRange(-115, -75);
          case "forward_defense":
            return randRange(-15, 15);
          case "pull_shot":
            return randRange(-85, -45);
          case "square_cut":
            return randRange(75, 110);
          case "back_foot_punch":
            return randRange(15, 45);
          case "reverse_sweep":
            return randRange(80, 125);
          case "scoop":
            return 180 + randRange(-15, 15); // -165°..+165° over keeper toward -X boundary
          case "upper_cut":
            return randRange(125, 155);
          case "helicopter_shot":
            return randRange(-70, -35);
        }
      };

      const pickDefaultShot = (ev: MatchEventType, bowling: BowlingActionType): BattingShotType => {
        if (ev === "dot") {
          return dotKind === "block" ? "forward_defense" : "cover_drive";
        }
        if (ev === "6") {
          if (bowling === "yorker") return Math.random() > 0.4 ? "helicopter_shot" : "scoop";
          if (bowling === "bouncer") return Math.random() > 0.35 ? "pull_shot" : "upper_cut";
          if (bowling === "offspin" || bowling === "legspin") {
            return Math.random() > 0.5 ? "on_drive" : "sweep";
          }
          const lofted: BattingShotType[] = ["helicopter_shot", "straight_drive", "on_drive", "pull_shot"];
          return lofted[Math.floor(Math.random() * lofted.length)];
        }
        if (bowling === "bouncer") return Math.random() > 0.4 ? "pull_shot" : "upper_cut";
        if (bowling === "yorker") return Math.random() > 0.5 ? "straight_drive" : "helicopter_shot";
        if (bowling === "offspin" || bowling === "legspin") {
          return Math.random() > 0.45 ? "sweep" : "reverse_sweep";
        }
        const shots: BattingShotType[] = [
          "cover_drive",
          "straight_drive",
          "on_drive",
          "square_cut",
          "back_foot_punch",
        ];
        return shots[Math.floor(Math.random() * shots.length)];
      };

      let resettingCamera = false;
      let prevVaultOpen = Boolean(vaultOpenRef.current);
      let savedPreVaultPos: THREE.Vector3 | null = null;
      let savedPreVaultTarget: THREE.Vector3 | null = null;
      let birdsEyeTransition: {
        active: boolean;
        elapsed: number;
        duration: number;
        fromPos: THREE.Vector3;
        fromTarget: THREE.Vector3;
        toPos: THREE.Vector3;
        toTarget: THREE.Vector3;
      } | null = null;

      const startBirdsEye = () => {
        if (!prevVaultOpen) {
          savedPreVaultPos = camera.position.clone();
          savedPreVaultTarget = controls.target.clone();
        }
        prevVaultOpen = true;
        resettingCamera = false;
        const isPortrait = container.clientWidth < container.clientHeight;
        birdsEyeTransition = {
          active: true,
          elapsed: 0,
          duration: 0.9,
          fromPos: camera.position.clone(),
          fromTarget: controls.target.clone(),
          toPos: isPortrait ? new THREE.Vector3(0, 86, 42) : new THREE.Vector3(0, 74, 34),
          toTarget: new THREE.Vector3(0, 2, 0),
        };
      };

      const stopBirdsEye = () => {
        prevVaultOpen = false;
        resettingCamera = false;
        const fallbackPos = enteredStadiumRef.current ? broadcastPos : aerialPos;
        const fallbackTarget = enteredStadiumRef.current ? broadcastTarget : aerialTarget;
        birdsEyeTransition = {
          active: true,
          elapsed: 0,
          duration: 0.9,
          fromPos: camera.position.clone(),
          fromTarget: controls.target.clone(),
          toPos: (savedPreVaultPos ?? fallbackPos).clone(),
          toTarget: (savedPreVaultTarget ?? fallbackTarget).clone(),
        };
      };

      // Character hotspot glow helpers (batsman, main umpire, leg umpire)
      const hotspotRingMat = new THREE.MeshBasicMaterial({
        color: 0xff7a1a,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const hotspotRing = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.92, 24),
        hotspotRingMat
      );
      hotspotRing.rotation.x = -Math.PI / 2;
      hotspotRing.position.y = 0.16;
      hotspotRing.visible = false;
      scene.add(hotspotRing);

      const hotspotLight = new THREE.PointLight(0xff8c24, 0, 8, 2);
      scene.add(hotspotLight);

      const collectRigMaterials = (rig: PlayerRig): THREE.MeshLambertMaterial[] => {
        const mats = new Set<THREE.MeshLambertMaterial>();
        rig.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            const arr = Array.isArray(obj.material) ? obj.material : [obj.material];
            arr.forEach((m) => {
              if (m instanceof THREE.MeshLambertMaterial) mats.add(m);
            });
          }
        });
        return Array.from(mats);
      };

      const hotspotMaterials: Record<StadiumHotspotKind, THREE.MeshLambertMaterial[]> = {
        batsman: collectRigMaterials(batsman),
        umpire_main: collectRigMaterials(umpireMain),
        umpire_leg: collectRigMaterials(umpireLeg),
      };

      // Raycasting for SRH Batting Dugout & 3D Character Hotspots (Batsman, Main Umpire, Leg Umpire)
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const dugoutAnchorVec = new THREE.Vector3();
      const fanStandAnchorVec = new THREE.Vector3();
      const hotspotAnchorVec = new THREE.Vector3();
      let dugoutHovered = false;
      let dugoutSpotlight = false;
      let fanStandHovered = false;
      let fanStandSpotlight = false;
      let hotspotSpotlight: StadiumHotspotKind | null = null;
      let lastDugoutScreenPos: { x: number; y: number } | null = null;
      let lastFanStandScreenPos: { x: number; y: number } | null = null;
      let hoveredHotspot: StadiumHotspotKind | null = null;
      let lastHotspotPos: { kind: StadiumHotspotKind; x: number; y: number } | null = null;
      let pointerDownPos: { x: number; y: number } | null = null;

      const emitHotspotPos = (next: { kind: StadiumHotspotKind; x: number; y: number } | null) => {
        if (next === null) {
          if (lastHotspotPos !== null) {
            lastHotspotPos = null;
            onHotspotChangeRef.current?.(null);
          }
          return;
        }
        if (
          lastHotspotPos === null ||
          lastHotspotPos.kind !== next.kind ||
          Math.abs(lastHotspotPos.x - next.x) >= 0.5 ||
          Math.abs(lastHotspotPos.y - next.y) >= 0.5
        ) {
          lastHotspotPos = next;
          onHotspotChangeRef.current?.(next);
        }
      };

      const emitDugoutScreenPos = (next: { x: number; y: number } | null) => {
        if (next === null) {
          if (lastDugoutScreenPos !== null) {
            lastDugoutScreenPos = null;
            onDugoutScreenPosRef.current?.(null);
          }
          return;
        }
        if (
          lastDugoutScreenPos === null ||
          Math.abs(lastDugoutScreenPos.x - next.x) >= 0.5 ||
          Math.abs(lastDugoutScreenPos.y - next.y) >= 0.5
        ) {
          lastDugoutScreenPos = next;
          onDugoutScreenPosRef.current?.(next);
        }
      };

      const emitFanStandScreenPos = (next: { x: number; y: number } | null) => {
        if (next === null) {
          if (lastFanStandScreenPos !== null) {
            lastFanStandScreenPos = null;
            onFanStandScreenPosRef.current?.(null);
          }
          return;
        }
        if (
          lastFanStandScreenPos === null ||
          Math.abs(lastFanStandScreenPos.x - next.x) >= 0.5 ||
          Math.abs(lastFanStandScreenPos.y - next.y) >= 0.5
        ) {
          lastFanStandScreenPos = next;
          onFanStandScreenPosRef.current?.(next);
        }
      };

      const updatePointerNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return false;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        return true;
      };

      const setDugoutHoverState = (hovered: boolean) => {
        if (hovered !== dugoutHovered) {
          dugoutHovered = hovered;
          onDugoutHoverRef.current?.(dugoutHovered || dugoutSpotlight);
          if (!dugoutHovered && !dugoutSpotlight) emitDugoutScreenPos(null);
        }
        container.style.cursor =
          dugoutHovered || fanStandHovered || hoveredHotspot !== null ? "pointer" : "";
      };

      const setFanStandHoverState = (hovered: boolean) => {
        if (hovered !== fanStandHovered) {
          fanStandHovered = hovered;
          onFanStandHoverRef.current?.(fanStandHovered || fanStandSpotlight);
          if (!fanStandHovered && !fanStandSpotlight) emitFanStandScreenPos(null);
        }
        container.style.cursor =
          dugoutHovered || fanStandHovered || hoveredHotspot !== null ? "pointer" : "";
      };

      const detectHotspot = (): StadiumHotspotKind | null => {
        if (raycaster.intersectObject(batsman.root, true).length > 0) return "batsman";
        if (raycaster.intersectObject(umpireMain.root, true).length > 0) return "umpire_main";
        if (raycaster.intersectObject(umpireLeg.root, true).length > 0) return "umpire_leg";
        return null;
      };

      const handlePointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };

      const handlePointerMove = (e: PointerEvent) => {
        if (!updatePointerNdc(e.clientX, e.clientY)) return;
        raycaster.setFromCamera(pointerNdc, camera);
        const dugoutHits = raycaster.intersectObject(stadium.battingDugout, true);
        const fanHits = dugoutHits.length > 0 ? [] : raycaster.intersectObject(stadium.fanStand, true);
        const nextHotspot = dugoutHits.length > 0 || fanHits.length > 0 ? null : detectHotspot();
        if (nextHotspot !== hoveredHotspot) {
          hoveredHotspot = nextHotspot;
          if (!nextHotspot) emitHotspotPos(null);
        }
        setDugoutHoverState(dugoutHits.length > 0);
        setFanStandHoverState(fanHits.length > 0);
      };

      const handlePointerUp = (e: PointerEvent) => {
        if (!pointerDownPos) return;
        const dragDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        pointerDownPos = null;
        if (dragDist >= 6) return;
        if (!updatePointerNdc(e.clientX, e.clientY)) return;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObject(stadium.battingDugout, true);
        if (hits.length > 0) {
          dugoutSpotlight = false;
          onDugoutClickRef.current?.();
          return;
        }
        const fanHits = raycaster.intersectObject(stadium.fanStand, true);
        if (fanHits.length > 0) {
          fanStandSpotlight = false;
          onFanStandClickRef.current?.();
          return;
        }
        const clickedHotspot = detectHotspot();
        if (clickedHotspot) {
          onHotspotClickRef.current?.(clickedHotspot);
        }
      };

      const handlePointerLeave = () => {
        pointerDownPos = null;
        hoveredHotspot = null;
        emitHotspotPos(null);
        setDugoutHoverState(false);
        setFanStandHoverState(false);
      };

      renderer.domElement.addEventListener("pointerdown", handlePointerDown);
      renderer.domElement.addEventListener("pointermove", handlePointerMove);
      renderer.domElement.addEventListener("pointerup", handlePointerUp);
      renderer.domElement.addEventListener("pointerleave", handlePointerLeave);

      const resetEventState = (bowlerX = 14.5) => {
        ballMesh.visible = false;
        shakeTimer = 0;
        crowdExcitement = 0;
        wicketCelebrate = false;
        runOutStumpsBroken = false;
        returnThrow = false;
        stadium.resetStumps();
        bowler.root.position.set(bowlerX, 0.14, 0);
        bowler.root.rotation.set(0, -Math.PI * 0.5, 0);
        keeper.root.position.set(-13.2, 0.14, 0);
        keeper.root.rotation.set(0, Math.PI * 0.5, 0);
        batsman.root.position.set(-8.6, 0.14, -0.18);
        batsman.root.rotation.set(0, Math.PI * 0.5, 0);
        nonStriker.root.position.set(8.8, 0.14, -1.35);
        nonStriker.root.rotation.set(0, -Math.PI * 0.5, 0);
      };

      apiRef.current = {
        updateScore: (state) => {
          stadium.updateScoreboard(state);
        },
        resetCamera: () => {
          dugoutSpotlight = false;
          fanStandSpotlight = false;
          hotspotSpotlight = null;
          if (!dugoutHovered) onDugoutHoverRef.current?.(false);
          if (!fanStandHovered) onFanStandHoverRef.current?.(false);
          birdsEyeTransition = null;
          resettingCamera = true;
        },
        focusDugout: () => {
          resettingCamera = false;
          fanStandSpotlight = false;
          if (!fanStandHovered) onFanStandHoverRef.current?.(false);
          dugoutSpotlight = true;
          onDugoutHoverRef.current?.(true);
          const dugPos = stadium.battingDugout.position.clone();
          const oppositeDir = new THREE.Vector3(-dugPos.x, 0, -dugPos.z).normalize();
          const currHoriz = Math.hypot(camera.position.x, camera.position.z);
          const targetHoriz = Math.min(Math.max(currHoriz, 28), 38);
          const camPos = oppositeDir.multiplyScalar(targetHoriz);
          camPos.y = Math.min(Math.max(camera.position.y, 22), 34);
          birdsEyeTransition = {
            active: true,
            elapsed: 0,
            duration: 0.85,
            fromPos: camera.position.clone(),
            fromTarget: controls.target.clone(),
            toPos: camPos,
            toTarget: new THREE.Vector3(0, 2.5, 0),
          };
        },
        focusFanStand: () => {
          resettingCamera = false;
          dugoutSpotlight = false;
          if (!dugoutHovered) onDugoutHoverRef.current?.(false);
          fanStandSpotlight = true;
          onFanStandHoverRef.current?.(true);
          const fanPos = stadium.fanStand.position.clone();
          const oppositeDir = new THREE.Vector3(-fanPos.x, 0, -fanPos.z).normalize();
          const camPos = oppositeDir.multiplyScalar(26);
          camPos.y = 22;
          birdsEyeTransition = {
            active: true,
            elapsed: 0,
            duration: 0.85,
            fromPos: camera.position.clone(),
            fromTarget: controls.target.clone(),
            toPos: camPos,
            toTarget: new THREE.Vector3(fanPos.x * 0.55, 5.5, fanPos.z * 0.55),
          };
        },
        setTutorialFocus: (target) => {
          resettingCamera = false;
          dugoutSpotlight = target === "dugout";
          fanStandSpotlight = target === "fan_stand";
          hotspotSpotlight =
            target === "batsman"
              ? "batsman"
              : target === "umpire"
                ? "umpire_main"
                : null;
          onDugoutHoverRef.current?.(dugoutHovered || dugoutSpotlight);
          onFanStandHoverRef.current?.(fanStandHovered || fanStandSpotlight);
          if (!dugoutHovered && !dugoutSpotlight) emitDugoutScreenPos(null);
          if (!fanStandHovered && !fanStandSpotlight) emitFanStandScreenPos(null);

          let toPos = broadcastPos.clone();
          let toTarget = broadcastTarget.clone();

          if (target === "scoreboard") {
            toPos = new THREE.Vector3(0, 17.5, 22);
            toTarget = new THREE.Vector3(0, 9.5, -24);
          } else if (target === "analytics") {
            toPos = new THREE.Vector3(-18, 17, 22);
            toTarget = new THREE.Vector3(0, 3, -2);
          } else if (target === "guess") {
            toPos = new THREE.Vector3(18, 18, 22);
            toTarget = new THREE.Vector3(0, 3, -2);
          } else if (target === "batsman") {
            toPos = new THREE.Vector3(4, 6.2, 11.5);
            toTarget = new THREE.Vector3(-8.6, 1.5, -0.18);
          } else if (target === "umpire") {
            toPos = new THREE.Vector3(21, 6.8, 11);
            toTarget = new THREE.Vector3(13.8, 1.5, -1.2);
          } else if (target === "dugout") {
            const dugPos = stadium.battingDugout.position.clone();
            const oppositeDir = new THREE.Vector3(-dugPos.x, 0, -dugPos.z).normalize();
            toPos = oppositeDir.multiplyScalar(32);
            toPos.y = 24;
            toTarget = new THREE.Vector3(0, 2.5, 0);
          } else if (target === "fan_stand") {
            const fanPos = stadium.fanStand.position.clone();
            const oppositeDir = new THREE.Vector3(-fanPos.x, 0, -fanPos.z).normalize();
            toPos = oppositeDir.multiplyScalar(26);
            toPos.y = 22;
            toTarget = new THREE.Vector3(fanPos.x * 0.55, 5.5, fanPos.z * 0.55);
          }

          birdsEyeTransition = {
            active: true,
            elapsed: 0,
            duration: 0.85,
            fromPos: camera.position.clone(),
            fromTarget: controls.target.clone(),
            toPos,
            toTarget,
          };
        },
        enterBirdsEye: startBirdsEye,
        exitBirdsEye: stopBirdsEye,
        updateMatchContext: (ov, fmt) => {
          oversRef.current = ov;
          formatRef.current = fmt;
          const safeOv = Number.isFinite(ov) && ov >= 0 ? ov : 0;
          const ppLimit = fmt === "odi" ? 10 : 6;
          const nextIsPowerplay = safeOv < ppLimit;
          if (nextIsPowerplay !== isPowerplay) {
            isPowerplay = nextIsPowerplay;
            powerplaySignalTimer = 2.2;
          }
          const coords = getFieldCoords(ov, fmt);
          coords.forEach(([fx, fz], idx) => {
            fielderTargets[idx].set(fx, 0.08, fz);
          });
        },
        triggerReview: (side, lbwEval, onFieldOut) => {
          if (reducedMotionRef.current) {
            reviewActive = false;
            onEventCompleteRef.current?.();
            return 0;
          }
          activeEvent = null;
          resetEventState(14.5);
          reviewActive = true;
          reviewTime = 0;
          reviewSide = side;
          reviewEval = lbwEval ?? lastLbwResult;
          reviewOnFieldOut = onFieldOut ?? (side === "bowling");
          return 3400;
        },
        playEvent: (ev, options) => {
          if (reducedMotionRef.current) {
            activeEvent = null;
            reviewActive = false;
            resetEventState(14.5);
            onEventCompleteRef.current?.();
            return 0;
          }
          reviewActive = false;
          const opts: PlayEventOptions =
            typeof options === "string" ? { wicketMode: options } : options ?? {};
          const normalizedEv: MatchEventType = ev === "run" ? "1" : ev;

          activeBowling =
            opts.bowling ??
            (normalizedEv === "wide"
              ? "wide"
              : ALL_BOWLING_ACTIONS[Math.floor(Math.random() * ALL_BOWLING_ACTIONS.length)]);
          isSpinBowling = activeBowling === "offspin" || activeBowling === "legspin";
          bowlerStartX = isSpinBowling ? 13.8 : 21.5;
          runUpDuration = isSpinBowling ? 0.7 : 1.05;
          deliveryDuration = isSpinBowling ? 0.85 : 0.45;

          resetEventState(normalizedEv === "discuss" ? 14.5 : bowlerStartX);
          activeEvent = normalizedEv;
          eventTime = 0;
          hitTriggered = false;
          decisionEmitted = false;

          switch (activeBowling) {
            case "wide": {
              const wideSign = Math.random() > 0.35 ? 1 : -1;
              bounceX = -4.5;
              releaseZ = wideSign * 0.35;
              bounceZ = wideSign * 1.48;
              batZ = wideSign * 1.85;
              batContactY = 0.85;
              break;
            }
            case "yorker":
              bounceX = -7.6;
              releaseZ = 0.12;
              bounceZ = 0.15;
              batZ = 0.15;
              batContactY = 0.28;
              break;
            case "bouncer":
              bounceX = -1.2;
              releaseZ = 0.1;
              bounceZ = 0.12;
              batZ = 0.12;
              batContactY = 1.48;
              break;
            case "good_length":
              bounceX = -3.8;
              releaseZ = 0.15;
              bounceZ = 0.35;
              batZ = 0.35;
              batContactY = 0.95;
              break;
            case "seam":
              bounceX = -4.2;
              releaseZ = 0.15;
              bounceZ = 0.3;
              batZ = bounceZ + (Math.random() > 0.5 ? 0.32 : -0.32);
              batContactY = 0.92;
              break;
            case "outswinger":
              bounceX = -5.2;
              releaseZ = 0.05;
              bounceZ = 0.45;
              batZ = 0.65;
              batContactY = 0.72;
              break;
            case "inswinger":
              bounceX = -5.2;
              releaseZ = 0.35;
              bounceZ = 0.0;
              batZ = -0.25;
              batContactY = 0.72;
              break;
            case "offspin":
              bounceX = -5.4;
              releaseZ = 0.2;
              bounceZ = 0.55;
              batZ = -0.15;
              batContactY = 0.68;
              break;
            case "legspin":
              bounceX = -5.6;
              releaseZ = -0.05;
              bounceZ = -0.35;
              batZ = 0.48;
              batContactY = 0.68;
              break;
          }

          if (normalizedEv === "dot") {
            dotKind = opts.shot === "forward_defense" ? "block" : Math.random() > 0.45 ? "block" : "play_and_miss";
            if (dotKind === "play_and_miss" && batContactY < 1.38 && Math.abs(batZ) < 0.55) {
              batZ = batZ >= 0 ? 0.58 + Math.random() * 0.28 : -0.58 - Math.random() * 0.25;
              if (Math.abs(bounceZ) < 0.42) {
                bounceZ = batZ * 0.85;
              }
            }
          }

          activeShotPose = opts.shot ?? pickDefaultShot(normalizedEv, activeBowling);
          shotRad = THREE.MathUtils.degToRad(getShotAngleDeg(activeShotPose));
          sixPeakY =
            activeShotPose === "helicopter_shot"
              ? 14 + Math.random() * 3
              : activeShotPose === "scoop" || activeShotPose === "upper_cut"
                ? 10.5 + Math.random() * 3
                : 11 + Math.random() * 4;

          if (normalizedEv === "wicket") {
            activeFielderIdx = Math.floor(Math.random() * fielders.length);
            chaserIdx = activeFielderIdx;
            if (opts.wicketMode) {
              wicketKind = opts.wicketMode;
            } else {
              const kinds: WicketKind[] = ["bowled", "keeper_catch", "fielder_catch", "run_out", "lbw"];
              wicketKind = kinds[Math.floor(Math.random() * kinds.length)];
            }
            if (wicketKind === "lbw") {
              batZ = -0.18 + (Math.random() - 0.5) * 0.28;
              batContactY = 0.55 + Math.random() * 0.2;
              lbwShotOffered = opts.shot ? true : Math.random() > 0.25;
            }
            wicketBatMood = Math.random() > 0.35 ? "sad" : "angry";
          }
          return Math.round((runUpDuration + deliveryDuration) * 1000);
        },
      };

      const clock = new THREE.Clock();
      let rafId = 0;

      const animate = () => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.elapsedTime;
        const night = isNightRef.current;

        // Day (scenic blue-to-orange Uppal sunset gradient) / Night atmosphere
        if (night) {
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
        stadium.updateAtmosphere(elapsed, night);

        // Default poses
        let batPose: RigPose = "idle";
        let batProgress = 0;
        let nonStrikerPose: RigPose = "idle";
        let bowlPose: RigPose = "idle";
        let bowlProgress = 0;
        let keeperPose: RigPose = "idle";
        let umpPose: RigPose = "idle";
        let fielderPose: RigPose = "idle";
        let huddleOverride = false;
        const deliveryEnd = runUpDuration + deliveryDuration;
        const shotDuration =
          activeEvent === "2" || activeEvent === "misfield"
            ? 2.3
            : activeEvent === "1"
              ? 1.85
              : 1.45;
        const shotEnd = deliveryEnd + shotDuration;

        if (reducedMotionRef.current && (activeEvent || reviewActive)) {
          activeEvent = null;
          reviewActive = false;
          resetEventState(14.5);
          onEventCompleteRef.current?.();
        }

        if (powerplaySignalTimer > 0) {
          powerplaySignalTimer = Math.max(0, powerplaySignalTimer - dt);
        }

        if (activeEvent) {
          eventTime += dt;

          if (activeEvent === "discuss") {
            huddleOverride = true;
            const gatherCenter = new THREE.Vector3(13.8, 0.08, 6.2);
            const bowlerSpot = new THREE.Vector3(13.0, 0.14, 5.6);
            const captainSpot = new THREE.Vector3(14.6, 0.08, 5.8);
            const midOnSpot = new THREE.Vector3(13.8, 0.08, 7.2);

            if (eventTime < 0.7) {
              bowlPose = "run";
              bowler.root.position.lerp(bowlerSpot, Math.min(1, dt * 5));
              bowler.root.lookAt(bowlerSpot);
              fielders[2].root.position.lerp(captainSpot, Math.min(1, dt * 5));
              fielders[2].root.lookAt(captainSpot);
              animateRig(fielders[2], "run", elapsed + 0.8);
              fielders[4].root.position.lerp(midOnSpot, Math.min(1, dt * 5));
              fielders[4].root.lookAt(midOnSpot);
              animateRig(fielders[4], "run", elapsed + 1.6);
            } else if (eventTime < 2.2) {
              bowler.root.lookAt(gatherCenter);
              fielders[2].root.lookAt(gatherCenter);
              fielders[4].root.lookAt(gatherCenter);
              animateRig(fielders[2], Math.sin(elapsed * 6) > 0 ? "four_signal" : "idle", elapsed + 0.8);
              animateRig(fielders[4], "idle", elapsed + 1.6);
            } else {
              bowler.root.position.set(14.5, 0.14, 0);
              bowler.root.rotation.set(0, -Math.PI * 0.5, 0);
              activeEvent = null;
              onEventCompleteRef.current?.();
            }
          } else {
            // Non-striker backs up as bowler approaches release through delivery
            if (eventTime >= 0.45 && eventTime < deliveryEnd) {
              const backUpP = Math.min((eventTime - 0.45) / Math.max(0.01, deliveryEnd - 0.45), 1);
              nonStrikerPose = "run";
              nonStriker.root.position.x = THREE.MathUtils.lerp(8.8, 7.4, backUpP);
            }

            // 0..runUpDuration: Bowler run-up
            if (eventTime < runUpDuration) {
              const p = eventTime / runUpDuration;
              bowlPose = "run";
              bowler.root.position.x = THREE.MathUtils.lerp(bowlerStartX, 10.2, p);
            }
            // runUpDuration..deliveryEnd: Delivery & ball travels to batsman
            else if (eventTime < deliveryEnd) {
              const p = (eventTime - runUpDuration) / deliveryDuration;
              bowlPose = isSpinBowling ? "spin_bowl" : "bowl";
              bowlProgress = p;
              ballMesh.visible = true;
              const bounceP = (9.8 - bounceX) / 18.0; // 9.8 -> -8.2 = 18.0m
              let bx: number;
              let by: number;
              let bz: number;
              if (p < bounceP) {
                const u = p / bounceP;
                bx = THREE.MathUtils.lerp(9.8, bounceX, u);
                const swingCurve =
                  activeBowling === "outswinger" || activeBowling === "inswinger" ? 1.65 : 1.35;
                bz = THREE.MathUtils.lerp(releaseZ, bounceZ, Math.pow(u, swingCurve));
                const preArc = isSpinBowling ? 0.85 : 0.42;
                by = THREE.MathUtils.lerp(1.85, 0.18, u) + preArc * u * (1 - u);
              } else {
                const v = (p - bounceP) / (1 - bounceP);
                bx = THREE.MathUtils.lerp(bounceX, -8.2, v);
                bz = THREE.MathUtils.lerp(bounceZ, batZ, v);
                const corArc =
                  activeBowling === "yorker"
                    ? 0.08
                    : activeBowling === "bouncer"
                      ? 0.34
                      : isSpinBowling
                        ? 0.32
                        : 0.24;
                by = THREE.MathUtils.lerp(0.18, batContactY, v) + corArc * v * (1 - v);
              }
              ballMesh.position.set(bx, by, bz);

              const leadIn = 0.3;
              if (
                eventTime >= deliveryEnd - leadIn &&
                !(activeEvent === "wicket" && wicketKind === "bowled")
              ) {
                if (activeEvent === "wide" || activeBowling === "wide") {
                  batPose = "forward_defense";
                } else if (activeEvent === "wicket" && wicketKind === "lbw") {
                  batPose = lbwShotOffered ? activeShotPose : "idle";
                } else {
                  batPose =
                    activeEvent === "dot" && dotKind === "block"
                      ? "forward_defense"
                      : activeShotPose;
                }
                batProgress = ((eventTime - (deliveryEnd - leadIn)) / leadIn) * 0.5;
              }
            }
            // deliveryEnd..shotEnd: Shot / Dot / Wicket / Reaction
            else if (eventTime < shotEnd) {
              const p = (eventTime - deliveryEnd) / shotDuration;
              const shotProgress = 0.5 + Math.min((p / 0.35) * 0.5, 0.5);
              if (!hitTriggered) {
                hitTriggered = true;
                if (activeEvent === "wide" || activeBowling === "wide") {
                  ballStart.set(-8.2, batContactY, batZ);
                  ballEnd.set(-13.2, 0.9, batZ * 0.9);
                  crowdExcitement = 0.1;
                } else if (activeEvent === "wicket") {
                  if (wicketKind === "bowled") {
                    wicketCelebrate = true;
                    crowdExcitement = 0.75;
                    shakeTimer = 0.25;
                    stadium.scatterLeftStumps();
                  } else if (wicketKind === "lbw") {
                    const bounceP = (9.8 - bounceX) / 18.0;
                    const remainingT = Math.max(0.08, deliveryDuration * (1 - bounceP));
                    const vx = (-8.2 - bounceX) / remainingT;
                    const vy = (batContactY - 0.18) / remainingT;
                    const vz = (batZ - bounceZ) / remainingT;
                    const spinTurnAccelZ =
                      activeBowling === "offspin"
                        ? -4.5
                        : activeBowling === "legspin"
                          ? 4.5
                          : activeBowling === "inswinger"
                            ? -1.5
                            : activeBowling === "outswinger"
                              ? 1.5
                              : 0;
                    const onFieldDecision = Math.random() > 0.2 ? "OUT" : "NOT_OUT";
                    lastLbwResult = evaluateLBW({
                      isNoBall: false,
                      hitBatBeforePad: false,
                      isPlayingShot: lbwShotOffered,
                      pitchZ: bounceZ,
                      pitchX: bounceX,
                      impactX: -8.2,
                      impactY: batContactY,
                      impactZ: batZ,
                      vx,
                      vy,
                      vz,
                      spinTurnAccelZ,
                      onFieldDecision,
                    });
                    onLbwResultRef.current?.(lastLbwResult);
                    ballStart.set(-8.2, batContactY, batZ);
                    ballEnd.set(-7.3, 0.2, batZ - 0.55);
                    wicketCelebrate = lastLbwResult.onFieldDecision === "OUT";
                    crowdExcitement = wicketCelebrate ? 0.75 : 0.35;
                    if (wicketCelebrate) shakeTimer = 0.22;
                  } else if (wicketKind === "keeper_catch") {
                    crowdExcitement = 0.2;
                    onBallHitRef.current?.();
                    ballStart.set(-8.2, batContactY, batZ);
                    const isStanding = Math.random() < 0.45;
                    const edgeSign = batZ >= 0 ? 1 : -1;
                    keeperEdgeZ = isStanding
                      ? edgeSign * (0.45 + Math.random() * 0.28) // |edgeZ| <= 0.75
                      : (Math.random() > 0.35 ? 1 : -1) * (1.35 + Math.random() * 0.35); // |edgeZ| > 0.75
                    const catchY = Math.abs(keeperEdgeZ) <= 0.75 ? 1.05 : 0.85;
                    ballEnd.set(-13.0, catchY, keeperEdgeZ);
                  } else if (wicketKind === "run_out") {
                    crowdExcitement = 0.2;
                    onBallHitRef.current?.();
                    ballStart.set(-8.2, batContactY, batZ);
                    chaserIdx = activeFielderIdx;
                    chaserPos.copy(fielders[activeFielderIdx].root.position);
                    fielderMid.copy(fielders[activeFielderIdx].root.position).setY(1.2);
                    ballEnd.set(-10.5, 0.85, 0);
                  } else {
                    crowdExcitement = 0.2;
                    onBallHitRef.current?.();
                    ballStart.set(-8.2, batContactY, batZ);
                    chaserIdx = activeFielderIdx;
                    const fPos = fielders[activeFielderIdx].root.position;
                    const dirToPitch = new THREE.Vector3(-8.2 - fPos.x, 0, batZ - fPos.z).normalize();
                    const sideOffset = new THREE.Vector3(-dirToPitch.z, 0, dirToPitch.x).multiplyScalar(
                      (Math.random() - 0.5) * 3.0
                    );
                    const catchSpot = fPos.clone().addScaledVector(dirToPitch, 2.5).add(sideOffset);
                    catchSpot.y = 1.2;
                    ballEnd.copy(catchSpot);
                    chaserPos.copy(catchSpot).setY(0.08);
                  }
                } else if (activeEvent === "dot") {
                  ballStart.set(-8.2, batContactY, batZ);
                  if (dotKind === "block") {
                    onBallHitRef.current?.();
                    const blockDist = 0.5 + Math.random() * 1.5; // 0.5..2.0m soft block onto pitch
                    ballEnd.set(-8.2 + blockDist, 0.2, batZ + (Math.random() - 0.5) * 0.6);
                  } else {
                    ballEnd.set(-13.2, THREE.MathUtils.clamp(batContactY + 0.1, 0.7, 1.6), batZ);
                  }
                  crowdExcitement = 0.05;
                } else {
                  onBallHitRef.current?.();
                  ballStart.set(-8.2, batContactY, batZ);
                  if (activeEvent === "6") {
                    const r = 52 + Math.random() * 6;
                    ballEnd.set(Math.cos(shotRad) * r, 3.2, Math.sin(shotRad) * r);
                    crowdExcitement = 1.0;
                    shakeTimer = 0.45;
                  } else if (activeEvent === "4") {
                    ballEnd.set(Math.cos(shotRad) * 45.8, 0.22, Math.sin(shotRad) * 45.8);
                    chaserIdx = findNearestFielder(ballEnd);
                    chaserPos.set(Math.cos(shotRad) * 42.5, 0.08, Math.sin(shotRad) * 42.5);
                    returnThrow = false;
                    crowdExcitement = 0.85;
                    shakeTimer = 0.28;
                  } else if (activeEvent === "1" || activeEvent === "2") {
                    const r = activeEvent === "2" ? 26 + Math.random() * 11 : 16 + Math.random() * 12;
                    ballEnd.set(Math.cos(shotRad) * r, 0.25, Math.sin(shotRad) * r);
                    chaserIdx = findNearestFielder(ballEnd);
                    chaserPos.copy(ballEnd);
                    returnThrow = false;
                    crowdExcitement = activeEvent === "2" ? 0.4 : 0.25;
                  } else if (activeEvent === "misfield") {
                    const interceptR = 16 + Math.random() * 10;
                    chaserPos.set(Math.cos(shotRad) * interceptR, 0.25, Math.sin(shotRad) * interceptR);
                    chaserIdx = findNearestFielder(chaserPos);
                    const trickleR = 38 + Math.random() * 5;
                    misfieldEnd.set(Math.cos(shotRad) * trickleR, 0.22, Math.sin(shotRad) * trickleR);
                    ballEnd.copy(chaserPos);
                    returnThrow = false;
                    crowdExcitement = 0.35;
                  } else if (activeShotPose === "forward_defense") {
                    const blockDist = 0.5 + Math.random() * 1.5;
                    ballEnd.set(-8.2 + blockDist, 0.2, batZ + (Math.random() - 0.5) * 0.6);
                    crowdExcitement = 0.1;
                  } else {
                    const r = 14 + Math.random() * 8;
                    ballEnd.set(Math.cos(shotRad) * r, 0.25, Math.sin(shotRad) * r);
                    chaserIdx = findNearestFielder(ballEnd);
                    chaserPos.copy(ballEnd);
                    returnThrow = false;
                    crowdExcitement = 0.25;
                  }
                }
              }

              if (activeEvent === "wide" || activeBowling === "wide") {
                const wp = Math.min(p / 0.45, 1);
                ballMesh.visible = p < 0.48;
                ballMesh.position.lerpVectors(ballStart, ballEnd, wp);
                keeper.root.position.z = THREE.MathUtils.lerp(0, batZ * 0.9, wp);
                keeperPose = p < 0.45 ? "dive" : "idle";
                if (p < 0.25) {
                  batPose = "forward_defense";
                  batProgress = shotProgress;
                } else {
                  batPose = "idle";
                }
                if (p >= 0.45) {
                  umpPose = "wide_signal";
                  if (!decisionEmitted) {
                    decisionEmitted = true;
                    onUmpireDecisionRef.current?.("WIDE");
                  }
                } else {
                  umpPose = "idle";
                }
              } else if (activeEvent === "wicket") {
                if (wicketKind === "bowled") {
                  batPose = wicketBatMood;
                  bowlPose = "celebrate";
                  fielderPose = "celebrate";
                  umpPose = "out_signal";
                  ballMesh.visible = false;
                  if (!decisionEmitted) {
                    decisionEmitted = true;
                    onUmpireDecisionRef.current?.("OUT");
                  }
                } else if (wicketKind === "lbw") {
                  const dp = Math.min(p / 0.35, 1);
                  ballMesh.visible = p < 0.5;
                  ballMesh.position.lerpVectors(ballStart, ballEnd, dp);
                  const isOut = lastLbwResult?.onFieldDecision !== "NOT_OUT";
                  if (p < 0.25) {
                    if (lbwShotOffered) {
                      batPose = activeShotPose;
                      batProgress = shotProgress;
                    } else {
                      batPose = "idle";
                    }
                  } else {
                    batPose = isOut ? wicketBatMood : "idle";
                  }
                  bowlPose = "celebrate";
                  keeperPose = "celebrate";
                  if (p >= 0.45) {
                    fielderPose = isOut ? "celebrate" : "idle";
                    umpPose = isOut ? "out_signal" : "not_out_signal";
                    if (!decisionEmitted) {
                      decisionEmitted = true;
                      onUmpireDecisionRef.current?.(isOut ? "OUT" : "NOT OUT");
                    }
                  } else {
                    fielderPose = "idle";
                    umpPose = "idle";
                  }
                } else if (wicketKind === "keeper_catch") {
                  const catchP = 0.5;
                  const cp = Math.min(p / catchP, 1);
                  const reactP = THREE.MathUtils.clamp((p - 0.08) / (catchP - 0.08), 0, 1);
                  const isDivingCatch = Math.abs(keeperEdgeZ) > 0.75;
                  const targetKeeperZ = isDivingCatch ? keeperEdgeZ * 0.72 : keeperEdgeZ;

                  ballMesh.visible = p < catchP + 0.03;
                  ballMesh.position.lerpVectors(ballStart, ballEnd, cp);
                  ballMesh.position.y += Math.sin(cp * Math.PI) * (isDivingCatch ? 0.45 : 0.3);
                  keeper.root.position.z = THREE.MathUtils.lerp(0, targetKeeperZ, reactP);

                  if (p < catchP) {
                    if (p < 0.35) {
                      batPose = activeShotPose;
                      batProgress = shotProgress;
                    } else {
                      batPose = "idle";
                    }
                    if (p < 0.08) {
                      keeperPose = "idle";
                    } else {
                      keeperPose = isDivingCatch
                        ? keeperEdgeZ > 0
                          ? "dive_right"
                          : "dive_left"
                        : "keeper_catch_stand";
                    }
                    bowlPose = "idle";
                    fielderPose = "idle";
                    umpPose = "idle";
                  } else {
                    if (!wicketCelebrate) {
                      wicketCelebrate = true;
                      crowdExcitement = 0.75;
                      shakeTimer = 0.22;
                    }
                    batPose = wicketBatMood;
                    keeperPose = "celebrate";
                    bowlPose = "celebrate";
                    fielderPose = "celebrate";
                    umpPose = "out_signal";
                    if (!decisionEmitted) {
                      decisionEmitted = true;
                      onUmpireDecisionRef.current?.("OUT");
                    }
                  }
                } else if (wicketKind === "run_out") {
                  const throwStartP = 0.28;
                  const impactP = 0.62;
                  const rp = Math.min(p / impactP, 1);
                  batsman.root.position.x = THREE.MathUtils.lerp(-8.6, 1.5, rp);
                  nonStriker.root.position.x = THREE.MathUtils.lerp(7.4, -1.5, rp);
                  batPose = p < impactP ? "run" : wicketBatMood;
                  nonStrikerPose = p < impactP ? "run" : "sad";
                  ballMesh.visible = p < impactP + 0.03;

                  if (p < throwStartP) {
                    const s1 = p / throwStartP;
                    ballMesh.position.lerpVectors(ballStart, fielderMid, s1);
                    ballMesh.position.y += Math.sin(s1 * Math.PI) * 0.9;
                    bowlPose = "idle";
                    fielderPose = "idle";
                    umpPose = "idle";
                  } else if (p < impactP) {
                    const s2 = (p - throwStartP) / (impactP - throwStartP);
                    const throwDist = fielderMid.distanceTo(ballEnd);
                    const throwArc = THREE.MathUtils.clamp(throwDist * 0.08, 1.0, 4.2);
                    ballMesh.position.lerpVectors(fielderMid, ballEnd, s2);
                    ballMesh.position.y += Math.sin(s2 * Math.PI) * throwArc;
                    bowlPose = "idle";
                    fielderPose = "idle";
                    umpPose = "idle";
                  } else {
                    if (!runOutStumpsBroken) {
                      runOutStumpsBroken = true;
                      stadium.scatterLeftStumps();
                    }
                    if (!wicketCelebrate) {
                      wicketCelebrate = true;
                      crowdExcitement = 0.75;
                      shakeTimer = 0.25;
                    }
                    bowlPose = "celebrate";
                    fielderPose = "celebrate";
                    umpPose = "out_signal";
                    if (!decisionEmitted) {
                      decisionEmitted = true;
                      onUmpireDecisionRef.current?.("OUT");
                    }
                  }
                } else {
                  const catchP = 0.72;
                  const cp = Math.min(p / catchP, 1);
                  const catchDist = ballStart.distanceTo(ballEnd);
                  const arcPeak = THREE.MathUtils.clamp(catchDist * 0.22, 3.5, 11.5);
                  ballMesh.visible = p < catchP + 0.03;
                  ballMesh.position.lerpVectors(ballStart, ballEnd, cp);
                  ballMesh.position.y += Math.sin(cp * Math.PI) * arcPeak;
                  if (p < catchP) {
                    if (p < 0.35) {
                      batPose = activeShotPose;
                      batProgress = shotProgress;
                    } else {
                      batPose = "idle";
                    }
                    fielderPose = "idle";
                    bowlPose = "idle";
                    umpPose = "idle";
                  } else {
                    if (!wicketCelebrate) {
                      wicketCelebrate = true;
                      crowdExcitement = 0.75;
                      shakeTimer = 0.22;
                    }
                    batPose = wicketBatMood;
                    fielderPose = "celebrate";
                    bowlPose = "celebrate";
                    umpPose = "out_signal";
                    if (!decisionEmitted) {
                      decisionEmitted = true;
                      onUmpireDecisionRef.current?.("OUT");
                    }
                  }
                }
              } else if (activeEvent === "dot") {
                if (dotKind === "block") {
                  if (p < 0.35) {
                    batPose = "forward_defense";
                    batProgress = shotProgress;
                  } else {
                    batPose = "idle";
                  }
                } else if (p < 0.35) {
                  batPose = activeShotPose;
                  batProgress = shotProgress;
                } else {
                  batPose = "idle";
                }
                const dp = Math.min(p * 1.6, 1);
                ballMesh.visible = dotKind === "block" || p < 0.64;
                ballMesh.position.lerpVectors(ballStart, ballEnd, dp);
                if (dotKind === "play_and_miss") {
                  keeper.root.position.z = THREE.MathUtils.lerp(0, batZ, dp);
                  keeperPose = dp > 0.25 && dp < 1 ? "keeper_catch_stand" : "idle";
                  if (p > 0.45) {
                    bowlPose = "angry";
                  }
                }
              } else if (activeEvent === "1" || activeEvent === "2" || activeEvent === "misfield") {
                if (p < 0.18) {
                  batPose = activeShotPose;
                  batProgress = 0.5 + Math.min((p / 0.18) * 0.5, 0.5);
                } else {
                  batPose = "run";
                }
                nonStrikerPose = p < 0.95 ? "run" : "idle";

                if (activeEvent === "1") {
                  const rp = THREE.MathUtils.clamp((p - 0.18) / 0.74, 0, 1);
                  const nsp = THREE.MathUtils.clamp(p / 0.92, 0, 1);
                  batsman.root.rotation.y = Math.PI * 0.5;
                  batsman.root.position.x = THREE.MathUtils.lerp(-8.6, 8.8, rp);
                  nonStriker.root.rotation.y = -Math.PI * 0.5;
                  nonStriker.root.position.x = THREE.MathUtils.lerp(7.4, -8.6, nsp);
                  if (p >= 0.92) {
                    batPose = "idle";
                    nonStrikerPose = "idle";
                  }
                } else {
                  // "2" or "misfield": sprint across (0..0.48) and turn & sprint back (0.48..0.95)
                  if (p < 0.48) {
                    const rp1 = THREE.MathUtils.clamp((p - 0.18) / 0.30, 0, 1);
                    const nsp1 = THREE.MathUtils.clamp(p / 0.48, 0, 1);
                    batsman.root.rotation.y = Math.PI * 0.5;
                    batsman.root.position.x = THREE.MathUtils.lerp(-8.6, 8.8, rp1);
                    nonStriker.root.rotation.y = -Math.PI * 0.5;
                    nonStriker.root.position.x = THREE.MathUtils.lerp(7.4, -8.6, nsp1);
                  } else if (p < 0.95) {
                    const rp2 = THREE.MathUtils.clamp((p - 0.48) / 0.47, 0, 1);
                    batsman.root.rotation.y = -Math.PI * 0.5;
                    batsman.root.position.x = THREE.MathUtils.lerp(8.8, -8.6, rp2);
                    nonStriker.root.rotation.y = Math.PI * 0.5;
                    nonStriker.root.position.x = THREE.MathUtils.lerp(-8.6, 8.8, rp2);
                  } else {
                    batsman.root.rotation.y = Math.PI * 0.5;
                    batsman.root.position.x = -8.6;
                    nonStriker.root.rotation.y = -Math.PI * 0.5;
                    nonStriker.root.position.x = 8.8;
                    batPose = "idle";
                    nonStrikerPose = "idle";
                  }
                }

                if (activeEvent === "misfield") {
                  if (p < 0.42) {
                    const t = p / 0.42;
                    const easeOut = 1 - (1 - t) * (1 - t);
                    ballMesh.position.lerpVectors(ballStart, chaserPos, easeOut);
                    ballMesh.position.y += Math.sin(t * Math.PI) * 0.4;
                  } else {
                    const t2 = THREE.MathUtils.clamp((p - 0.42) / 0.53, 0, 1);
                    const easeOut2 = 1 - (1 - t2) * (1 - t2);
                    ballMesh.position.lerpVectors(chaserPos, misfieldEnd, easeOut2);
                    ballMesh.position.y = 0.22;
                  }
                } else {
                  if (p < 0.45) {
                    const t = p / 0.45;
                    const easeOut = 1 - (1 - t) * (1 - t);
                    ballMesh.position.lerpVectors(ballStart, chaserPos, easeOut);
                    ballMesh.position.y += Math.sin(t * Math.PI) * (activeEvent === "2" ? 0.65 : 0.35);
                  } else {
                    returnThrow = true;
                    const throwP = THREE.MathUtils.clamp((p - 0.48) / 0.44, 0, 1);
                    const throwStart = chaserPos.clone().setY(1.2);
                    const throwDist = throwStart.distanceTo(returnThrowTarget);
                    const throwArc = THREE.MathUtils.clamp(throwDist * 0.06, 0.6, 2.8);
                    ballMesh.visible = p < 0.94;
                    ballMesh.position.lerpVectors(throwStart, returnThrowTarget, throwP);
                    ballMesh.position.y += Math.sin(throwP * Math.PI) * throwArc;
                    keeper.root.position.lerp(new THREE.Vector3(-12.5, 0.14, 0), Math.min(1, dt * 8));
                    keeper.root.lookAt(chaserPos.x, 0.14, chaserPos.z);
                  }
                }
              } else {
                if (p < 0.35) {
                  batPose = activeShotPose;
                  batProgress = shotProgress;
                } else {
                  batPose = activeEvent === "6" ? "celebrate" : "idle";
                }
                if (activeShotPose === "forward_defense") {
                  const dp = Math.min(p * 1.6, 1);
                  ballMesh.position.lerpVectors(ballStart, ballEnd, dp);
                } else if (activeEvent === "4") {
                  const t = Math.min(p * 1.15, 1);
                  const easeOut = 1 - (1 - t) * (1 - t);
                  ballMesh.position.lerpVectors(ballStart, ballEnd, easeOut);
                  const isAerial4 =
                    activeShotPose === "upper_cut" ||
                    activeShotPose === "scoop" ||
                    activeShotPose === "reverse_sweep";
                  if (isAerial4) {
                    ballMesh.position.y += Math.sin(t * Math.PI) * 3.8;
                  } else if (t < 0.28) {
                    ballMesh.position.y += Math.sin((t / 0.28) * Math.PI) * 0.55;
                  } else if (t < 0.5) {
                    ballMesh.position.y += Math.sin(((t - 0.28) / 0.22) * Math.PI) * 0.16;
                  }
                  if (t >= 0.85) {
                    umpPose = "four_signal";
                    if (!decisionEmitted) {
                      decisionEmitted = true;
                      onUmpireDecisionRef.current?.("FOUR");
                    }
                  } else {
                    umpPose = "idle";
                  }
                } else if (activeEvent === "6") {
                  const t = Math.min(p * 1.15, 1);
                  ballMesh.position.lerpVectors(ballStart, ballEnd, t);
                  const baseAvgY = 0.5 * (ballStart.y + ballEnd.y);
                  ballMesh.position.y += 4 * (sixPeakY - baseAvgY) * t * (1 - t);
                  if (p > 0.45) {
                    bowlPose = "angry";
                  }
                  if (t >= 0.85) {
                    umpPose = "six_signal";
                    if (!decisionEmitted) {
                      decisionEmitted = true;
                      onUmpireDecisionRef.current?.("SIX");
                    }
                  } else {
                    umpPose = "idle";
                  }
                } else {
                  const t = Math.min(p * 1.2, 1);
                  ballMesh.position.lerpVectors(ballStart, ballEnd, 1 - (1 - t) * (1 - t));
                }
              }
            } else {
              // End event
              resetEventState(14.5);
              activeEvent = null;
              onEventCompleteRef.current?.();
            }
          }
        } else if (reviewActive) {
          reviewTime += dt;
          if (reviewTime < 1.0) {
            if (reviewSide === "batting") {
              batPose = "review_signal";
            } else {
              bowlPose = "review_signal";
            }
          } else if (reviewTime < 2.2) {
            umpPose = "tv_replay_signal";
          } else if (reviewTime < 3.4) {
            const verdict = reviewEval
              ? reviewEval.drsVerdict === "UMPIRES_CALL"
                ? reviewEval.onFieldDecision
                : reviewEval.drsVerdict
              : reviewOnFieldOut
                ? "OUT"
                : "NOT_OUT";
            umpPose = verdict === "OUT" ? "out_signal" : "not_out_signal";
          } else {
            reviewActive = false;
            onEventCompleteRef.current?.();
          }
        } else if (powerplaySignalTimer > 0) {
          umpPose = "powerplay_signal";
        }

        // Smoothly move fielders toward Powerplay / Non-Powerplay targets (or active chase)
        fielders.forEach((f, i) => {
          if (huddleOverride && (i === 2 || i === 4)) {
            return;
          }
          if (
            activeEvent &&
            eventTime >= deliveryEnd &&
            eventTime < shotEnd &&
            i === chaserIdx
          ) {
            const wp = (eventTime - deliveryEnd) / shotDuration;
            if (activeEvent === "1" || activeEvent === "2") {
              if (!returnThrow && wp < 0.45) {
                f.root.position.lerp(chaserPos, Math.min(1, dt * 6.5));
                f.root.lookAt(chaserPos.x, 0.08, chaserPos.z);
                animateRig(f, "run", elapsed + i * 0.4);
              } else {
                f.root.lookAt(returnThrowTarget.x, 0.08, returnThrowTarget.z);
                const pose: RigPose = wp < 0.68 ? "bowl" : "idle";
                const throwAnimP = wp < 0.68 ? (wp - 0.45) / 0.23 : 0;
                animateRig(f, pose, elapsed + i * 0.4, throwAnimP);
              }
              return;
            }
            if (activeEvent === "misfield") {
              if (wp < 0.42) {
                f.root.position.lerp(chaserPos, Math.min(1, dt * 6.5));
                f.root.lookAt(chaserPos.x, 0.08, chaserPos.z);
                animateRig(f, "run", elapsed + i * 0.4);
              } else if (wp < 0.64) {
                f.root.lookAt(misfieldEnd.x, 0.08, misfieldEnd.z);
                animateRig(f, "dive", elapsed + i * 0.4);
              } else {
                f.root.lookAt(misfieldEnd.x, 0.08, misfieldEnd.z);
                animateRig(f, "angry", elapsed + i * 0.4);
              }
              return;
            }
            if (activeEvent === "4") {
              if (wp < 0.65) {
                f.root.position.lerp(chaserPos, Math.min(1, dt * 5.8));
                f.root.lookAt(chaserPos.x, 0.08, chaserPos.z);
                animateRig(f, "run", elapsed + i * 0.4);
              } else if (wp < 0.92) {
                f.root.lookAt(ballEnd.x, 0.08, ballEnd.z);
                animateRig(f, "dive", elapsed + i * 0.4);
              } else {
                f.root.lookAt(-8.6, 0.08, 0.2);
                animateRig(f, "angry", elapsed + i * 0.4);
              }
              return;
            }
            if (activeEvent === "wicket") {
              if (wicketKind === "fielder_catch") {
                if (wp < 0.55) {
                  f.root.position.lerp(chaserPos, Math.min(1, dt * 5.5));
                  f.root.lookAt(chaserPos.x, 0.08, chaserPos.z);
                  animateRig(f, "run", elapsed + i * 0.4);
                } else if (wp < 0.72) {
                  f.root.lookAt(ballMesh.position.x, 0.08, ballMesh.position.z);
                  animateRig(f, "dive", elapsed + i * 0.4);
                } else {
                  f.root.lookAt(-8.6, 0.08, 0.2);
                  animateRig(f, "celebrate", elapsed + i * 0.4);
                }
                return;
              }
              if (wicketKind === "run_out" && wp < 0.62) {
                f.root.lookAt(
                  wp < 0.28 ? ballMesh.position.x : -10.5,
                  0.08,
                  wp < 0.28 ? ballMesh.position.z : 0
                );
                animateRig(f, wp >= 0.28 && wp < 0.42 ? "bowl" : "idle", elapsed + i * 0.4);
                return;
              }
            }
          }

          const target = fielderTargets[i];
          const dist = f.root.position.distanceTo(target);
          if (dist > 0.25) {
            f.root.position.lerp(target, Math.min(1, dt * 3.5));
            f.root.lookAt(target);
            animateRig(f, "run", elapsed + i * 0.4);
          } else {
            if (dist > 0.01) {
              f.root.position.lerp(target, Math.min(1, dt * 6));
            }
            f.root.lookAt(-8.6, 0.08, 0.2);
            animateRig(f, fielderPose, elapsed + i * 0.4);
          }
        });

        // Animate rigs & crowd
        animateRig(batsman, batPose, elapsed, batProgress);
        animateRig(nonStriker, nonStrikerPose, elapsed);
        animateRig(bowler, bowlPose, elapsed, bowlProgress);
        animateRig(keeper, keeperPose, elapsed);
        animateRig(umpireMain, umpPose, elapsed);
        animateRig(umpireLeg, "idle", elapsed);

        const showDugoutGlow = dugoutHovered || dugoutSpotlight;
        const showFanStandGlow = fanStandHovered || fanStandSpotlight;
        stadium.updateCrowd(elapsed, crowdExcitement, wicketCelebrate);
        stadium.updateDugoutBeacon(elapsed, showDugoutGlow);
        stadium.updateFanStandBeacon(elapsed, showFanStandGlow);
        stadium.stepStumpPhysics(dt);
        eagleBanner.update(elapsed, dt);

        // Project SRH dugout anchor (0, -0.4, 0) in dugout-local space to CSS pixels when hovered/spotlighted
        if (showDugoutGlow && !vaultOpenRef.current && container.clientWidth > 0 && container.clientHeight > 0) {
          dugoutAnchorVec.set(0, -0.4, 0);
          stadium.battingDugout.localToWorld(dugoutAnchorVec);
          dugoutAnchorVec.project(camera);
          if (dugoutAnchorVec.z <= 1) {
            emitDugoutScreenPos({
              x: (dugoutAnchorVec.x * 0.5 + 0.5) * container.clientWidth,
              y: (-dugoutAnchorVec.y * 0.5 + 0.5) * container.clientHeight,
            });
          } else {
            emitDugoutScreenPos(null);
          }
        } else {
          emitDugoutScreenPos(null);
        }

        // Project Orange Army Fan Stand anchor to CSS pixels when hovered/spotlighted
        if (showFanStandGlow && !vaultOpenRef.current && container.clientWidth > 0 && container.clientHeight > 0) {
          fanStandAnchorVec.set(0, 2.0, 0);
          stadium.fanStand.localToWorld(fanStandAnchorVec);
          fanStandAnchorVec.project(camera);
          if (fanStandAnchorVec.z <= 1) {
            emitFanStandScreenPos({
              x: (fanStandAnchorVec.x * 0.5 + 0.5) * container.clientWidth,
              y: (-fanStandAnchorVec.y * 0.5 + 0.5) * container.clientHeight,
            });
          } else {
            emitFanStandScreenPos(null);
          }
        } else {
          emitFanStandScreenPos(null);
        }

        // Project hovered 3D character (batsman / main umpire / leg umpire) head anchor to CSS pixels
        // + apply warm golden-orange interactive shine (subtle idle shimmer + bright hover glow)
        const activeHotspot = hoveredHotspot ?? hotspotSpotlight;
        const charPulse = 0.5 + 0.5 * Math.sin(elapsed * (activeHotspot ? 5.2 : 2.4));
        (["batsman", "umpire_main", "umpire_leg"] as StadiumHotspotKind[]).forEach((k) => {
          const isHov = activeHotspot === k;
          const intensity = isHov ? 0.42 + charPulse * 0.28 : 0.06 + charPulse * 0.06;
          const hex = isHov ? 0xff7a1a : 0xff9f40;
          hotspotMaterials[k].forEach((m) => {
            m.emissive.setHex(hex);
            m.emissiveIntensity = intensity;
          });
        });

        if (activeHotspot && !vaultOpenRef.current && container.clientWidth > 0 && container.clientHeight > 0) {
          const rig =
            activeHotspot === "batsman"
              ? batsman
              : activeHotspot === "umpire_main"
                ? umpireMain
                : umpireLeg;
          hotspotRing.visible = true;
          hotspotRing.position.set(rig.root.position.x, 0.16, rig.root.position.z);
          const rScale = 1.08 + charPulse * 0.12;
          hotspotRing.scale.set(rScale, rScale, 1);
          hotspotRingMat.color.setHex(0xfacc15);
          hotspotRingMat.opacity = 0.65 + charPulse * 0.25;
          hotspotLight.position.set(rig.root.position.x, 2.2, rig.root.position.z);
          hotspotLight.intensity = 6 + charPulse * 4;

          hotspotAnchorVec.set(0, 2.32, 0);
          rig.root.localToWorld(hotspotAnchorVec);
          hotspotAnchorVec.project(camera);
          if (hotspotAnchorVec.z <= 1) {
            emitHotspotPos({
              kind: activeHotspot,
              x: (hotspotAnchorVec.x * 0.5 + 0.5) * container.clientWidth,
              y: (-hotspotAnchorVec.y * 0.5 + 0.5) * container.clientHeight,
            });
          } else {
            emitHotspotPos(null);
          }
        } else {
          hotspotRing.visible = false;
          hotspotLight.intensity = 0;
          emitHotspotPos(null);
        }

        // Sync declarative vaultOpen prop with smooth ~0.9s bird's-eye camera transition
        const nextVaultOpen = Boolean(vaultOpenRef.current);
        if (nextVaultOpen !== prevVaultOpen) {
          if (nextVaultOpen) {
            startBirdsEye();
          } else {
            stopBirdsEye();
          }
        }

        // Camera control: bird's-eye transition or reset or OrbitControls
        controls.enabled = !resettingCamera && !(birdsEyeTransition?.active ?? false);
        if (birdsEyeTransition?.active) {
          birdsEyeTransition.elapsed += dt;
          const t = Math.min(birdsEyeTransition.elapsed / birdsEyeTransition.duration, 1);
          const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          camera.position.lerpVectors(birdsEyeTransition.fromPos, birdsEyeTransition.toPos, ease);
          controls.target.lerpVectors(
            birdsEyeTransition.fromTarget,
            birdsEyeTransition.toTarget,
            ease
          );
          camera.lookAt(controls.target);
          if (t >= 1) {
            camera.position.copy(birdsEyeTransition.toPos);
            controls.target.copy(birdsEyeTransition.toTarget);
            birdsEyeTransition.active = false;
            controls.enabled = true;
            controls.update();
          }
        } else if (resettingCamera) {
          const isPortrait = container.clientWidth < container.clientHeight;
          const targetCamPos = isPortrait
            ? new THREE.Vector3(6, 21, 45)
            : broadcastPos;
          const targetLookAt = isPortrait
            ? new THREE.Vector3(5, 5.5, -10)
            : broadcastTarget;
          camera.position.lerp(targetCamPos, 0.14);
          controls.target.lerp(targetLookAt, 0.14);
          camera.lookAt(controls.target);
          if (camera.position.distanceTo(targetCamPos) < 0.2) {
            camera.position.copy(targetCamPos);
            controls.target.copy(targetLookAt);
            resettingCamera = false;
          }
        } else {
          controls.update();
          // Keep camera above the stadium rim when outside the bowl so the outer wall is never exposed
          const horizDist = Math.hypot(camera.position.x, camera.position.z);
          if (horizDist > 52 && camera.position.y < 26) {
            camera.position.y = 26;
            camera.lookAt(controls.target);
          }
          // Enter stadium mode once user zooms down OR 1.5s after their first rotate/scroll
          if (!enteredStadiumRef.current) {
            const dist = camera.position.distanceTo(controls.target);
            const sinceFirstInteract =
              firstInteractAt !== null ? performance.now() - firstInteractAt : 0;
            if (dist <= 50 || camera.position.y <= 34 || sinceFirstInteract >= 1500) {
              enteredStadiumRef.current = true;
              onEnterStadiumRef.current?.();
            }
          }
          if (shakeTimer > 0) {
            shakeTimer -= dt;
            camera.position.x += (Math.random() - 0.5) * 0.4;
            camera.position.y += (Math.random() - 0.5) * 0.35;
          }
        }

        renderer.render(scene, camera);
      };

      const onResize = () => {
        if (!container) return;
        camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
        camera.updateProjectionMatrix();
        renderer.setSize(container.clientWidth, container.clientHeight);
      };
      window.addEventListener("resize", onResize);

      animate();

      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener("resize", onResize);
        if (orbitIdleTimer !== null) {
          window.clearTimeout(orbitIdleTimer);
        }
        controls.removeEventListener("start", handleOrbitStart);
        controls.removeEventListener("end", handleOrbitEnd);
        renderer.domElement.removeEventListener("pointerdown", handlePointerDown);
        renderer.domElement.removeEventListener("pointermove", handlePointerMove);
        renderer.domElement.removeEventListener("pointerup", handlePointerUp);
        renderer.domElement.removeEventListener("pointerleave", handlePointerLeave);
        container.style.cursor = "";
        controls.dispose();
        eagleBanner.dispose();
        textures.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    return <div ref={containerRef} className="h-full w-full" />;
  }
);
