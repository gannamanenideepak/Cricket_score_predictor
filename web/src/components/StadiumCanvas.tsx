import React, { useEffect, useRef } from "react";
import { CricketFormat, FORMAT_CONFIG, MatchInput, PredictResponse } from "../types/cricket";
import { PALETTE, bayerDither } from "../pixel/palette";
import { createSpriteAtlas } from "../pixel/sprites";
import { drawPixelText, measurePixelText } from "../pixel/pixelFont";

export type SceneMood = "idle" | "predicting" | "boundary" | "collapse" | "explosive";

interface StadiumCanvasProps {
  format: CricketFormat;
  input: MatchInput;
  prediction: PredictResponse | null;
  isNight: boolean;
  mood: SceneMood;
  reducedMotion: boolean;
  isMobile: boolean;
  onBallHit?: () => void;
  onDigitFlip?: () => void;
  onBoardClick?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  size: number;
}

interface TrailDot {
  x: number;
  y: number;
  life: number;
}

interface FanCell {
  x: number;
  y: number;
  tier: number;
  shirt: string;
  skin: string;
  phase: number;
  hasPhone: boolean;
  hasFlag: boolean;
  clusterId: number;
}

const AD_BRANDS = ["BLOX", "CRFT", "PIXL", "TURF", "6RUN", "NITE"];
const AD_BG = ["#1d4ed8", "#15803d", "#b45309", "#be123c", "#0f766e", "#4338ca"];
const FAN_SHIRTS = [
  "#2563eb",
  "#3b82f6",
  "#f97316",
  "#fb923c",
  "#f8fafc",
  "#ef4444",
  "#eab308",
  "#22c55e",
];
const FAN_SKINS = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524"];

