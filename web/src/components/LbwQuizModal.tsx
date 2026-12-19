import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

export interface LbwQuizModalProps {
  onClose: () => void;
  reducedMotion?: boolean;
}

type BowlingMode = "all" | "fast" | "spin";
type BowlingStyle = "fast" | "spin";
type PitchingZone = "Outside Leg" | "In Line" | "Outside Off";
type ImpactZone = "Outside Leg" | "In Line" | "Outside Off";
type WicketsZone = "Hitting" | "Umpire's Call" | "Missing";

interface DeliveryScenario {
  id: number;
  style: BowlingStyle;
  bowlerLabel: string;
  speedKmh: number;
  movementLabel: string;
  shotOffered: boolean;
  pitching: PitchingZone;
  impact: ImpactZone;
  wickets: WicketsZone;
  /** Lateral x in stump-width units: 0 = middle stump, -1 = leg stump, +1 = off stump (RH batter) */
  startX: number;
  bounceX: number;
  bounceYNorm: number; // 0 = bowler end, 1 = stumps (0.55 - 0.85)
  impactX: number;
  impactYNorm: number; // ~0.88 - 0.94
  impactHeight: number; // stump heights: 0 = ground, 1 = top of bails
  wicketX: number;
  wicketHeight: number;
  isOut: boolean;
  explanation: string;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function randRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Generates a realistic Fast or Spin LBW scenario with consistent physics coordinates
 * and exact MCC Law 36 evaluation (Right-Handed Batter perspective:
 * -x = Leg side, 0 = Middle stump, +x = Off side).
 */
function generateScenario(mode: BowlingMode, id: number): DeliveryScenario {
  const style: BowlingStyle =
    mode === "all" ? (Math.random() < 0.5 ? "fast" : "spin") : mode;

  const isFast = style === "fast";
  const speedKmh = isFast ? Math.round(randRange(140, 153)) : Math.round(randRange(81, 94));

  // Pick a target archetype so we get a balanced, interesting mix of Out & Not Out cases
  const archetype = pick([
    "plumb_inline",
    "plumb_inline",
    "outside_leg_pitch",
    "impact_outside_off_shot",
    "impact_outside_off_noshot",
    "height_missing",
    "width_missing",
    "umpires_call",
  ]);

  let bounceX = 0;
  let impactX = 0;
  let wicketX = 0;
  let impactHeight = randRange(0.32, 0.65);
  let wicketHeight = randRange(0.28, 0.72);
  let shotOffered = true;
  let movementLabel = "";
  let bowlerLabel = "";

  const bounceYNorm = isFast ? randRange(0.62, 0.8) : randRange(0.68, 0.84);
  const impactYNorm = randRange(0.89, 0.94);

  if (isFast) {
    const fastType = pick(["Inswinger", "Outswinger", "Off-Cutter", "Seam-In"]);
    bowlerLabel = `Fast (${fastType})`;
    movementLabel =
      fastType === "Inswinger" || fastType === "Seam-In"
        ? "Late inward seam/swing"
        : fastType === "Outswinger"
          ? "Late away swing"
          : "Sharp seam off deck";
  } else {
    const spinType = pick(["Off-Spin", "Leg-Spin", "Arm Ball", "Googly"]);
    bowlerLabel = `Spin (${spinType})`;
    movementLabel =
      spinType === "Off-Spin" || spinType === "Googly"
        ? "Drift away + sharp turn in"
        : spinType === "Leg-Spin"
          ? "Dip + sharp turn past off"
          : "Drift + straightens on";
  }

  switch (archetype) {
    case "plumb_inline": {
      bounceX = randRange(-0.75, 1.35);
      impactX = randRange(-0.7, 0.75);
      wicketX = randRange(-0.65, 0.65);
      wicketHeight = randRange(0.22, 0.78);
      impactHeight = clamp(wicketHeight + randRange(-0.08, 0.1), 0.2, 0.82);
      break;
    }
    case "outside_leg_pitch": {
      bounceX = randRange(-2.1, -1.25);
      impactX = randRange(-0.9, 0.4);
      wicketX = randRange(-0.6, 0.5);
      wicketHeight = randRange(0.25, 0.72);
      impactHeight = clamp(wicketHeight + 0.05, 0.22, 0.78);
      break;
    }
    case "impact_outside_off_shot": {
      shotOffered = true;
      bounceX = randRange(0.9, 1.9);
      impactX = randRange(1.22, 1.85);
      wicketX = randRange(0.2, 0.85);
      wicketHeight = randRange(0.28, 0.75);
      impactHeight = clamp(wicketHeight + 0.04, 0.25, 0.8);
      break;
    }
    case "impact_outside_off_noshot": {
      shotOffered = false;
      bounceX = randRange(1.1, 1.95);
      impactX = randRange(1.22, 1.75);
      wicketX = randRange(0.15, 0.75);
      wicketHeight = randRange(0.28, 0.72);
      impactHeight = clamp(wicketHeight + 0.05, 0.25, 0.78);
      break;
    }
    case "height_missing": {
      bounceX = randRange(-0.6, 0.8);
      impactX = randRange(-0.6, 0.6);
      wicketX = randRange(-0.5, 0.5);
      impactHeight = randRange(0.88, 1.05);
      wicketHeight = randRange(1.14, 1.42);
      break;
    }
    case "width_missing": {
      bounceX = randRange(-0.8, 0.9);
      impactX = randRange(-0.85, 0.85);
      const missLeg = bounceX < 0 || Math.random() < 0.5;
      wicketX = missLeg ? randRange(-1.75, -1.24) : randRange(1.24, 1.75);
      wicketHeight = randRange(0.3, 0.72);
      impactHeight = clamp(wicketHeight + 0.06, 0.25, 0.78);
      break;
    }
    case "umpires_call": {
      bounceX = randRange(-0.7, 1.15);
      impactX = randRange(-0.75, 0.75);
      // Clipping outer edge of leg or off stump (0.88 - 1.12 stump units)
      const side = Math.random() < 0.5 ? -1 : 1;
      wicketX = side * randRange(0.88, 1.1);
      wicketHeight = randRange(0.24, 0.82);
      impactHeight = clamp(wicketHeight + 0.05, 0.22, 0.84);
      break;
    }
  }

  const startX = isFast
    ? bounceX + randRange(-0.45, 0.45)
    : bounceX + (bounceX > impactX ? -randRange(0.35, 0.85) : randRange(0.35, 0.85));

  // Classify zones strictly from coordinates (stumps span [-1, +1], ball radius ~0.16)
  const pitching: PitchingZone =
    bounceX < -1.08 ? "Outside Leg" : bounceX > 1.08 ? "Outside Off" : "In Line";

  const impact: ImpactZone =
    impactX < -1.08 ? "Outside Leg" : impactX > 1.08 ? "Outside Off" : "In Line";

  let wickets: WicketsZone;
  if (wicketHeight > 1.08 || Math.abs(wicketX) > 1.16) {
    wickets = "Missing";
  } else if (Math.abs(wicketX) >= 0.86 || wicketHeight >= 0.94) {
    wickets = "Umpire's Call";
  } else {
    wickets = "Hitting";
  }

  // MCC Law 36 evaluation:
  // 1. Pitching outside leg -> always NOT OUT.
  // 2. Impact outside off when playing a shot -> NOT OUT (if no shot offered, can still be OUT).
  // 3. Impact outside leg -> NOT OUT.
  // 4. Ball must be hitting (or clipping) the stumps.
  let isOut = false;
  let explanation = "";

  if (pitching === "Outside Leg") {
    isOut = false;
    explanation =
      "NOT OUT — MCC Law 36.1.2: The ball pitched outside leg stump. An LBW cannot be given if the ball pitches outside the line of leg stump, even if it goes on to hit middle stump.";
  } else if (impact === "Outside Leg") {
    isOut = false;
    explanation =
      "NOT OUT — MCC Law 36.1.4: Impact is outside leg stump, so the batter cannot be out LBW.";
  } else if (impact === "Outside Off" && shotOffered) {
    isOut = false;
    explanation =
      "NOT OUT — MCC Law 36.1.4: The batter genuinely attempted a shot and the point of impact was outside the line of off stump.";
  } else if (wickets === "Missing") {
    isOut = false;
    explanation =
      wicketHeight > 1.08
        ? "NOT OUT — MCC Law 36.1.5: The ball was bouncing too high and would have cleared the top of the stumps."
        : "NOT OUT — MCC Law 36.1.5: Excessive seam/spin movement carried the ball wide of the stumps.";
  } else if (impact === "Outside Off" && !shotOffered) {
    isOut = true;
    explanation = `OUT — MCC Law 36.1.4 (No Shot Offered): Impact was outside off stump, but because the batter offered NO shot, they lose protection! Ball-tracking shows ${wickets.toLowerCase()} the stumps.`;
  } else if (wickets === "Umpire's Call") {
    isOut = true;
    explanation =
      "OUT — MCC Law 36.1.5: Ball pitched in line/outside off, impacted in line, and clipped the stumps (<50% ball width = DRS Umpire's Call, which still counts as hitting the wicket under MCC Law 36).";
  } else {
    isOut = true;
    explanation = `OUT — Plumb! Pitching ${pitching}, Impact In Line, and crashing into the stumps at ${speedKmh} km/h.`;
  }

  return {
    id,
    style,
    bowlerLabel,
    speedKmh,
    movementLabel,
    shotOffered,
    pitching,
    impact,
    wickets,
    startX,
    bounceX,
    bounceYNorm,
    impactX,
    impactYNorm,
    impactHeight,
    wicketX,
    wicketHeight,
    isOut,
    explanation,
  };
}

export const LbwQuizModal: React.FC<LbwQuizModalProps> = ({
  onClose,
  reducedMotion = false,
}) => {
  const [mode, setMode] = useState<BowlingMode>("all");
  const [scenario, setScenario] = useState<DeliveryScenario>(() =>
    generateScenario("all", 1)
  );
  const [guess, setGuess] = useState<"OUT" | "NOT OUT" | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [showLawGuide, setShowLawGuide] = useState(false);
  const [animProgress, setAnimProgress] = useState(reducedMotion ? 1 : 0);
  const [replayNonce, setReplayNonce] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const nextDelivery = useCallback(
    (targetMode: BowlingMode = mode) => {
      setGuess(null);
      setScenario((prev) => generateScenario(targetMode, prev.id + 1));
      setAnimProgress(reducedMotion ? 1 : 0);
      setReplayNonce((n) => n + 1);
    },
    [mode, reducedMotion]
  );

  const handleModeChange = (newMode: BowlingMode) => {
    setMode(newMode);
    nextDelivery(newMode);
  };

  const handleGuess = useCallback(
    (choice: "OUT" | "NOT OUT") => {
      if (guess !== null) return;
      setGuess(choice);
      const userIsOut = choice === "OUT";
      const correct = userIsOut === scenario.isOut;
      setScore((s) => ({
        correct: s.correct + (correct ? 1 : 0),
        total: s.total + 1,
      }));
      if (correct) {
        setStreak((st) => {
          const next = st + 1;
          setBestStreak((b) => Math.max(b, next));
          return next;
        });
      } else {
        setStreak(0);
      }
      setAnimProgress(1);
    },
    [guess, scenario.isOut]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key.toLowerCase() === "o" && guess === null) {
        handleGuess("OUT");
      } else if (e.key.toLowerCase() === "n" && guess === null) {
        handleGuess("NOT OUT");
      } else if ((e.key === "Enter" || e.key === " ") && guess !== null) {
        e.preventDefault();
        nextDelivery();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, guess, handleGuess, nextDelivery]);

