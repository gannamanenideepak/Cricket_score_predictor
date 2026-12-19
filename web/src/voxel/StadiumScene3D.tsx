import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createVoxelTextures } from "./textures";
import { buildVoxelStadium, ScoreboardState } from "./stadiumBuilder";
import { animateRig, createPlayerRig, PlayerRig, RigPose } from "./playerRig";
import type { CricketFormat } from "../types/cricket";

export type MatchEventType = "bowl" | "4" | "6" | "wicket" | "run" | "dot" | "discuss";
export type WicketKind = "bowled" | "keeper_catch" | "fielder_catch" | "run_out";

export interface StadiumSceneHandle {
  updateScore: (state: ScoreboardState) => void;
  playEvent: (eventType: MatchEventType, wicketMode?: WicketKind) => void;
  resetCamera: () => void;
  updateMatchContext: (overs: number, format: CricketFormat) => void;
}

interface StadiumScene3DProps {
  isNight: boolean;
  enteredStadium: boolean;
  reducedMotion: boolean;
  overs?: number;
  format?: CricketFormat;
  onEnterStadium?: () => void;
  onOrbitActiveChange?: (active: boolean) => void;
  onBallHit?: () => void;
  onEventComplete?: () => void;
}

export const StadiumScene3D = forwardRef<StadiumSceneHandle, StadiumScene3DProps>(
  (
    {
      isNight,
      enteredStadium,
      reducedMotion,
      overs = 15.4,
      format = "ipl",
      onEnterStadium,
      onOrbitActiveChange,
      onBallHit,
      onEventComplete,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const isNightRef = useRef(isNight);
    const enteredStadiumRef = useRef(enteredStadium);
    const reducedMotionRef = useRef(reducedMotion);
    const oversRef = useRef(overs);
    const formatRef = useRef<CricketFormat>(format);
    const onEnterStadiumRef = useRef(onEnterStadium);
    const onOrbitActiveChangeRef = useRef(onOrbitActiveChange);
    const onBallHitRef = useRef(onBallHit);
    const onEventCompleteRef = useRef(onEventComplete);

    isNightRef.current = isNight;
    enteredStadiumRef.current = enteredStadium;
    reducedMotionRef.current = reducedMotion;
    oversRef.current = overs;
    formatRef.current = format;
    onEnterStadiumRef.current = onEnterStadium;
    onOrbitActiveChangeRef.current = onOrbitActiveChange;
    onBallHitRef.current = onBallHit;
    onEventCompleteRef.current = onEventComplete;

    const apiRef = useRef<{
      updateScore: (s: ScoreboardState) => void;
      playEvent: (e: MatchEventType, wicketMode?: WicketKind) => void;
      resetCamera: () => void;
      updateMatchContext: (overs: number, format: CricketFormat) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      updateScore: (state) => apiRef.current?.updateScore(state),
      playEvent: (eventType, wicketMode) => apiRef.current?.playEvent(eventType, wicketMode),
      resetCamera: () => apiRef.current?.resetCamera(),
      updateMatchContext: (ov, fmt) => apiRef.current?.updateMatchContext(ov, fmt),
    }));

    useEffect(() => {
      apiRef.current?.updateMatchContext(overs, format);
    }, [overs, format]);

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const isMobile = container.clientWidth < 768;
      const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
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
      const handleOrbitStart = () => {
        resettingCamera = false;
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

      // Build articulated Minecraft player rigs
      const batsman = createPlayerRig("batsman", textures.srhShirt);
      batsman.root.position.set(-8.6, 0.14, 0.2);
      batsman.root.rotation.y = Math.PI * 0.5; // face +X (right)

      const nonStriker = createPlayerRig("nonstriker", textures.srhShirt);
      nonStriker.root.position.set(9.8, 0.14, -1.4);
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
      type DeliveryLength = "yorker" | "full" | "good" | "short";
      let deliveryLength: DeliveryLength = "good";
      let bounceX = -3.6;
      let bounceZ = 0.05;
      let batContactY = 0.95;
      let batZ = 0.05;
      let shotRad = 0;
      let sixPeakY = 13;
      let shotChoice: "drive" | "pull" | "lofted" = "drive";
      let wicketKind: WicketKind = "bowled";
      let runOutStumpsBroken = false;
      let wicketBatMood: "sad" | "angry" = "sad";
      let dotKind: "block" | "play_and_miss" = "block";
      let ballStart = new THREE.Vector3();
      let ballEnd = new THREE.Vector3();
      let activeFielderIdx = 2;
      let fielderMid = new THREE.Vector3();

      let resettingCamera = false;

      const resetEventState = (bowlerX = 14.5) => {
        ballMesh.visible = false;
        shakeTimer = 0;
        crowdExcitement = 0;
        wicketCelebrate = false;
        runOutStumpsBroken = false;
        stadium.resetStumps();
        bowler.root.position.set(bowlerX, 0.14, 0);
        bowler.root.rotation.set(0, -Math.PI * 0.5, 0);
        keeper.root.position.set(-13.2, 0.14, 0);
        keeper.root.rotation.set(0, Math.PI * 0.5, 0);
        batsman.root.position.set(-8.6, 0.14, 0.2);
        nonStriker.root.position.set(9.8, 0.14, -1.4);
      };

      apiRef.current = {
        updateScore: (state) => {
          stadium.updateScoreboard(state);
        },
        resetCamera: () => {
          resettingCamera = true;
        },
        updateMatchContext: (ov, fmt) => {
          oversRef.current = ov;
          formatRef.current = fmt;
          const coords = getFieldCoords(ov, fmt);
          coords.forEach(([fx, fz], idx) => {
            fielderTargets[idx].set(fx, 0.08, fz);
          });
        },
        playEvent: (ev, wicketMode) => {
          if (reducedMotionRef.current) {
            activeEvent = null;
            resetEventState(14.5);
            onEventCompleteRef.current?.();
            return;
          }
          resetEventState(ev === "run" || ev === "discuss" ? 14.5 : 16.5);
          activeEvent = ev;
          eventTime = 0;
          hitTriggered = false;
          const lengths: { kind: DeliveryLength; x: number; y: number }[] = [
            { kind: "yorker", x: -7.6, y: 0.32 },
            { kind: "full", x: -5.6, y: 0.62 },
            { kind: "good", x: -3.6, y: 0.95 },
            { kind: "short", x: -1.4, y: 1.38 },
          ];
          const lenPick = lengths[Math.floor(Math.random() * lengths.length)];
          deliveryLength = lenPick.kind;
          bounceX = lenPick.x;
          batContactY = lenPick.y;

          const lineOptions = [0.55, 0.05, -0.45]; // off (+Z), middle, leg (-Z)
          const lineBaseZ = lineOptions[Math.floor(Math.random() * lineOptions.length)];
          const swingZ = (Math.random() - 0.5) * 0.22;
          const seamZ = (Math.random() - 0.5) * 0.16;
          bounceZ = lineBaseZ + swingZ;
          batZ = bounceZ + seamZ;

          let deg: number;
          if (deliveryLength === "short" || bounceZ < -0.2) {
            deg = -25 - Math.random() * 120; // -25° to -145° (pull/flick/sweep/fine leg, -Z)
          } else if (bounceZ > 0.2) {
            deg = 20 + Math.random() * 85; // +20° to +105° (cover drive/extra cover/square cut, +Z)
          } else {
            deg = -25 + Math.random() * 50; // -25° to +25° (straight drive/long-off/long-on, +X)
          }
          shotRad = THREE.MathUtils.degToRad(deg);
          sixPeakY = 11 + Math.random() * 5; // 11..16

          shotChoice =
            ev === "6"
              ? "lofted"
              : deliveryLength === "short" || bounceZ < -0.2
                ? "pull"
                : "drive";

          if (ev === "wicket") {
            activeFielderIdx = Math.floor(Math.random() * fielders.length);
            if (wicketMode) {
              wicketKind = wicketMode;
            } else {
              const r = Math.random();
              wicketKind =
                r < 0.25 ? "bowled" : r < 0.5 ? "keeper_catch" : r < 0.75 ? "fielder_catch" : "run_out";
            }
            wicketBatMood = Math.random() > 0.35 ? "sad" : "angry";
          } else if (ev === "dot") {
            dotKind = Math.random() > 0.45 ? "block" : "play_and_miss";
          }
        },
      };

      const clock = new THREE.Clock();
      let rafId = 0;

      const animate = () => {
        rafId = window.requestAnimationFrame(animate);
        const dt = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.elapsedTime;
        const night = isNightRef.current;

        // Day / Night atmosphere
        scene.background = new THREE.Color(night ? 0x070d1f : 0x5aaeff);
        scene.fog = new THREE.FogExp2(night ? 0x070d1f : 0x9bd2ff, night ? 0.0042 : 0.0014);
        hemiLight.intensity = night ? 0.58 : 1.18;
        sunLight.intensity = night ? 0.3 : 1.85;
        stadium.updateAtmosphere(elapsed, night);

        // Default poses
        let batPose: RigPose = "idle";
        let nonStrikerPose: RigPose = "idle";
        let bowlPose: RigPose = "idle";
        let keeperPose: RigPose = "idle";
        let umpPose: RigPose = "idle";
        let fielderPose: RigPose = "idle";
        let huddleOverride = false;

        if (reducedMotionRef.current && activeEvent) {
          activeEvent = null;
          resetEventState(14.5);
          onEventCompleteRef.current?.();
        }

        if (activeEvent) {
          eventTime += dt;

          if (activeEvent === "run") {
            const p = Math.min(eventTime / 1.4, 1);
            batPose = "run";
            nonStrikerPose = "run";
            batsman.root.position.x = THREE.MathUtils.lerp(-8.6, 8.6, p);
            nonStriker.root.position.x = THREE.MathUtils.lerp(9.8, -8.6, p);
            if (p >= 1) {
              batsman.root.position.set(-8.6, 0.14, 0.2);
              nonStriker.root.position.set(9.8, 0.14, -1.4);
              activeEvent = null;
              onEventCompleteRef.current?.();
            }
          } else if (activeEvent === "discuss") {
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
            // 0..0.85s: Bowler run-up + non-striker backs up
            if (eventTime < 0.85) {
              const p = eventTime / 0.85;
              bowlPose = "run";
              bowler.root.position.x = THREE.MathUtils.lerp(16.5, 10.2, p);
              nonStrikerPose = "run";
              nonStriker.root.position.x = THREE.MathUtils.lerp(9.8, 7.6, p);
            }
            // 0.85..1.45s: Delivery & ball travels to batsman
            else if (eventTime < 1.45) {
              const p = (eventTime - 0.85) / 0.6;
              bowlPose = "bowl";
              ballMesh.visible = true;
              const bounceP = (9.8 - bounceX) / 18.0; // 9.8 -> -8.2 = 18.0m
              let bx: number;
              let by: number;
              let bz: number;
              if (p < bounceP) {
                const u = p / bounceP;
                bx = THREE.MathUtils.lerp(9.8, bounceX, u);
                bz = THREE.MathUtils.lerp(0.1, bounceZ, Math.pow(u, 1.35));
                by = THREE.MathUtils.lerp(1.85, 0.18, u) + 0.42 * u * (1 - u);
              } else {
                const v = (p - bounceP) / (1 - bounceP);
                bx = THREE.MathUtils.lerp(bounceX, -8.2, v);
                bz = THREE.MathUtils.lerp(bounceZ, batZ, v);
                const corArc = deliveryLength === "yorker" || deliveryLength === "full" ? 0.12 : 0.28;
                by = THREE.MathUtils.lerp(0.18, batContactY, v) + corArc * v * (1 - v);
              }
              ballMesh.position.set(bx, by, bz);
            }
            // 1.45..2.9s: Shot / Dot / Wicket / Reaction
            else if (eventTime < 2.9) {
              const p = (eventTime - 1.45) / 1.45;
              if (!hitTriggered) {
                hitTriggered = true;
                if (activeEvent === "wicket") {
                  if (wicketKind === "bowled") {
                    wicketCelebrate = true;
                    crowdExcitement = 0.75;
                    shakeTimer = 0.25;
                    stadium.scatterLeftStumps();
                  } else if (wicketKind === "keeper_catch") {
                    crowdExcitement = 0.2;
                    onBallHitRef.current?.();
                    ballStart.set(-8.2, batContactY, batZ);
                    ballEnd.set(-13.2, 0.9, 2.0);
                  } else if (wicketKind === "run_out") {
                    crowdExcitement = 0.2;
                    onBallHitRef.current?.();
                    ballStart.set(-8.2, batContactY, batZ);
                    fielderMid.copy(fielders[activeFielderIdx].root.position).setY(1.2);
                    ballEnd.set(-10.5, 0.85, 0);
                  } else {
                    crowdExcitement = 0.2;
                    onBallHitRef.current?.();
                    ballStart.set(-8.2, batContactY, batZ);
                    ballEnd.copy(fielders[activeFielderIdx].root.position).setY(1.2);
                  }
                } else if (activeEvent === "dot") {
                  ballStart.set(-8.2, batContactY, batZ);
                  if (dotKind === "block") {
                    onBallHitRef.current?.();
                    ballEnd.set(-6.6, 0.22, 0.5);
                  } else {
                    ballEnd.set(-13.2, 0.9, 0.1);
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
                    crowdExcitement = 0.85;
                    shakeTimer = 0.28;
                  } else {
                    const r = 14 + Math.random() * 8;
                    ballEnd.set(Math.cos(shotRad) * r, 0.25, Math.sin(shotRad) * r);
                    crowdExcitement = 0.25;
                  }
                }
              }

              if (activeEvent === "wicket") {
                if (wicketKind === "bowled") {
                  batPose = wicketBatMood;
                  bowlPose = "celebrate";
                  fielderPose = "celebrate";
                  umpPose = "out_signal";
                  ballMesh.visible = false;
                } else if (wicketKind === "keeper_catch") {
                  const catchP = 0.5;
                  const cp = Math.min(p / catchP, 1);
                  ballMesh.visible = p < catchP + 0.03;
                  ballMesh.position.lerpVectors(ballStart, ballEnd, cp);
                  ballMesh.position.y += Math.sin(cp * Math.PI) * 0.6;
                  keeper.root.position.z = THREE.MathUtils.lerp(0, 2.0, cp);
                  if (p < catchP) {
                    batPose = p < 0.28 ? shotChoice : "idle";
                    keeperPose = "dive";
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
                  }
                } else if (wicketKind === "run_out") {
                  const throwStartP = 0.28;
                  const impactP = 0.62;
                  const rp = Math.min(p / impactP, 1);
                  batsman.root.position.x = THREE.MathUtils.lerp(-8.6, 1.5, rp);
                  nonStriker.root.position.x = THREE.MathUtils.lerp(7.6, -1.5, rp);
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
                    batPose = p < 0.28 ? shotChoice : "idle";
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
                  }
                }
              } else if (activeEvent === "dot") {
                batPose = dotKind === "block" ? "block" : p < 0.4 ? "drive" : "idle";
                const dp = Math.min(p * 1.6, 1);
                ballMesh.visible = dotKind === "block" || p < 0.55;
                ballMesh.position.lerpVectors(ballStart, ballEnd, dp);
                if (dotKind === "play_and_miss" && p > 0.45) {
                  bowlPose = "angry";
                }
              } else {
                batPose = p < 0.35 ? shotChoice : activeEvent === "6" ? "celebrate" : "idle";
                if (activeEvent === "4") {
                  const t = Math.min(p * 1.15, 1);
                  const easeOut = 1 - (1 - t) * (1 - t);
                  ballMesh.position.lerpVectors(ballStart, ballEnd, easeOut);
                  if (t < 0.28) {
                    ballMesh.position.y += Math.sin((t / 0.28) * Math.PI) * 0.55;
                  } else if (t < 0.5) {
                    ballMesh.position.y += Math.sin(((t - 0.28) / 0.22) * Math.PI) * 0.16;
                  }
                  umpPose = "four_signal";
                } else if (activeEvent === "6") {
                  const t = Math.min(p * 1.15, 1);
                  ballMesh.position.lerpVectors(ballStart, ballEnd, t);
                  const baseAvgY = 0.5 * (ballStart.y + ballEnd.y);
                  ballMesh.position.y += 4 * (sixPeakY - baseAvgY) * t * (1 - t);
                  if (p > 0.45) {
                    bowlPose = "angry";
                  }
                  umpPose = "six_signal";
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
        }

        // Smoothly move fielders toward Powerplay / Non-Powerplay targets
        fielders.forEach((f, i) => {
          if (huddleOverride && (i === 2 || i === 4)) {
            return;
          }
          const target = fielderTargets[i];
          const dist = f.root.position.distanceTo(target);
          if (dist > 0.15) {
            f.root.position.lerp(target, Math.min(1, dt * 3.5));
            f.root.lookAt(target);
            animateRig(f, "run", elapsed + i * 0.4);
          } else {
            let pose: RigPose = fielderPose;
            if (
              activeEvent === "wicket" &&
              i === activeFielderIdx &&
              eventTime >= 1.45 &&
              eventTime < 2.9
            ) {
              const wp = (eventTime - 1.45) / 1.45;
              if (wicketKind === "fielder_catch" && wp < 0.72) {
                f.root.lookAt(ballMesh.position.x, 0.08, ballMesh.position.z);
                pose = wp > 0.56 ? "dive" : "idle";
              } else if (wicketKind === "run_out" && wp < 0.62) {
                f.root.lookAt(
                  wp < 0.28 ? ballMesh.position.x : -10.5,
                  0.08,
                  wp < 0.28 ? ballMesh.position.z : 0
                );
                pose = wp >= 0.28 && wp < 0.42 ? "bowl" : "idle";
              } else {
                f.root.lookAt(-8.6, 0.08, 0.2);
              }
            } else {
              f.root.lookAt(-8.6, 0.08, 0.2);
            }
            animateRig(f, pose, elapsed + i * 0.4);
          }
        });

        // Animate rigs & crowd
        animateRig(batsman, batPose, elapsed);
        animateRig(nonStriker, nonStrikerPose, elapsed);
        animateRig(bowler, bowlPose, elapsed);
        animateRig(keeper, keeperPose, elapsed);
        animateRig(umpireMain, umpPose, elapsed);
        animateRig(umpireLeg, "idle", elapsed);

        stadium.updateCrowd(elapsed, crowdExcitement, wicketCelebrate);
        stadium.stepStumpPhysics(dt);

        // Camera control: OrbitControls always active unless resetting to Pitch View
        controls.enabled = !resettingCamera;
        if (resettingCamera) {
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
          // Smoothly enter stadium mode once the user zooms down to stadium level
          if (!enteredStadiumRef.current) {
            const dist = camera.position.distanceTo(controls.target);
            if (dist <= 50 || camera.position.y <= 34) {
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
        controls.dispose();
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