export const StadiumCanvas: React.FC<StadiumCanvasProps> = ({
  format,
  input,
  prediction,
  isNight,
  mood,
  reducedMotion,
  isMobile,
  onBallHit,
  onDigitFlip,
  onBoardClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    format,
    input,
    prediction,
    isNight,
    mood,
    reducedMotion,
  });
  propsRef.current = { format, input, prediction, isNight, mood, reducedMotion };

  const predictStartRef = useRef<number>(0);
  const hitFiredRef = useRef<boolean>(false);
  const shakeRef = useRef<number>(0);
  const plateFlipUntilRef = useRef<number>(0);
  const prevBoardKeyRef = useRef<string>("");

  useEffect(() => {
    if (mood === "predicting") {
      predictStartRef.current = performance.now();
      hitFiredRef.current = false;
    } else if (mood === "explosive" || mood === "boundary") {
      shakeRef.current = mood === "explosive" ? 12 : 6;
    }
  }, [mood]);

  // Trigger physical plate flip + clack whenever board values change
  useEffect(() => {
    const key = `${input.runs}|${input.wickets}|${input.overs}|${input.striker}|${input.non_striker}|${
      prediction?.predicted ?? ""
    }`;
    if (prevBoardKeyRef.current && prevBoardKeyRef.current !== key) {
      plateFlipUntilRef.current = performance.now() + 260;
      onDigitFlip?.();
    }
    prevBoardKeyRef.current = key;
  }, [input, prediction, onDigitFlip]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Single uniform low-resolution pixel grid
    const W = isMobile ? 240 : 480;
    const H = isMobile ? 380 : 270;
    canvas.width = W;
    canvas.height = H;
    ctx.imageSmoothingEnabled = false;

    const atlas = createSpriteAtlas();

    // Vertical composition matching stadium reference:
    // Sky (0..22%), Roof + 2-tier Stands (22%..56%), Ad Boards (56%..59%), Outfield + Pitch (~80% H)
    const skyH = Math.round(H * 0.22);
    const standsTop = skyH;
    const standsBottom = Math.round(H * 0.56);
    const adY = standsBottom;
    const adH = 9;
    const fieldTop = adY + adH;
    const pitchCenterY = Math.round(H * 0.78);
    const pitchTop = pitchCenterY - 11;
    const pitchH = 22;

    // Scoreboard geometry ON THE SAME PIXEL GRID (built into upper-right stand)
    const boardW = isMobile ? 102 : 112;
    const boardH = 62;
    const boardX = isMobile ? W - boardW - 10 : Math.round(W * 0.62);
    const boardY = standsTop + 8;

    // Floodlight towers at left and right sides
    const leftTowerX = isMobile ? 14 : 28;
    const rightTowerX = isMobile ? W - 18 : W - 32;

    // Pre-bake dithered sky + lit outfield buffers for Day & Night
    const makeSkyBuf = (night: boolean) => {
      const c = document.createElement("canvas");
      c.width = W;
      c.height = skyH + 8;
      const g = c.getContext("2d")!;
      for (let y = 0; y < c.height; y++) {
        const t = y / c.height;
        for (let x = 0; x < W; x++) {
          if (night) {
            g.fillStyle =
              t < 0.5
                ? bayerDither(x, y, t * 2)
                  ? PALETTE.skyNightMid
                  : PALETTE.skyNightTop
                : bayerDither(x, y, (t - 0.5) * 2)
                ? PALETTE.skyNightLow
                : PALETTE.skyNightMid;
          } else {
            g.fillStyle =
              t < 0.5
                ? bayerDither(x, y, t * 2)
                  ? PALETTE.skyDayMid
                  : PALETTE.skyDayTop
                : bayerDither(x, y, (t - 0.5) * 2)
                ? PALETTE.skyDayLow
                : PALETTE.skyDayMid;
          }
          g.fillRect(x, y, 1, 1);
        }
      }
      return c;
    };

    const makeGrassBuf = (night: boolean) => {
      const outH = H - fieldTop;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = outH;
      const g = c.getContext("2d")!;

      const dark = night ? PALETTE.grassNightDark : PALETTE.grassDayDark;
      const mid = night ? PALETTE.grassNightMid : PALETTE.grassDayMid;
      const lit = night ? PALETTE.grassNightLit : PALETTE.grassDayLit;

      const stripeW = isMobile ? 14 : 20;
      const pitchMidX = W * 0.5;
      const pitchMidY = pitchCenterY - fieldTop;

      for (let y = 0; y < outH; y++) {
        for (let x = 0; x < W; x++) {
          const stripe = Math.floor(x / stripeW) % 2 === 0;
          const noise = ((x * 37 + y * 17) % 11) / 11;

          // Lighting pools at night: bright center pitch + pools under left & right floodlights
          let lightBoost = 0;
          if (night) {
            const dCenter = Math.hypot((x - pitchMidX) / (W * 0.36), (y - pitchMidY) / (outH * 0.42));
            const dLeftPool = Math.hypot((x - leftTowerX - 24) / 48, (y - 26) / 36);
            const dRightPool = Math.hypot((x - rightTowerX + 24) / 48, (y - 26) / 36);
            lightBoost = Math.max(0, 1 - dCenter, 0.75 - dLeftPool, 0.75 - dRightPool);
          }

          if (night) {
            if (lightBoost > 0.38) {
              g.fillStyle = bayerDither(x, y, (lightBoost - 0.38) * 2 + (stripe ? 0.25 : 0))
                ? lit
                : mid;
            } else if (lightBoost > 0.14) {
              g.fillStyle = bayerDither(x, y, (lightBoost - 0.14) * 3 + (stripe ? 0.2 : 0))
                ? mid
                : dark;
            } else {
              g.fillStyle = stripe && noise > 0.7 ? mid : dark;
            }
          } else {
            g.fillStyle = stripe
              ? noise > 0.2
                ? lit
                : mid
              : noise > 0.25
              ? mid
              : dark;
          }
          g.fillRect(x, y, 1, 1);
        }
      }
      return c;
    };

    const daySky = makeSkyBuf(false);
    const nightSky = makeSkyBuf(true);
    const dayGrass = makeGrassBuf(false);
    const nightGrass = makeGrassBuf(true);

    // Build 2-tier dense stands & crowd (5-6 tight rows per tier!)
    const fans: FanCell[] = [];
    const roofH = 7;
    const tierAreaH = standsBottom - (standsTop + roofH);
    const tierH = Math.floor(tierAreaH / 2);

    for (let tier = 0; tier < 2; tier++) {
      const ty0 = standsTop + roofH + tier * tierH;
      const rows = 5;
      const rowStep = Math.max(3, Math.floor((tierH - 5) / rows));
      for (let r = 0; r < rows; r++) {
        const fy = ty0 + 3 + r * rowStep;
        for (let fx = 4; fx < W - 4; fx += 3) {
          // Vertical aisle steps every 64px
          if (fx % 64 >= 60) continue;
          // Skip crowd directly behind the manual scoreboard
          if (
            fx >= boardX - 2 &&
            fx <= boardX + boardW + 2 &&
            fy >= boardY - 2 &&
            fy <= boardY + boardH + 2
          ) {
            continue;
          }
          const section = Math.floor(fx / 64) % 3;
          let shirt = FAN_SHIRTS[(fx * 13 + fy * 7 + r) % FAN_SHIRTS.length];
          if (section === 0 && (fx + r) % 4 !== 0) shirt = PALETTE.teamBlue;
          if (section === 1 && (fx + r) % 4 !== 0) shirt = PALETTE.orange;

          fans.push({
            x: fx,
            y: fy,
            tier,
            shirt,
            skin: FAN_SKINS[(fx + fy) % FAN_SKINS.length],
            phase: fx * 0.11 + r * 0.5,
            hasPhone: (fx * 19 + fy * 23) % 11 === 0,
            hasFlag: r === 1 && fx % 48 === 12,
            clusterId: Math.floor(fx / 24) + tier * 20,
          });
        }
      }
    }

    const clouds = [
      { x: 22, y: 11, w: 32, spd: 0.04 },
      { x: 145, y: 7, w: 42, spd: 0.03 },
      { x: 295, y: 14, w: 36, spd: 0.045 },
      { x: 410, y: 9, w: 28, spd: 0.05 },
    ];

    const birds = [
      { x: 64, y: 18, p: 0 },
      { x: 80, y: 22, p: 1.2 },
      { x: 230, y: 15, p: 2.1 },
    ];

    // 4-5 fielders strictly on the grass (between fieldTop + 14 and H - 14)
    const fielders = isMobile
      ? [
          { x: 44, y: fieldTop + 26, p: 0 },
          { x: 118, y: fieldTop + 20, p: 1.2 },
          { x: 192, y: fieldTop + 28, p: 2.2 },
          { x: 128, y: H - 20, p: 0.7 },
        ]
      : [
          { x: 74, y: fieldTop + 26, p: 0 },
          { x: 176, y: fieldTop + 20, p: 1.1 },
          { x: 296, y: fieldTop + 21, p: 2.0 },
          { x: 404, y: fieldTop + 28, p: 0.6 },
          { x: 242, y: H - 18, p: 1.7 },
        ];

    const particles: Particle[] = [];
    const trail: TrailDot[] = [];
    let lastMood: SceneMood = propsRef.current.mood;
    let rafId = 0;
    let isVisible = true;

    const spawnBurst = (cx: number, cy: number, count: number) => {
      const colors = ["#facc15", "#4ade80", "#38bdf8", "#f97316", "#f8fafc", "#ef4444"];
      for (let i = 0; i < count; i++) {
        const a = (Math.PI * 2 * i) / count + Math.random() * 0.25;
        const spd = 0.6 + Math.random() * 1.9;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd - 0.6,
          color: colors[i % colors.length],
          life: 36 + Math.random() * 24,
          size: 1,
        });
      }
    };

    const drawStumps = (sx: number, sy: number, broken = false) => {
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(sx - 3, sy - 9, 7, 10);
      ctx.fillStyle = PALETTE.sunGold;
      if (broken) {
        ctx.fillRect(sx - 2, sy - 8, 1, 8);
        ctx.fillRect(sx, sy - 7, 1, 7);
        ctx.fillRect(sx + 2, sy - 5, 1, 5);
        ctx.fillStyle = PALETTE.glowWarm;
        ctx.fillRect(sx - 3, sy - 10, 2, 1);
        ctx.fillRect(sx + 2, sy - 9, 2, 1);
      } else {
        ctx.fillRect(sx - 2, sy - 8, 1, 8);
        ctx.fillRect(sx, sy - 8, 1, 8);
        ctx.fillRect(sx + 2, sy - 8, 1, 8);
        ctx.fillStyle = PALETTE.glowWarm;
        ctx.fillRect(sx - 2, sy - 9, 5, 1);
      }
    };

    const drawScoreboard = (now: number) => {
      const { format: fmt, input: inp, prediction: pred, isNight: night, mood: m, reducedMotion: rm } =
        propsRef.current;
      const maxOv = FORMAT_CONFIG[fmt].maxOvers;
      const completed = Math.floor(inp.overs);
      const balls = Math.round((inp.overs - completed) * 10);
      const effOv = Math.max(completed + balls / 6, 0.1);
      const crrStr = (inp.runs / effOv).toFixed(1);

      const flipping = !rm && now < plateFlipUntilRef.current;

      // Soft night glow around the board
      if (night) {
        ctx.fillStyle = "rgba(250, 204, 21, 0.10)";
        ctx.fillRect(boardX - 4, boardY - 4, boardW + 8, boardH + 8);
      }

      // Flagpole on left of roof
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(boardX + 10, boardY - 12, 1, 12);
      const flagWave = !rm && Math.sin(now * 0.008) > 0 ? 1 : 0;
      ctx.fillStyle = "#22c55e";
      ctx.fillRect(boardX + 11, boardY - 12 + flagWave, 7, 4);

      // Gable roof + green trim
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(boardX - 1, boardY - 4, boardW + 2, 5);
      ctx.fillStyle = PALETTE.boardTrim;
      ctx.fillRect(boardX, boardY - 3, boardW, 3);
      ctx.fillStyle = "#4ade80";
      ctx.fillRect(boardX + 2, boardY - 4, boardW - 4, 1);

      // Round clock centered on top of roof
      const clkX = boardX + Math.floor(boardW / 2);
      const clkY = boardY - 6;
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(clkX - 5, clkY - 5, 10, 10);
      ctx.fillStyle = night ? PALETTE.glowWarm : PALETTE.white;
      ctx.fillRect(clkX - 4, clkY - 4, 8, 8);
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(clkX, clkY - 3, 1, 3);
      ctx.fillStyle = PALETTE.redBall;
      ctx.fillRect(clkX, clkY, 3, 1);

      // Main wooden/dark board frame
      ctx.fillStyle = PALETTE.outline;
      ctx.fillRect(boardX - 1, boardY, boardW + 2, boardH + 1);
      ctx.fillStyle = PALETTE.boardTrim;
      ctx.fillRect(boardX, boardY + 1, boardW, boardH - 1);
      ctx.fillStyle = PALETTE.boardBg;
      ctx.fillRect(boardX + 2, boardY + 3, boardW - 4, boardH - 5);

      // Helper for hanging number plate on rail
      const drawPlate = (px: number, py: number, pw: number, text: string, yellow = false) => {
        // Horizontal rail
        ctx.fillStyle = "#334155";
        ctx.fillRect(px - 1, py + 4, pw + 2, 1);
        // Plate body (shrinks vertically briefly during flip!)
        const ph = flipping ? 5 : 9;
        const poy = flipping ? py + 2 : py;
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(px, poy, pw, ph);
        ctx.fillStyle = yellow ? "#1a1707" : "#090f0a";
        ctx.fillRect(px + 1, poy + 1, pw - 2, ph - 2);
        if (!flipping) {
          const tw = measurePixelText(text, 1);
          drawPixelText(
            ctx,
            text,
            px + Math.floor((pw - tw) / 2),
            py + 2,
            yellow ? PALETTE.sunGold : PALETTE.white,
            1
          );
        }
      };

      // Row 1: TOTAL | FOR | OVERS
      const colW = Math.floor((boardW - 10) / 3);
      drawPixelText(ctx, "TOT", boardX + 6, boardY + 6, PALETTE.sunGold, 1);
      drawPlate(boardX + 4, boardY + 12, colW - 2, String(inp.runs));

      drawPixelText(ctx, "FOR", boardX + 6 + colW, boardY + 6, PALETTE.sunGold, 1);
      drawPlate(boardX + 4 + colW, boardY + 12, colW - 2, String(inp.wickets));

      drawPixelText(ctx, `OV/${maxOv}`, boardX + 5 + colW * 2, boardY + 6, PALETTE.sunGold, 1);
      drawPlate(boardX + 4 + colW * 2, boardY + 12, colW - 2, inp.overs.toFixed(1));

      // Row 2: NO. | LAST | BWL
      drawPixelText(ctx, "NO.", boardX + 6, boardY + 24, PALETTE.white, 1);
      drawPlate(boardX + 4, boardY + 30, colW - 2, String(inp.striker));

      drawPixelText(ctx, "LST", boardX + 6 + colW, boardY + 24, PALETTE.white, 1);
      drawPlate(boardX + 4 + colW, boardY + 30, colW - 2, String(inp.non_striker));

      drawPixelText(ctx, "CRR", boardX + 6 + colW * 2, boardY + 24, PALETTE.white, 1);
      drawPlate(boardX + 4 + colW * 2, boardY + 30, colW - 2, crrStr);

      // Row 3: Highlighted PREDICTED bar
      ctx.fillStyle = PALETTE.sunGold;
      ctx.fillRect(boardX + 4, boardY + 42, boardW - 8, 14);
      ctx.fillStyle = "#09120b";
      ctx.fillRect(boardX + 5, boardY + 43, boardW - 10, 12);

      drawPixelText(ctx, "PRED", boardX + 8, boardY + 46, PALETTE.sunGold, 1);
      const predStr = m === "predicting" ? "---" : pred ? String(pred.predicted) : "---";
      drawPlate(boardX + boardW - 34, boardY + 44, 27, predStr, true);
    };

    const renderFrame = (now: number) => {
      if (!isVisible) return;
      const { isNight: night, mood: activeMood, reducedMotion: staticMode } = propsRef.current;

      if (activeMood !== lastMood) {
        if (activeMood === "explosive" && !staticMode) {
          spawnBurst(W * 0.68, skyH + 8, 30);
          spawnBurst(W * 0.28, skyH + 14, 22);
        } else if (activeMood === "boundary" && !staticMode) {
          spawnBurst(W * 0.68, standsTop + 24, 18);
        }
        lastMood = activeMood;
      }

      let sxOff = 0;
      let syOff = 0;
      if (shakeRef.current > 0 && !staticMode) {
        sxOff = Math.round((Math.random() - 0.5) * 2);
        syOff = Math.round((Math.random() - 0.5) * 2);
        shakeRef.current -= 1;
      }

      // 1. SKY
      ctx.drawImage(night ? nightSky : daySky, 0, 0);
      if (night) {
        ctx.fillStyle = PALETTE.glowWarm;
        for (let i = 0; i < 30; i++) {
          const sx = (i * 59 + 11) % W;
          const sy = (i * 19 + 4) % Math.max(skyH - 6, 10);
          ctx.globalAlpha = staticMode ? 0.85 : Math.sin(now * 0.003 + i) > 0 ? 1 : 0.35;
          ctx.fillRect(sx, sy, 1, 1);
        }
        ctx.globalAlpha = 1;
        // Moon
        ctx.fillStyle = PALETTE.glowWarm;
        ctx.fillRect(36, 10, 9, 9);
        ctx.fillStyle = PALETTE.skyNightTop;
        ctx.fillRect(40, 11, 5, 6);
      } else {
        ctx.fillStyle = PALETTE.sunGold;
        ctx.fillRect(34, 9, 11, 11);
        ctx.fillStyle = PALETTE.glowWarm;
        ctx.fillRect(36, 11, 7, 7);
      }

      clouds.forEach((c) => {
        if (!staticMode) {
          c.x += c.spd;
          if (c.x > W + 20) c.x = -c.w - 10;
        }
        const cx = Math.round(c.x);
        ctx.fillStyle = night ? "#1e293b" : PALETTE.cloudLight;
        ctx.fillRect(cx, c.y, c.w, 5);
        ctx.fillRect(cx + 5, c.y - 3, c.w - 10, 3);
      });

      if (!night) {
        ctx.fillStyle = PALETTE.outline;
        birds.forEach((b, idx) => {
          const bx = staticMode ? b.x : ((b.x + now * 0.016 * (idx + 1)) % (W + 24)) - 12;
          const wing = staticMode ? 0 : Math.sin(now * 0.012 + b.p) > 0 ? -1 : 1;
          const rx = Math.round(bx);
          ctx.fillRect(rx, b.y + wing, 2, 1);
          ctx.fillRect(rx + 2, b.y, 2, 1);
          ctx.fillRect(rx + 4, b.y + wing, 2, 1);
        });
      }

      // 2. FLOODLIGHT TOWERS (with bright glowing heads + soft light cones)
      [leftTowerX, rightTowerX].forEach((tx) => {
        ctx.fillStyle = PALETTE.concreteMid;
        ctx.fillRect(tx, 8, 4, standsTop);
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(tx - 6, 4, 16, 7);
        ctx.fillStyle = night ? PALETTE.glowWarm : PALETTE.concreteLight;
        ctx.fillRect(tx - 5, 5, 14, 5);
        if (night) {
          // Soft glowing halo
          ctx.fillStyle = "rgba(254, 240, 138, 0.22)";
          ctx.fillRect(tx - 8, 2, 20, 11);
          // Soft light cone down onto the stands and grass
          ctx.fillStyle = "rgba(254, 240, 138, 0.08)";
          ctx.beginPath();
          ctx.moveTo(tx + 2, 10);
          ctx.lineTo(tx - 68, H);
          ctx.lineTo(tx + 72, H);
          ctx.closePath();
          ctx.fill();
        }
      });

      // 3. 2-TIER STANDS WITH ROOF EDGE, AISLES, BANNERS & DENSE CROWD
      ctx.fillStyle = PALETTE.concreteDark;
      ctx.fillRect(0, standsTop, W, roofH);
      ctx.fillStyle = PALETTE.concreteLight;
      ctx.fillRect(0, standsTop + roofH - 1, W, 1);

      const tierBannerColors = [PALETTE.teamBlue, PALETTE.orange];
      for (let tier = 0; tier < 2; tier++) {
        const ty0 = standsTop + roofH + tier * tierH;
        // Upper tier darker, lower tier brighter
        ctx.fillStyle = night
          ? tier === 0
            ? "#0c1220"
            : "#162033"
          : tier === 0
          ? "#334155"
          : "#475569";
        ctx.fillRect(0, ty0, W, tierH);

        // Vertical aisles with steps
        for (let ax = 60; ax < W; ax += 64) {
          ctx.fillStyle = night ? "#1e293b" : "#64748b";
          ctx.fillRect(ax, ty0, 4, tierH - 3);
        }

        // Banner strip on tier front
        ctx.fillStyle = tierBannerColors[tier];
        ctx.fillRect(0, ty0 + tierH - 3, W, 3);
      }

      // Dense animated crowd
      const isCheering = activeMood === "boundary" || activeMood === "explosive";
      const isQuiet = activeMood === "collapse";
      const wavePos = ((now * 0.045) % (W + 70)) - 35;

      fans.forEach((f) => {
        let jump = 0;
        if (!staticMode && !isQuiet) {
          if (isCheering) {
            jump = Math.sin(now * 0.02 + f.phase * 2) > 0 ? 2 : 0;
          } else {
            const waveDist = Math.abs(f.x - wavePos);
            const clusterJump = Math.sin(now * 0.004 + f.clusterId) > 0.85;
            if (waveDist < 20 || clusterJump) {
              jump = Math.sin(now * 0.015 + f.phase) > 0 ? 1 : 0;
            }
          }
        }

        const fx = f.x + sxOff;
        const fy = f.y - jump + syOff;

        // Upper tier slightly darker than lower tier; near floodlights brighter at night
        const nearLight =
          night && (Math.abs(f.x - leftTowerX) < 60 || Math.abs(f.x - rightTowerX) < 60);
        ctx.globalAlpha = night ? (f.tier === 1 || nearLight ? 0.92 : 0.65) : f.tier === 1 ? 1 : 0.85;

        // 2x2 shoulders + 2x2 head
        ctx.fillStyle = f.shirt;
        ctx.fillRect(fx, fy, 3, 2);
        ctx.fillStyle = f.skin;
        ctx.fillRect(fx, fy - 2, 2, 2);

        if (f.hasFlag && !isQuiet) {
          const fw = !staticMode && Math.sin(now * 0.01 + f.phase) > 0 ? 1 : 0;
          ctx.fillStyle = PALETTE.sunGold;
          ctx.fillRect(fx + 2, fy - 5 + fw, 2, 2);
        }
        if (night && f.hasPhone && (staticMode || Math.sin(now * 0.006 + f.phase) > -0.25)) {
          ctx.fillStyle = PALETTE.glowWarm;
          ctx.fillRect(fx + 1, fy - 3, 1, 1);
        }
      });
      ctx.globalAlpha = 1;

      // 4. MANUAL SCOREBOARD INSIDE THE UPPER-RIGHT STAND
      drawScoreboard(now);

      // 5. FICTIONAL AD BOARDS ALONG BOUNDARY
      const adCount = isMobile ? 4 : 6;
      const adW = Math.ceil(W / adCount);
      for (let i = 0; i < adCount; i++) {
        const ax = i * adW;
        ctx.fillStyle = AD_BG[i % AD_BG.length];
        ctx.fillRect(ax, adY, adW - 1, adH);
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(ax, adY, adW - 1, 1);
        const brand = AD_BRANDS[i % AD_BRANDS.length];
        const tw = measurePixelText(brand, 1);
        drawPixelText(ctx, brand, ax + Math.floor((adW - tw) / 2), adY + 2, PALETTE.white, 1);
      }

      // 6. OUTFIELD GRASS, BOUNDARY ROPE & 30-YARD CIRCLE
      ctx.drawImage(night ? nightGrass : dayGrass, 0, fieldTop);

      // Boundary Rope
      ctx.fillStyle = PALETTE.white;
      for (let rx = 0; rx < W; rx += 6) {
        ctx.fillRect(rx, fieldTop + 1, 4, 1);
      }

      // 30-Yard Circle
      ctx.strokeStyle = night ? "rgba(248,250,252,0.3)" : "rgba(248,250,252,0.5)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.ellipse(
        Math.round(W * 0.5),
        pitchCenterY,
        Math.round(W * 0.42),
        Math.round(H * 0.16),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.setLineDash([]);

      // 7. PROPER SANDY PITCH STRIP WITH CREASES & STUMPS
      const pLeft = isMobile ? 30 : 88;
      const pRight = isMobile ? W - 30 : W - 88;
      const pW = pRight - pLeft;

      ctx.fillStyle = PALETTE.pitchDark;
      ctx.fillRect(pLeft - 14 + sxOff, pitchTop + syOff, pW + 28, pitchH);
      ctx.fillStyle = PALETTE.pitchMid;
      ctx.fillRect(pLeft - 13 + sxOff, pitchTop + 2 + syOff, pW + 26, pitchH - 5);
      ctx.fillStyle = PALETTE.pitchLight;
      ctx.fillRect(pLeft - 11 + sxOff, pitchTop + 4 + syOff, pW + 22, pitchH - 10);

      // Worn patches on the pitch
      ctx.fillStyle = PALETTE.pitchDark;
      ctx.fillRect(pLeft + 18 + sxOff, pitchCenterY - 2 + syOff, 9, 3);
      ctx.fillRect(pRight - 28 + sxOff, pitchCenterY + 1 + syOff, 11, 3);

      // Creases & Popping Creases
      ctx.fillStyle = PALETTE.white;
      ctx.fillRect(pLeft - 6 + sxOff, pitchTop + 2 + syOff, 1, pitchH - 4);
      ctx.fillRect(pLeft + 11 + sxOff, pitchTop + 2 + syOff, 1, pitchH - 4);
      ctx.fillRect(pRight + 6 + sxOff, pitchTop + 2 + syOff, 1, pitchH - 4);
      ctx.fillRect(pRight - 11 + sxOff, pitchTop + 2 + syOff, 1, pitchH - 4);

      const brokenStumps = activeMood === "collapse";
      drawStumps(pLeft + sxOff, pitchCenterY + 2 + syOff, brokenStumps);
      drawStumps(pRight + sxOff, pitchCenterY + 2 + syOff, false);

      // 8. CHARACTERS ON 1:1 GRID WITH SHADOWS (no overlapping stumps!)
      const drawChar = (key: keyof typeof atlas, cx: number, cy: number) => {
        const spr = atlas[key];
        const rx = Math.round(cx - spr.width / 2);
        const ry = Math.round(cy - spr.height);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(rx + 2, cy - 1, spr.width - 4, 2);
        ctx.drawImage(spr, rx, ry);
      };

      // Fielders on the grass
      fielders.forEach((fl) => {
        const key = !staticMode && Math.sin(now * 0.004 + fl.p) > 0.35 ? "fielder_1" : "fielder_0";
        drawChar(key, fl.x + sxOff, fl.y + syOff);
      });

      // 2 Umpires (bowler's end + square leg)
      drawChar("umpire", pRight + 13 + sxOff, pitchCenterY + 3 + syOff);
      drawChar("umpire", pLeft + 36 + sxOff, pitchTop - 3 + syOff);

      // Wicketkeeper behind left stumps
      drawChar("keeper", pLeft - 14 + sxOff, pitchCenterY + 5 + syOff);

      // Batsman (left popping crease) & Bowler (right end)
      const batX = pLeft + 13 + sxOff;
      const batY = pitchCenterY + 5 + syOff;
      const bowlerStartX = pRight + 28 + sxOff;
      const bowlerReleaseX = pRight - 5 + sxOff;

      let batKey: keyof typeof atlas = "batsman_idle";
      let bowlerKey: keyof typeof atlas = "bowler_idle";
      let bowlerX = bowlerReleaseX;
      let ballX = bowlerX - 4;
      let ballY = batY - 8;
      let showBall = true;

      if (staticMode) {
        showBall = false;
      } else if (activeMood === "predicting") {
        const elapsed = now - predictStartRef.current;
        if (elapsed < 750) {
          const p = elapsed / 750;
          bowlerX = bowlerStartX - (bowlerStartX - bowlerReleaseX) * p;
          bowlerKey = Math.floor(p * 8) % 2 === 0 ? "bowler_run0" : "bowler_run1";
          ballX = bowlerX - 3;
          ballY = batY - 9;
        } else if (elapsed < 1250) {
          const p = (elapsed - 750) / 500;
          bowlerX = bowlerReleaseX;
          bowlerKey = "bowler_deliver";
          ballX = bowlerReleaseX - (bowlerReleaseX - (batX + 6)) * p;
          const bounce =
            p < 0.7 ? Math.sin((p / 0.7) * Math.PI) * -4 : Math.sin(((p - 0.7) / 0.3) * Math.PI) * -3;
          ballY = batY - 7 + bounce;
          batKey = "batsman_tap";
          trail.push({ x: ballX, y: ballY, life: 12 });
        } else if (elapsed < 2250) {
          if (!hitFiredRef.current) {
            hitFiredRef.current = true;
            onBallHit?.();
            shakeRef.current = 4;
            spawnBurst(batX + 7, batY - 8, 12);
          }
          const p = (elapsed - 1250) / 1000;
          batKey = "batsman_shot";
          bowlerKey = "bowler_deliver";
          const targetX = boardX + boardW * 0.5;
          const targetY = boardY + boardH * 0.5;
          ballX = batX + 6 + (targetX - (batX + 6)) * p;
          ballY = batY - 8 + (targetY - (batY - 8)) * p - Math.sin(p * Math.PI) * 44;
          trail.push({ x: ballX, y: ballY, life: 16 });
          if (p > 0.88 && trail.length < 30) {
            spawnBurst(targetX, targetY, 18);
          }
        } else {
          showBall = false;
          batKey = "batsman_celebrate";
        }
      } else {
        if (activeMood === "boundary" || activeMood === "explosive") {
          batKey = "batsman_celebrate";
          showBall = false;
        } else {
          const loop = (now % 4600) / 4600;
          if (loop < 0.35) {
            const p = loop / 0.35;
            bowlerX = bowlerStartX - (bowlerStartX - bowlerReleaseX) * p;
            bowlerKey = Math.floor(p * 6) % 2 === 0 ? "bowler_run0" : "bowler_run1";
            batKey = Math.floor(now / 450) % 2 === 0 ? "batsman_idle" : "batsman_tap";
            ballX = bowlerX - 3;
            ballY = batY - 9;
          } else if (loop < 0.62) {
            const p = (loop - 0.35) / 0.27;
            bowlerKey = "bowler_deliver";
            ballX = bowlerReleaseX - (bowlerReleaseX - (batX + 6)) * p;
            ballY = batY - 7 - Math.sin(p * Math.PI) * 4;
          } else if (loop < 0.82) {
            const p = (loop - 0.62) / 0.2;
            batKey = "batsman_shot";
            ballX = batX + 6 + p * 36;
            ballY = batY - 5;
          } else {
            showBall = false;
          }
        }
      }

      drawChar(bowlerKey, bowlerX, batY);
      drawChar(batKey, batX, batY);

      // Ball trail
      for (let i = trail.length - 1; i >= 0; i--) {
        const td = trail[i];
        td.life -= 1;
        if (td.life <= 0) {
          trail.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = td.life / 16;
        ctx.fillStyle = PALETTE.glowWarm;
        ctx.fillRect(Math.round(td.x), Math.round(td.y), 1, 1);
      }
      ctx.globalAlpha = 1;

      if (showBall) {
        ctx.fillStyle = PALETTE.outline;
        ctx.fillRect(Math.round(ballX) - 1, Math.round(ballY) - 1, 3, 3);
        ctx.fillStyle = PALETTE.redBall;
        ctx.fillRect(Math.round(ballX), Math.round(ballY), 2, 2);
      }

      // Particles
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx;
        pt.y += pt.vy;
        pt.vy += 0.04;
        pt.life -= 1;
        if (pt.life <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, pt.life / 16);
        ctx.fillStyle = pt.color;
        ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
      }
      ctx.globalAlpha = 1;

      // 9. DARKER EDGE VIGNETTE AT NIGHT
      if (night) {
        const vig = ctx.createRadialGradient(W * 0.5, H * 0.55, W * 0.24, W * 0.5, H * 0.55, W * 0.72);
        vig.addColorStop(0, "rgba(0,0,0,0)");
        vig.addColorStop(1, "rgba(4, 7, 16, 0.55)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    const onVis = () => {
      isVisible = !document.hidden;
      if (isVisible) rafId = window.requestAnimationFrame(renderFrame);
      else window.cancelAnimationFrame(rafId);
    };
    document.addEventListener("visibilitychange", onVis);
    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [isMobile, onBallHit, onDigitFlip]);

  // Normalized scoreboard hotspot so clicking the canvas scoreboard opens Project Info
  const boardHotspotStyle: React.CSSProperties = isMobile
    ? { right: "4.1%", top: "24%", width: "42.5%", height: "16.5%" }
    : { left: "62%", top: "24.5%", width: "23.5%", height: "23%" };

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pixelated block h-full w-full object-cover"
      />
      <button
        type="button"
        onClick={onBoardClick}
        aria-label="Open project details from scoreboard"
        title="Click scoreboard to view project info"
        style={boardHotspotStyle}
        className="absolute z-20 cursor-pointer bg-transparent focus:outline-none focus:ring-2 focus:ring-yellow-400"
      >
        <span className="sr-only">
          Scoreboard: Total {input.runs} for {input.wickets} in {input.overs.toFixed(1)} overs.
          Striker {input.striker}, Non-striker {input.non_striker}.
          {prediction ? ` Predicted final score ${prediction.predicted}.` : ""}
        </span>
      </button>
    </div>
  );
};
