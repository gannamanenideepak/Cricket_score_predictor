import React, { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface RealCricketModeProps {
  onClose: () => void;
  reducedMotion?: boolean;
}

type DeliveryType = "yorker" | "good" | "bouncer" | "spin";
type ShotType = "cover" | "pull" | "loft" | "sweep";
type Phase = "ready" | "runup" | "flight" | "hit" | "result" | "gameover";

interface DeliverySpec {
  type: DeliveryType;
  label: string;
  speedKmh: number;
  bounceZ: number; // -10 (bowler) to +10 (batter)
  bounceX: number;
  targetX: number;
  targetY: number; // height at batter crease
  flightDurationMs: number;
  idealShots: ShotType[];
  markerColor: number;
}

const DELIVERY_SPECS: Record<DeliveryType, Omit<DeliverySpec, "bounceX" | "targetX">> = {
  yorker: {
    type: "yorker",
    label: "YORKER",
    speedKmh: 146,
    bounceZ: 7.4,
    targetY: 0.22,
    flightDurationMs: 980,
    idealShots: ["cover", "sweep", "loft"],
    markerColor: 0xef4444,
  },
  good: {
    type: "good",
    label: "GOOD LENGTH",
    speedKmh: 138,
    bounceZ: 2.8,
    targetY: 0.85,
    flightDurationMs: 1080,
    idealShots: ["cover", "loft"],
    markerColor: 0xfacc15,
  },
  bouncer: {
    type: "bouncer",
    label: "BOUNCER",
    speedKmh: 144,
    bounceZ: -2.2,
    targetY: 1.55,
    flightDurationMs: 1020,
    idealShots: ["pull"],
    markerColor: 0xf97316,
  },
  spin: {
    type: "spin",
    label: "SPIN TURN",
    speedKmh: 86,
    bounceZ: 4.5,
    targetY: 0.72,
    flightDurationMs: 1360,
    idealShots: ["sweep", "loft", "cover"],
    markerColor: 0x38bdf8,
  },
};

const SHOT_INFO: Record<
  ShotType,
  { label: string; keyHint: string; bestAgainst: string }
> = {
  cover: { label: "Cover Drive", keyHint: "→ / D", bestAgainst: "Good / Yorker" },
  pull: { label: "Pull Shot", keyHint: "← / A", bestAgainst: "Bouncer" },
  loft: { label: "Straight Loft", keyHint: "↑ / W", bestAgainst: "Good / Spin" },
  sweep: { label: "Sweep", keyHint: "↓ / S", bestAgainst: "Spin / Yorker" },
};

function createDelivery(): DeliverySpec {
  const types: DeliveryType[] = ["yorker", "good", "bouncer", "spin"];
  const type = types[Math.floor(Math.random() * types.length)];
  const base = DELIVERY_SPECS[type];
  const bounceX =
    type === "spin" ? (Math.random() < 0.5 ? 0.55 : -0.45) : (Math.random() - 0.5) * 0.5;
  const targetX =
    type === "spin"
      ? bounceX + (bounceX > 0 ? -0.55 : 0.55)
      : bounceX + (Math.random() - 0.5) * 0.25;
  return { ...base, bounceX, targetX };
}

/** Tiny self-contained Web Audio arcade feedback (bat crack / wicket / cheer) */
function playArcadeSfx(kind: "bat" | "six" | "wicket") {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (kind === "bat") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.09);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === "six") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.18);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.26);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.29);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Ignore audio errors when blocked
  }
}

const MAX_WICKETS = 3;

