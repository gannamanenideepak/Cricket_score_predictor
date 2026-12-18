import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createVoxelTextures } from "./textures";
import { buildVoxelStadium, ScoreboardState } from "./stadiumBuilder";
import { animateRig, createPlayerRig, PlayerRig, RigPose } from "./playerRig";

export type MatchEventType = "bowl" | "4" | "6" | "wicket" | "run";

export interface StadiumSceneHandle {
  updateScore: (state: ScoreboardState) => void;
  playEvent: (eventType: MatchEventType) => void;
  resetCamera: () => void;
}

interface StadiumScene3DProps {
  isNight: boolean;
  enteredStadium: boolean;
  reducedMotion: boolean;
  onEnterStadium?: () => void;
  onOrbitActiveChange?: (active: boolean) => void;
  onBallHit?: () => void;
  onEventComplete?: () => void;
}

interface VoxelParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
}

export const StadiumScene3D = forwardRef<StadiumSceneHandle, StadiumScene3DProps>(
  ({ isNight, enteredStadium, reducedMotion, onEnterStadium, onOrbitActiveChange, onBallHit, onEventComplete }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const isNightRef = useRef(isNight);
    const enteredStadiumRef = useRef(enteredStadium);
    const reducedMotionRef = useRef(reducedMotion);
    const onEnterStadiumRef = useRef(onEnterStadium);
    const onOrbitActiveChangeRef = useRef(onOrbitActiveChange);
    const onBallHitRef = useRef(onBallHit);
    const onEventCompleteRef = useRef(onEventComplete);

    isNightRef.current = isNight;
    enteredStadiumRef.current = enteredStadium;
    reducedMotionRef.current = reducedMotion;
    onEnterStadiumRef.current = onEnterStadium;
    onOrbitActiveChangeRef.current = onOrbitActiveChange;
    onBallHitRef.current = onBallHit;
    onEventCompleteRef.current = onEventComplete;

    const apiRef = useRef<{
      updateScore: (s: ScoreboardState) => void;
      playEvent: (e: MatchEventType) => void;
      resetCamera: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      updateScore: (state) => apiRef.current?.updateScore(state),
      playEvent: (eventType) => apiRef.current?.playEvent(eventType),
      resetCamera: () => apiRef.current?.resetCamera(),
    }));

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
        ? new THREE.Vector3(0, 62.0, 46.0)
        : new THREE.Vector3(0, 52.0, 40.0);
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
      controls.maxDistance = isPortraitInit ? 80 : 72; // Full stadium visible without becoming tiny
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
      const d = 52;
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
      const fielderCoords: Array<[number, number]> = [
        [-15.5, 4.2],   // Slip
        [-10.5, 10.2],  // Gully / Point
        [-1.5, 11.5],   // Cover
        [7.5, 7.5],     // Mid-Off
        [8.0, -7.2],    // Mid-On
        [2.5, -10.8],   // Mid-Wicket
        [-8.5, -12.2],  // Square Leg
        [-21.0, -14.5], // Fine Leg
        [24.5, -13.5],  // Deep Long-On / Long-Off
      ];
      const fielders: PlayerRig[] = fielderCoords.map(([fx, fz]) => {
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

      // Particle burst pool
      const particles: VoxelParticle[] = [];
      const partGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
      const spawnParticles = (pos: THREE.Vector3, count: number, colorHex: number) => {
        const mat = new THREE.MeshBasicMaterial({ color: colorHex });
        for (let i = 0; i < count; i++) {
          const m = new THREE.Mesh(partGeo, mat);
          m.position.copy(pos);
          scene.add(m);
          particles.push({
            mesh: m,
            vel: new THREE.Vector3(
              (Math.random() - 0.5) * 12,
              3 + Math.random() * 9,
              (Math.random() - 0.5) * 12
            ),
            life: 1.1 + Math.random() * 0.6,
          });
        }
      };

      // Event animation state
      let activeEvent: MatchEventType | null = null;
      let eventTime = 0;
      let hitTriggered = false;
      let bounceTriggered = false;
      let crowdExcitement = 0;
      let shakeTimer = 0;
      let shotChoice: "drive" | "pull" | "lofted" = "drive";
      let ballStart = new THREE.Vector3();
      let ballEnd = new THREE.Vector3();

      let resettingCamera = false;

      apiRef.current = {
        updateScore: (state) => {
          stadium.updateScoreboard(state);
        },
        resetCamera: () => {
          resettingCamera = true;
        },
        playEvent: (ev) => {
          if (reducedMotionRef.current) {
            onEventCompleteRef.current?.();
            return;
          }
          stadium.resetStumps();
          activeEvent = ev;
          eventTime = 0;
          hitTriggered = false;
          bounceTriggered = false;
          crowdExcitement = 0;
          shotChoice =
            ev === "6" ? "lofted" : ev === "4" ? (Math.random() > 0.5 ? "drive" : "pull") : "drive";

          if (ev === "run") {
            ballMesh.visible = false;
          } else {
            bowler.root.position.set(16.5, 0.14, 0);
            batsman.root.position.set(-8.6, 0.14, 0.2);
            nonStriker.root.position.set(9.8, 0.14, -1.4);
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
        let umpPose: RigPose = "idle";
        let fielderPose: RigPose = "idle";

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
              const bx = THREE.MathUtils.lerp(9.8, -8.2, p);
              // Bounce at pitch midpoint (-4.5)
              const by =
                p < 0.65
                  ? THREE.MathUtils.lerp(1.6, 0.22, p / 0.65)
                  : Math.sin(((p - 0.65) / 0.35) * Math.PI) * 0.9 + 0.25;
              ballMesh.position.set(bx, by, 0.1);
              if (p > 0.64 && !bounceTriggered) {
                bounceTriggered = true;
                spawnParticles(new THREE.Vector3(-4.5, 0.2, 0.1), 5, 0xd9bc88);
              }
              if (Math.random() < 0.45) {
                spawnParticles(ballMesh.position, 1, 0xfef08a);
              }
            }
            // 1.45..2.85s: Shot / Wicket / Reaction
            else if (eventTime < 2.9) {
              const p = (eventTime - 1.45) / 1.45;
              if (!hitTriggered) {
                hitTriggered = true;
                if (activeEvent === "wicket") {
                  stadium.scatterLeftStumps();
                  spawnParticles(new THREE.Vector3(-11, 1.0, 0), 18, 0xfacc15);
                  crowdExcitement = 0.7;
                  shakeTimer = 0.25;
                } else {
                  onBallHitRef.current?.();
                  ballStart.set(-8.2, 1.0, 0.2);
                  if (activeEvent === "6") {
                    ballEnd.set(22, 13, -32);
                    crowdExcitement = 1.0;
                    shakeTimer = 0.45;
                    spawnParticles(new THREE.Vector3(-8.2, 1.1, 0.2), 14, 0xfacc15);
                  } else if (activeEvent === "4") {
                    ballEnd.set(34, 0.35, -18);
                    crowdExcitement = 0.85;
                    shakeTimer = 0.28;
                    spawnParticles(new THREE.Vector3(-8.2, 1.0, 0.2), 10, 0x4ade80);
                  } else {
                    ballEnd.set(6, 0.3, -12);
                    crowdExcitement = 0.25;
                  }
                }
              }

              if (activeEvent === "wicket") {
                ballMesh.visible = false;
                batPose = "out_droop";
                bowlPose = "celebrate";
                fielderPose = "celebrate";
                umpPose = "out_signal";
              } else {
                batPose = p < 0.35 ? shotChoice : "celebrate";
                ballMesh.position.lerpVectors(ballStart, ballEnd, Math.min(p * 1.2, 1));
                if (activeEvent === "6") {
                  ballMesh.position.y += Math.sin(Math.min(p * 1.2, 1) * Math.PI) * 9;
                  if (p > 0.8 && Math.random() < 0.3) {
                    spawnParticles(ballMesh.position, 6, 0xfacc15);
                  }
                }
                if (activeEvent === "4") {
                  umpPose = "four_signal";
                } else if (activeEvent === "6") {
                  umpPose = "six_signal";
                }
              }
            } else {
              // End event
              ballMesh.visible = false;
              bowler.root.position.set(14.5, 0.14, 0);
              nonStriker.root.position.set(9.8, 0.14, -1.4);
              stadium.resetStumps();
              crowdExcitement = 0;
              activeEvent = null;
              onEventCompleteRef.current?.();
            }
          }
        }

        // Animate rigs & crowd
        animateRig(batsman, batPose, elapsed);
        animateRig(nonStriker, nonStrikerPose, elapsed);
        animateRig(bowler, bowlPose, elapsed);
        animateRig(keeper, "idle", elapsed);
        animateRig(umpireMain, umpPose, elapsed);
        animateRig(umpireLeg, "idle", elapsed);
        fielders.forEach((f, i) => animateRig(f, fielderPose, elapsed + i * 0.4));

        stadium.updateCrowd(elapsed, crowdExcitement);
        stadium.stepStumpPhysics(dt);

        // Step particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.vel.y -= 16 * dt;
          pt.mesh.position.addScaledVector(pt.vel, dt);
          pt.life -= dt;
          if (pt.life <= 0) {
            scene.remove(pt.mesh);
            particles.splice(i, 1);
          }
        }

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
          if (horizDist > 42 && camera.position.y < 23) {
            camera.position.y = 23;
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