  // Animate ball trajectory from 0 -> 1
  useEffect(() => {
    if (reducedMotion) {
      setAnimProgress(1);
      return;
    }
    let raf = 0;
    const duration = scenario.style === "fast" ? 950 : 1350;
    const start = performance.now();

    const step = (now: number) => {
      const t = clamp((now - start) / duration, 0, 1);
      setAnimProgress(t);
      if (t < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [scenario.id, scenario.style, replayNonce, reducedMotion]);

  // Render Hawk-Eye 2D Canvas (Top-Down Pitch + Front-On Stumps Projection)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    // Background broadcast dark slate
    ctx.fillStyle = "#0b1410";
    ctx.fillRect(0, 0, W, H);

    // Subtle broadcast grid
    ctx.strokeStyle = "rgba(74, 222, 128, 0.07)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 24) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    const splitX = Math.floor(W * 0.56);

    // Divider
    ctx.strokeStyle = "#2d5a34";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(splitX, 8);
    ctx.lineTo(splitX, H - 8);
    ctx.stroke();

    // =====================================================
    // LEFT PANEL: TOP-DOWN PITCH HAWK-EYE MAP
    // =====================================================
    const pitchCX = Math.floor(splitX * 0.5);
    const pitchTop = 34;
    const pitchBottom = H - 28;
    const pitchLen = pitchBottom - pitchTop;
    const pitchHalfW = 74;
    const stumpHalfSpan = 20; // x = -1..+1 maps to pitchCX ± 20px

    // Outfield grass behind pitch
    ctx.fillStyle = "#16331e";
    ctx.fillRect(14, 26, splitX - 28, H - 40);

    // Pitch strip
    ctx.fillStyle = "#c8b382";
    ctx.fillRect(pitchCX - pitchHalfW, pitchTop, pitchHalfW * 2, pitchLen);
    ctx.strokeStyle = "#8a764c";
    ctx.lineWidth = 2;
    ctx.strokeRect(pitchCX - pitchHalfW, pitchTop, pitchHalfW * 2, pitchLen);

    // Shaded "In Line" corridor (wicket-to-wicket)
    ctx.fillStyle = "rgba(34, 197, 94, 0.16)";
    ctx.fillRect(pitchCX - stumpHalfSpan, pitchTop, stumpHalfSpan * 2, pitchLen);
    ctx.strokeStyle = "rgba(74, 222, 128, 0.35)";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pitchCX - stumpHalfSpan, pitchTop);
    ctx.lineTo(pitchCX - stumpHalfSpan, pitchBottom);
    ctx.moveTo(pitchCX + stumpHalfSpan, pitchTop);
    ctx.lineTo(pitchCX + stumpHalfSpan, pitchBottom);
    ctx.stroke();
    ctx.setLineDash([]);

    // Crease lines
    const bowlerCreaseY = pitchTop + 20;
    const batterCreaseY = pitchBottom - 34;
    const stumpsY = pitchBottom - 16;

    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Bowler crease
    ctx.moveTo(pitchCX - pitchHalfW + 8, bowlerCreaseY);
    ctx.lineTo(pitchCX + pitchHalfW - 8, bowlerCreaseY);
    // Batter popping crease
    ctx.moveTo(pitchCX - pitchHalfW + 4, batterCreaseY);
    ctx.lineTo(pitchCX + pitchHalfW - 4, batterCreaseY);
    ctx.stroke();

    // Leg / Off labels (RH batter at bottom facing up)
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("LEG", pitchCX - 48, pitchBottom - 6);
    ctx.fillText("OFF", pitchCX + 48, pitchBottom - 6);

    // Stumps (3 dots at bottom)
    ctx.fillStyle = "#facc15";
    for (const sx of [-stumpHalfSpan, 0, stumpHalfSpan]) {
      ctx.fillRect(pitchCX + sx - 2, stumpsY - 3, 4, 6);
    }

    // Panel title
    ctx.fillStyle = "#86efac";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText("HAWK-EYE · TOP VIEW (RH BATTER)", 18, 19);

    // Compute trajectory points in top-down space
    const mapX = (stumpX: number) => pitchCX + stumpX * stumpHalfSpan;
    const mapY = (yNorm: number) => pitchTop + 12 + yNorm * (stumpsY - pitchTop - 12);

    const p0 = { x: mapX(scenario.startX), y: mapY(0.02) };
    const pBounce = { x: mapX(scenario.bounceX), y: mapY(scenario.bounceYNorm) };
    const pImpact = { x: mapX(scenario.impactX), y: mapY(scenario.impactYNorm) };
    const pWicket = { x: mapX(scenario.wicketX), y: stumpsY };

    // Helper to sample trajectory at t in [0, 1]
    // 0..0.62: release -> bounce (with slight aerial drift for spin)
    // 0.62..0.88: bounce -> pad impact
    // 0.88..1.0: pad impact -> projected stumps
    const tBounce = 0.62;
    const tImpact = 0.88;

    const sampleTopDown = (t: number) => {
      if (t <= tBounce) {
        const u = t / tBounce;
        const drift =
          scenario.style === "spin"
            ? Math.sin(u * Math.PI) * (scenario.bounceX > scenario.impactX ? 9 : -9)
            : Math.sin(u * Math.PI) * (scenario.impactX - scenario.startX) * 2.5;
        return {
          x: p0.x + (pBounce.x - p0.x) * u + drift,
          y: p0.y + (pBounce.y - p0.y) * u,
        };
      }
      if (t <= tImpact) {
        const u = (t - tBounce) / (tImpact - tBounce);
        return {
          x: pBounce.x + (pImpact.x - pBounce.x) * u,
          y: pBounce.y + (pImpact.y - pBounce.y) * u,
        };
      }
      const u = (t - tImpact) / (1 - tImpact);
      return {
        x: pImpact.x + (pWicket.x - pImpact.x) * u,
        y: pImpact.y + (pWicket.y - pImpact.y) * u,
      };
    };

    const showFullProjection = guess !== null;
    const drawLimit = showFullProjection ? 1 : Math.min(animProgress, tImpact);

    // Draw actual path up to impact (solid white/cyan)
    const steps = 48;
    ctx.strokeStyle = scenario.style === "fast" ? "#f8fafc" : "#67e8f9";
    ctx.lineWidth = 3;
    ctx.beginPath();
    const actualMax = Math.min(drawLimit, tImpact);
    for (let i = 0; i <= steps; i++) {
      const u = (i / steps) * actualMax;
      const pt = sampleTopDown(u);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // Draw projected path after impact (dashed, only revealed after guess or during final phase)
    if (animProgress > tImpact) {
      ctx.strokeStyle = scenario.isOut ? "#ef4444" : "#22c55e";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pImpact.x, pImpact.y);
      const projEnd = sampleTopDown(animProgress);
      ctx.lineTo(projEnd.x, projEnd.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Bounce marker
    if (animProgress >= tBounce) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pBounce.x, pBounce.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Impact marker
    if (animProgress >= tImpact) {
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(pImpact.x, pImpact.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Current ball dot
    const headPt = sampleTopDown(animProgress);
    ctx.fillStyle = "#dc2626";
    ctx.strokeStyle = "#fca5a5";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(headPt.x, headPt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // =====================================================
    // RIGHT PANEL: FRONT-ON STUMPS PROJECTION
    // =====================================================
    const rightX = splitX + 12;
    const rightW = W - rightX - 12;
    const stumpCX = rightX + Math.floor(rightW * 0.5);
    const groundY = H - 38;
    const stumpH = 128; // height of 3 stumps in px
    const stumpW = 34; // -1..+1 maps to stumpCX ± 34px

    ctx.fillStyle = "#86efac";
    ctx.font = "bold 10px monospace";
    ctx.textAlign = "left";
    ctx.fillText("STUMP CAM · PROJECTION", rightX + 4, 19);

    // Green ground line
    ctx.fillStyle = "#16331e";
    ctx.fillRect(rightX, 26, rightW, groundY - 26);
    ctx.fillStyle = "#265917";
    ctx.fillRect(rightX, groundY, rightW, 12);

    // Shaded "In Line" vertical zone
    ctx.fillStyle = "rgba(34, 197, 94, 0.14)";
    ctx.fillRect(stumpCX - stumpW, groundY - stumpH - 22, stumpW * 2, stumpH + 22);

    // 3 Wooden Stumps + Bails
    ctx.fillStyle = "#eab308";
    for (const offset of [-stumpW, 0, stumpW]) {
      ctx.fillRect(stumpCX + offset - 3, groundY - stumpH, 6, stumpH);
    }
    // Bails
    ctx.fillStyle = "#fde047";
    ctx.fillRect(stumpCX - stumpW - 2, groundY - stumpH - 4, stumpW + 1, 4);
    ctx.fillRect(stumpCX + 1, groundY - stumpH - 4, stumpW + 1, 4);

    // Labels
    ctx.fillStyle = "rgba(255,255,255,0.65)";
    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.fillText("LEG", stumpCX - stumpW - 26, groundY + 24);
    ctx.fillText("MIDDLE", stumpCX, groundY + 24);
    ctx.fillText("OFF", stumpCX + stumpW + 26, groundY + 24);

    // Draw ball at bounce -> impact -> projected wicket in front view
    const frontBounce = {
      x: stumpCX + scenario.bounceX * stumpW,
      y: groundY - 4,
    };
    const frontImpact = {
      x: stumpCX + scenario.impactX * stumpW,
      y: groundY - scenario.impactHeight * stumpH,
    };
    const frontWicket = {
      x: stumpCX + scenario.wicketX * stumpW,
      y: groundY - scenario.wicketHeight * stumpH,
    };

    if (animProgress >= tBounce) {
      // Bounce -> Impact path
      const uImp = clamp((animProgress - tBounce) / (tImpact - tBounce), 0, 1);
      const curImpX = frontBounce.x + (frontImpact.x - frontBounce.x) * uImp;
      const curImpY = frontBounce.y + (frontImpact.y - frontBounce.y) * uImp;

      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(frontBounce.x, frontBounce.y);
      ctx.lineTo(curImpX, curImpY);
      ctx.stroke();

      // Impact ring
      if (animProgress >= tImpact) {
        ctx.fillStyle = "rgba(250, 204, 21, 0.25)";
        ctx.strokeStyle = "#facc15";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(frontImpact.x, frontImpact.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Impact -> Wicket projected ball (glowing red/green)
    if (animProgress > tImpact) {
      const uProj = clamp((animProgress - tImpact) / (1 - tImpact), 0, 1);
      const projX = frontImpact.x + (frontWicket.x - frontImpact.x) * uProj;
      const projY = frontImpact.y + (frontWicket.y - frontImpact.y) * uProj;

      ctx.strokeStyle = scenario.isOut ? "#ef4444" : "#22c55e";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(frontImpact.x, frontImpact.y);
      ctx.lineTo(projX, projY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Ball at projected wicket position
      ctx.fillStyle = scenario.isOut ? "#ef4444" : "#22c55e";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(projX, projY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [scenario, animProgress, guess]);

  const badgeTone = (ok: boolean) =>
    ok
      ? "border-[#7f1d1d] bg-[#dc2626] text-white"
      : "border-[#14532d] bg-[#16a34a] text-white";

  const isCorrect = guess !== null && (guess === "OUT") === scenario.isOut;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lbw-quiz-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, scale: 0.94, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, scale: 0.94 }}
        transition={{ duration: 0.18 }}
        className="pixel-wood-panel w-full max-w-3xl p-2 sm:p-3"
      >
        <div className="pixel-cream-sheet max-h-[88vh] overflow-y-auto p-3.5 sm:p-5">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b-2 border-[#cbbd99] pb-3">
            <div>
              <span className="font-pixel text-[8px] text-[#166534]">
                PHASE 6 · MCC LAW 36 UMPIRE CHALLENGE
              </span>
              <h2
                id="lbw-quiz-title"
                className="mt-1 font-pixel text-xs sm:text-sm text-[#1f241c]"
              >
                LBW Hawk-Eye Quiz (Fast &amp; Spin)
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <div className="border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 text-right">
                <span className="block font-pixel text-[7px] text-[#4b4231]">STREAK</span>
                <span className="font-pixel text-[10px] text-[#b45309]">
                  {streak} (Best {bestStreak})
                </span>
              </div>
              <div className="border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1 text-right">
                <span className="block font-pixel text-[7px] text-[#4b4231]">SCORE</span>
                <span className="font-pixel text-[10px] text-[#166534]">
                  {score.correct}/{score.total}
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close LBW Quiz"
                className="flex min-h-[34px] min-w-[34px] items-center justify-center border-2 border-[#574b35] bg-[#e6dcc0] px-2 font-pixel text-[10px] text-[#1f241c] hover:bg-[#d8cbb0] focus:outline-none focus:ring-2 focus:ring-emerald-700"
              >
                ×
              </button>
            </div>
          </div>

          {/* Mode Selector + Law Guide Toggle */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "MIXED" },
                  { id: "fast", label: "FAST (140+ km/h)" },
                  { id: "spin", label: "SPIN (TURN & DRIFT)" },
                ] as const
              ).map((m) => {
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleModeChange(m.id)}
                    className={`border-2 px-2.5 py-1.5 font-pixel text-[8px] transition-colors ${
                      active
                        ? "border-[#14532d] bg-[#22c55e] text-[#052e16]"
                        : "border-[#cbbd99] bg-[#fbf7ec] text-[#4b4231] hover:bg-[#ede3c8]"
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setAnimProgress(0);
                  setReplayNonce((n) => n + 1);
                }}
                className="border-2 border-[#574b35] bg-[#e6dcc0] px-2.5 py-1.5 font-pixel text-[8px] text-[#1f241c] hover:bg-[#d8cbb0]"
              >
                ↻ REPLAY
              </button>
              <button
                type="button"
                onClick={() => setShowLawGuide((v) => !v)}
                className="border-2 border-[#574b35] bg-[#fbf7ec] px-2.5 py-1.5 font-pixel text-[8px] text-[#265917] hover:bg-[#ede3c8]"
              >
                {showLawGuide ? "HIDE LAW 36" : "MCC LAW 36"}
              </button>
            </div>
          </div>

          {/* Collapsible MCC Law 36 Reference */}
          {showLawGuide && (
            <div className="mt-2.5 border-2 border-[#cbbd99] bg-[#fbf7ec] p-3 text-xs text-[#332d21]">
              <div className="font-pixel text-[8px] text-[#166534]">
                MCC LAW 36 — LEG BEFORE WICKET QUICK RULES
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>
                  <strong>Pitching:</strong> Must pitch <em>In Line</em> or{" "}
                  <em>Outside Off</em>. Pitching <em>Outside Leg</em> is always{" "}
                  <strong>NOT OUT</strong>.
                </li>
                <li>
                  <strong>Impact:</strong> Must be <em>In Line</em> if the batter is
                  playing a shot. If <em>No Shot Offered</em>, impact{" "}
                  <em>Outside Off</em> can still be <strong>OUT</strong>.
                </li>
                <li>
                  <strong>Wickets:</strong> Ball must be projected to hit (or clip) the
                  stumps. Missing over the top or wide is <strong>NOT OUT</strong>.
                </li>
              </ul>
            </div>
          )}

          {/* Delivery Info Bar */}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-2 border-[#1b3822] bg-[#162118] px-3 py-2 text-white">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`border px-1.5 py-0.5 font-pixel text-[8px] ${
                  scenario.style === "fast"
                    ? "border-amber-400 bg-amber-500/20 text-amber-300"
                    : "border-cyan-400 bg-cyan-500/20 text-cyan-300"
                }`}
              >
                {scenario.bowlerLabel.toUpperCase()}
              </span>
              <span className="font-mono text-xs font-bold text-emerald-300">
                {scenario.speedKmh} km/h
              </span>
              <span className="text-xs text-slate-300">· {scenario.movementLabel}</span>
            </div>
            <span
              className={`border px-2 py-0.5 font-pixel text-[8px] ${
                scenario.shotOffered
                  ? "border-emerald-500/60 bg-emerald-900/40 text-emerald-200"
                  : "border-rose-400 bg-rose-900/50 text-rose-200"
              }`}
            >
              {scenario.shotOffered ? "SHOT OFFERED" : "NO SHOT OFFERED"}
            </span>
          </div>

          {/* 2D Hawk-Eye Canvas */}
          <div className="mt-2.5 overflow-hidden border-2 border-[#3e2412] bg-[#0b1410]">
            <canvas
              ref={canvasRef}
              width={660}
              height={260}
              className="block h-auto w-full"
            />
          </div>

          {/* Hawk-Eye 3-Row Telemetry + Decision Buttons */}
          {guess === null ? (
            <div className="mt-3.5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleGuess("OUT")}
                className="border-2 border-[#7f1d1d] bg-[#dc2626] py-3 font-pixel text-xs text-white shadow-[0_4px_0_#450a0a] transition-transform hover:brightness-110 active:translate-y-0.5"
              >
                ☝ OUT [O]
              </button>
              <button
                type="button"
                onClick={() => handleGuess("NOT OUT")}
                className="border-2 border-[#14532d] bg-[#16a34a] py-3 font-pixel text-xs text-white shadow-[0_4px_0_#052e16] transition-transform hover:brightness-110 active:translate-y-0.5"
              >
                ✕ NOT OUT [N]
              </button>
            </div>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              {/* 3 Hawk-Eye Pills */}
              <div className="grid grid-cols-3 gap-2">
                <div
                  className={`border-2 p-2 text-center ${badgeTone(
                    scenario.pitching !== "Outside Leg"
                  )}`}
                >
                  <div className="font-pixel text-[7px] opacity-85">PITCHING</div>
                  <div className="mt-1 font-pixel text-[9px]">{scenario.pitching}</div>
                </div>
                <div
                  className={`border-2 p-2 text-center ${badgeTone(
                    scenario.impact === "In Line" ||
                      (scenario.impact === "Outside Off" && !scenario.shotOffered)
                  )}`}
                >
                  <div className="font-pixel text-[7px] opacity-85">IMPACT</div>
                  <div className="mt-1 font-pixel text-[9px]">{scenario.impact}</div>
                </div>
                <div
                  className={`border-2 p-2 text-center ${badgeTone(
                    scenario.wickets !== "Missing"
                  )}`}
                >
                  <div className="font-pixel text-[7px] opacity-85">WICKETS</div>
                  <div className="mt-1 font-pixel text-[9px]">{scenario.wickets}</div>
                </div>
              </div>

              {/* Result & MCC Explanation */}
              <div
                className={`border-2 p-3 ${
                  isCorrect
                    ? "border-[#14532d] bg-[#dcfce7] text-[#14532d]"
                    : "border-[#991b1b] bg-[#fee2e2] text-[#7f1d1d]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-pixel text-[10px]">
                    {isCorrect ? "✓ CORRECT DECISION!" : "✕ INCORRECT CALL"} ·{" "}
                    {scenario.isOut ? "OUT" : "NOT OUT"}
                  </span>
                  <button
                    type="button"
                    onClick={() => nextDelivery()}
                    className="pixel-stone-btn border-2 border-[#14532d] bg-[#22c55e] px-3 py-1.5 font-pixel text-[8px] text-[#052e16]"
                  >
                    NEXT BALL →
                  </button>
                </div>
                <p className="mt-2 text-xs leading-relaxed">{scenario.explanation}</p>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