export const RealCricketMode: React.FC<RealCricketModeProps> = ({
  onClose,
  reducedMotion = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [runs, setRuns] = useState(0);
  const [balls, setBalls] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [lastResults, setLastResults] = useState<string[]>([]);
  const [selectedShot, setSelectedShot] = useState<ShotType>("cover");
  const [phase, setPhase] = useState<Phase>("ready");
  const [delivery, setDelivery] = useState<DeliverySpec>(() => createDelivery());
  const [timingProgress, setTimingProgress] = useState(0); // 0..1
  const [banner, setBanner] = useState<{ text: string; tone: string }>({
    text: "SELECT SHOT & PRESS SPACE TO HIT",
    tone: "text-amber-300",
  });

  // Mutable refs for 60fps Three.js loop
  const gameRef = useRef({
    phase: "ready" as Phase,
    delivery: createDelivery(),
    selectedShot: "cover" as ShotType,
    phaseStart: performance.now(),
    hitVel: new THREE.Vector3(),
    hitPos: new THREE.Vector3(),
    batSwingTime: -1,
    stumpsBroken: false,
    wickets: 0,
  });

  useEffect(() => {
    gameRef.current.selectedShot = selectedShot;
  }, [selectedShot]);

  const startNextBall = useCallback(() => {
    const nextDel = createDelivery();
    gameRef.current.delivery = nextDel;
    gameRef.current.phase = "runup";
    gameRef.current.phaseStart = performance.now();
    gameRef.current.batSwingTime = -1;
    gameRef.current.stumpsBroken = false;
    setDelivery(nextDel);
    setPhase("runup");
    setTimingProgress(0);
    setBanner({
      text: `${nextDel.label} · ${nextDel.speedKmh} KM/H — GET READY!`,
      tone: "text-cyan-300",
    });
  }, []);

  const resetMatch = useCallback(() => {
    setRuns(0);
    setBalls(0);
    setWickets(0);
    setLastResults([]);
    gameRef.current.wickets = 0;
    startNextBall();
  }, [startNextBall]);

  const resolveOutcome = useCallback(
    (
      outcomeRuns: number,
      isWicket: boolean,
      label: string,
      tone: string,
      shotVec: THREE.Vector3
    ) => {
      const g = gameRef.current;
      g.phase = isWicket && g.wickets + 1 >= MAX_WICKETS ? "gameover" : "hit";
      g.phaseStart = performance.now();
      g.hitVel.copy(shotVec);

      setBalls((b) => b + 1);
      if (isWicket) {
        g.stumpsBroken = true;
        g.wickets += 1;
        setWickets(g.wickets);
        setLastResults((r) => [...r.slice(-5), "W"]);
        playArcadeSfx("wicket");
      } else {
        setRuns((r) => r + outcomeRuns);
        setLastResults((r) => [
          ...r.slice(-5),
          outcomeRuns === 0 ? "•" : String(outcomeRuns),
        ]);
        playArcadeSfx(outcomeRuns >= 4 ? "six" : "bat");
      }

      setBanner({ text: label, tone });
      setPhase(g.phase);
    },
    []
  );

  const swingBat = useCallback(() => {
    const g = gameRef.current;
    if (g.phase === "ready") {
      startNextBall();
      return;
    }
    if (g.phase !== "flight") return;

    const elapsed = performance.now() - g.phaseStart;
    const progress = elapsed / g.delivery.flightDurationMs;
    g.batSwingTime = performance.now();

    // Sweet spot is around progress 0.80 .. 0.96
    const idealCenter = 0.88;
    const diff = Math.abs(progress - idealCenter);
    const shot = g.selectedShot;
    const idealMatch = g.delivery.idealShots.includes(shot);

    // Direction vector for ball flight back down the ground
    const dirMap: Record<ShotType, THREE.Vector3> = {
      cover: new THREE.Vector3(14, 7, -26),
      pull: new THREE.Vector3(-16, 9, -24),
      loft: new THREE.Vector3(0.5, 15, -30),
      sweep: new THREE.Vector3(-14, 4, -22),
    };
    const baseVec = dirMap[shot].clone();

    if (diff <= 0.07 && idealMatch) {
      resolveOutcome(6, false, "MAXIMUM SIX! PERFECT TIMING!", "text-yellow-300", baseVec.multiplyScalar(1.35));
    } else if (diff <= 0.13 && idealMatch) {
      resolveOutcome(4, false, "CRACKING FOUR! GREAT SHOT!", "text-emerald-300", baseVec.multiplyScalar(1.05));
    } else if (diff <= 0.16) {
      const scored = idealMatch ? 2 : 1;
      resolveOutcome(
        scored,
        false,
        `${scored} RUN${scored > 1 ? "S" : ""} — TIMED INTO THE GAP`,
        "text-sky-300",
        baseVec.multiplyScalar(0.68)
      );
    } else if (diff <= 0.24) {
      resolveOutcome(0, false, "DOT BALL — EARLY/LATE SWING", "text-slate-300", new THREE.Vector3(2, 2, -6));
    } else {
      resolveOutcome(
        0,
        true,
        progress < idealCenter ? "CAUGHT! WAY TOO EARLY!" : "BOWLED! TOO LATE!",
        "text-rose-400",
        new THREE.Vector3(0, 1, 6)
      );
    }
  }, [resolveOutcome, startNextBall]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      const k = e.key.toLowerCase();
      if (e.key === "ArrowRight" || k === "d") setSelectedShot("cover");
      else if (e.key === "ArrowLeft" || k === "a") setSelectedShot("pull");
      else if (e.key === "ArrowUp" || k === "w") setSelectedShot("loft");
      else if (e.key === "ArrowDown" || k === "s") setSelectedShot("sweep");
      else if (e.key === " ") {
        e.preventDefault();
        swingBat();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, swingBat]);

  // Three.js Broadcast Night Stadium Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060a17);
    scene.fog = new THREE.FogExp2(0x060a17, 0.0085);

    const camera = new THREE.PerspectiveCamera(
      54,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      220
    );
    // Behind-the-stumps / first-person batting view looking down the pitch
    camera.position.set(0, 1.85, 11.4);
    camera.lookAt(0, 0.85, -10);

    const renderer = new THREE.WebGLRenderer({ antialias: !reducedMotion });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    // Lighting — High-contrast floodlit night stadium
    scene.add(new THREE.AmbientLight(0x93c5fd, 0.55));
    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.35);
    keyLight.position.set(18, 32, 16);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-20, 22, -24);
    scene.add(rimLight);

    // Outfield Grass (mowed rings)
    const outerGrass = new THREE.Mesh(
      new THREE.CircleGeometry(72, 64),
      new THREE.MeshLambertMaterial({ color: 0x14532d })
    );
    outerGrass.rotation.x = -Math.PI / 2;
    scene.add(outerGrass);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(18, 36, 64),
      new THREE.MeshLambertMaterial({ color: 0x166534 })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.01;
    scene.add(innerRing);

    // Boundary rope (glowing white/cyan)
    const boundary = new THREE.Mesh(
      new THREE.RingGeometry(56, 56.7, 72),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    boundary.rotation.x = -Math.PI / 2;
    boundary.position.y = 0.03;
    scene.add(boundary);

    // Stadium bowl silhouette + floodlight towers
    const bowl = new THREE.Mesh(
      new THREE.CylinderGeometry(74, 68, 18, 48, 1, true),
      new THREE.MeshLambertMaterial({ color: 0x1e293b, side: THREE.BackSide })
    );
    bowl.position.y = 8;
    scene.add(bowl);

    // 4 Floodlight Towers
    const towerMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
    for (const [tx, tz] of [
      [-48, -42],
      [48, -42],
      [-52, 24],
      [52, 24],
    ]) {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(2, 34, 2), towerMat);
      pole.position.set(tx, 17, tz);
      scene.add(pole);
      const head = new THREE.Mesh(new THREE.BoxGeometry(7, 3.2, 1.5), bulbMat);
      head.position.set(tx, 34, tz);
      head.lookAt(0, 0, 0);
      scene.add(head);
    }

    // 22-yard Pitch (z from -10 to +10)
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 22),
      new THREE.MeshLambertMaterial({ color: 0xd6bc8b })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0.02;
    scene.add(pitch);

    // Crease lines
    const creaseMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const cz of [-10, -8.8, 8.8, 10]) {
      const line = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.08), creaseMat);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.03, cz);
      scene.add(line);
    }

    // Bowler-end stumps (z = -10)
    const stumpMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    for (const sx of [-0.18, 0, 0.18]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.75, 8), stumpMat);
      s.position.set(sx, 0.375, -10);
      scene.add(s);
    }

    // Batter-end stumps (z = +10) — animated if bowled
    const batterStumps: THREE.Mesh[] = [];
    for (const sx of [-0.18, 0, 0.18]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8), stumpMat);
      s.position.set(sx, 0.36, 10);
      scene.add(s);
      batterStumps.push(s);
    }

    // Delivery Bounce Marker on Pitch
    const markerGeo = new THREE.RingGeometry(0.18, 0.32, 24);
    const markerMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    });
    const bounceMarker = new THREE.Mesh(markerGeo, markerMat);
    bounceMarker.rotation.x = -Math.PI / 2;
    bounceMarker.position.y = 0.04;
    bounceMarker.visible = false;
    scene.add(bounceMarker);

    // Bowler Character (articulated arcade figure)
    const bowlerGroup = new THREE.Group();
    const jerseyMat = new THREE.MeshLambertMaterial({ color: 0xe11d48 });
    const pantsMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const skinMat = new THREE.MeshLambertMaterial({ color: 0xfdba74 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.32), jerseyMat);
    torso.position.y = 1.15;
    bowlerGroup.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
    head.position.y = 1.72;
    bowlerGroup.add(head);

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.22), pantsMat);
    legL.position.set(-0.15, 0.4, 0);
    const legR = legL.clone();
    legR.position.set(0.15, 0.4, 0);
    bowlerGroup.add(legL, legR);

    const armR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.16), skinMat);
    armR.position.set(0.38, 1.22, 0);
    bowlerGroup.add(armR);

    bowlerGroup.position.set(0.4, 0, -24);
    scene.add(bowlerGroup);

    // Cricket Ball (glowing cherry red + seam)
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 16, 16),
      new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x7f1d1d,
        roughness: 0.35,
      })
    );
    ball.visible = false;
    scene.add(ball);

    // First-person Bat in foreground
    const batGroup = new THREE.Group();
    const batBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.78, 0.05),
      new THREE.MeshLambertMaterial({ color: 0xfef3c7 })
    );
    batBlade.position.y = -0.35;
    batGroup.add(batBlade);
    batGroup.position.set(0.45, 0.95, 10.2);
    batGroup.rotation.set(0.25, 0, -0.35);
    scene.add(batGroup);

    // Resize handler
    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(1, container.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    // Main animation loop
    let raf = 0;
    const runupDuration = 1250;

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const g = gameRef.current;
      const elapsed = now - g.phaseStart;

      // Reset stumps if not broken
      if (!g.stumpsBroken) {
        batterStumps.forEach((s, idx) => {
          s.position.set((idx - 1) * 0.18, 0.36, 10);
          s.rotation.set(0, 0, 0);
        });
      } else {
        batterStumps[1].rotation.z = 0.75;
        batterStumps[1].position.y = 0.2;
        batterStumps[2].rotation.x = -0.65;
      }

      if (g.phase === "ready") {
        bowlerGroup.position.set(0.4, 0, -24);
        ball.visible = false;
        bounceMarker.visible = false;
      } else if (g.phase === "runup") {
        const u = Math.min(1, elapsed / runupDuration);
        bowlerGroup.position.set(0.4, Math.abs(Math.sin(u * Math.PI * 6)) * 0.12, -24 + u * 14);
        legL.rotation.x = Math.sin(u * Math.PI * 10) * 0.7;
        legR.rotation.x = -Math.sin(u * Math.PI * 10) * 0.7;
        armR.rotation.x = -u * Math.PI * 2;
        ball.visible = false;

        // Show pulsing delivery marker on pitch
        bounceMarker.visible = true;
        bounceMarker.position.set(g.delivery.bounceX, 0.04, g.delivery.bounceZ);
        markerMat.color.setHex(g.delivery.markerColor);
        const pulse = 1 + Math.sin(now * 0.015) * 0.18;
        bounceMarker.scale.set(pulse, pulse, 1);

        if (u >= 1) {
          g.phase = "flight";
          g.phaseStart = now;
          g.hitPos.set(0.4, 1.9, -10);
          setPhase("flight");
          setBanner({ text: "WATCH THE BALL — SPACE TO HIT!", tone: "text-amber-300" });
        }
      } else if (g.phase === "flight") {
        const u = elapsed / g.delivery.flightDurationMs;
        setTimingProgress(Math.min(1, u));

        const bounceU = (g.delivery.bounceZ - -10) / 20; // normalized bounce point
        ball.visible = true;

        if (u <= bounceU) {
          const t = u / Math.max(0.05, bounceU);
          const x = 0.4 + (g.delivery.bounceX - 0.4) * t;
          const z = -10 + (g.delivery.bounceZ - -10) * t;
          const y = 1.95 * (1 - t) + 0.11 * t + Math.sin(t * Math.PI) * 0.35;
          ball.position.set(x, y, z);
        } else {
          const t = (u - bounceU) / Math.max(0.05, 1 - bounceU);
          const x = g.delivery.bounceX + (g.delivery.targetX - g.delivery.bounceX) * t;
          const z = g.delivery.bounceZ + (10 - g.delivery.bounceZ) * t;
          const y = 0.11 + (g.delivery.targetY - 0.11) * t + Math.sin(t * Math.PI) * 0.15;
          ball.position.set(x, y, z);
        }
        g.hitPos.copy(ball.position);

        // Missed ball reaches stumps
        if (u >= 1.04) {
          const isBowled =
            Math.abs(g.delivery.targetX) < 0.35 && g.delivery.targetY < 0.88;
          if (isBowled) {
            resolveOutcome(0, true, "CLEAN BOWLED! MISSED IT!", "text-rose-400", new THREE.Vector3(0, 0.5, 4));
          } else {
            resolveOutcome(0, false, "DOT BALL — THROUGH TO KEEPER", "text-slate-300", new THREE.Vector3(0, 0.2, 4));
          }
        }
      } else if (g.phase === "hit" || g.phase === "gameover") {
        const dt = Math.min(0.05, 1 / 60);
        g.hitPos.addScaledVector(g.hitVel, dt);
        g.hitVel.y -= 9.8 * dt;
        if (g.hitPos.y < 0.11) {
          g.hitPos.y = 0.11;
          g.hitVel.y *= -0.45;
        }
        ball.position.copy(g.hitPos);
        bounceMarker.visible = false;

        if (g.phase === "hit" && elapsed > 1650) {
          startNextBall();
        }
      }

      // Bat swing animation
      if (g.batSwingTime > 0) {
        const swingAge = (now - g.batSwingTime) / 260;
        if (swingAge < 1) {
          const arc = Math.sin(swingAge * Math.PI);
          batGroup.rotation.set(0.25 - arc * 1.45, arc * 0.7, -0.35 + arc * 0.8);
          batGroup.position.x = 0.45 - arc * 0.45;
        } else {
          g.batSwingTime = -1;
          batGroup.position.set(0.45, 0.95, 10.2);
          batGroup.rotation.set(0.25, 0, -0.35);
        }
      }

      renderer.render(scene, camera);
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [reducedMotion, resolveOutcome, startNextBall]);

  const strikeRate = balls > 0 ? ((runs / balls) * 100).toFixed(1) : "0.0";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Play Real Cricket 3D Batting"
      className="fixed inset-0 z-50 flex flex-col bg-[#060a17] text-white"
    >
      {/* Top Broadcast Scoreboard Bar */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2 border-b-2 border-emerald-500/40 bg-[#0b1324]/95 px-3 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="border-2 border-emerald-400 bg-emerald-950/80 px-2.5 py-1">
            <span className="font-pixel text-[8px] text-emerald-300">ARCADE CRICKET</span>
            <div className="font-mono text-base font-extrabold text-white">
              {runs}/{wickets}{" "}
              <span className="text-xs font-normal text-slate-300">
                ({balls}b · SR {strikeRate})
              </span>
            </div>
          </div>

          <div className="hidden items-center gap-1.5 sm:flex">
            <span className="font-pixel text-[7px] text-slate-400">OVER:</span>
            {lastResults.length === 0 ? (
              <span className="text-xs text-slate-500">Ready</span>
            ) : (
              lastResults.map((res, idx) => (
                <span
                  key={idx}
                  className={`flex h-6 w-6 items-center justify-center border font-mono text-xs font-bold ${
                    res === "W"
                      ? "border-rose-400 bg-rose-600 text-white"
                      : res === "6" || res === "4"
                        ? "border-amber-300 bg-amber-500 text-slate-950"
                        : "border-slate-600 bg-slate-800 text-slate-200"
                  }`}
                >
                  {res}
                </span>
              ))
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="border-2 border-rose-400 bg-rose-600 px-3 py-1.5 font-pixel text-[9px] text-white shadow-[0_3px_0_#4c0519] hover:bg-rose-500 active:translate-y-0.5"
        >
          ← EXIT TO PREDICTOR
        </button>
      </div>

      {/* 3D Viewport */}
      <div className="relative flex-1 overflow-hidden">
        <div ref={mountRef} className="h-full w-full" />

        {/* Delivery & Outcome Banner */}
        <div className="pointer-events-none absolute inset-x-0 top-3 flex flex-col items-center gap-1.5 px-3">
          <div className="border-2 border-white/20 bg-slate-950/80 px-4 py-1.5 backdrop-blur-sm">
            <span className={`font-pixel text-[9px] sm:text-xs ${banner.tone}`}>
              {banner.text}
            </span>
          </div>
          {phase === "flight" && (
            <div className="font-mono text-[11px] font-bold text-amber-200">
              {delivery.label} ({delivery.speedKmh} km/h)
            </div>
          )}
        </div>

        {/* Game Over Overlay */}
        {phase === "gameover" && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm border-4 border-amber-400 bg-[#0f172a] p-5 text-center shadow-2xl">
              <div className="font-pixel text-[9px] text-rose-400">ALL OUT (3 WICKETS)</div>
              <h3 className="mt-2 font-pixel text-base text-white">
                FINAL: {runs}/{wickets}
              </h3>
              <p className="mt-1 font-mono text-xs text-slate-300">
                {balls} Balls Faced · Strike Rate {strikeRate}
              </p>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={resetMatch}
                  className="border-2 border-emerald-400 bg-emerald-600 px-4 py-2 font-pixel text-[9px] text-white hover:bg-emerald-500"
                >
                  PLAY AGAIN
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="border-2 border-slate-500 bg-slate-700 px-4 py-2 font-pixel text-[9px] text-white hover:bg-slate-600"
                >
                  EXIT TO PREDICTOR
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Timing Meter + Shot Controls */}
      <div className="z-10 border-t-2 border-emerald-500/40 bg-[#0b1324]/95 px-3 py-2.5 sm:px-5">
        {/* Timing Meter */}
        <div className="mx-auto mb-2.5 max-w-xl">
          <div className="mb-1 flex justify-between font-pixel text-[7px] text-slate-400">
            <span>EARLY</span>
            <span className="text-emerald-300">PERFECT ZONE</span>
            <span>LATE</span>
          </div>
          <div className="relative h-4 w-full overflow-hidden border-2 border-slate-600 bg-slate-900">
            {/* Sweet spot highlight (80% - 96%) */}
            <div
              className="absolute inset-y-0 bg-emerald-500/35 border-x border-emerald-400"
              style={{ left: "78%", width: "18%" }}
            />
            {/* Moving timing needle */}
            <div
              className="absolute inset-y-0 w-1.5 bg-amber-300 shadow-[0_0_8px_#fde047]"
              style={{ left: `${Math.min(98, timingProgress * 100)}%` }}
            />
          </div>
        </div>

        {/* Shot Buttons + Swing Button */}
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2">
          <div className="grid flex-1 grid-cols-2 gap-1.5 sm:grid-cols-4">
            {(Object.keys(SHOT_INFO) as ShotType[]).map((shot) => {
              const active = selectedShot === shot;
              const info = SHOT_INFO[shot];
              return (
                <button
                  key={shot}
                  type="button"
                  onClick={() => setSelectedShot(shot)}
                  className={`border-2 px-2 py-1.5 text-left transition-colors ${
                    active
                      ? "border-amber-300 bg-amber-500/20 text-amber-200"
                      : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-pixel text-[8px]">{info.label}</span>
                    <span className="font-mono text-[9px] text-slate-400">
                      {info.keyHint}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-slate-400">
                    vs {info.bestAgainst}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={swingBat}
            className="w-full border-2 border-emerald-300 bg-emerald-600 px-5 py-2.5 font-pixel text-[10px] text-white shadow-[0_3px_0_#064e3b] hover:bg-emerald-500 active:translate-y-0.5 sm:w-auto"
          >
            {phase === "ready" ? "BOWL! [SPACE]" : "SWING! [SPACE]"}
          </button>
        </div>
      </div>
    </div>
  );
};
