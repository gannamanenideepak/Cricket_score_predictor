import * as THREE from "three";

function makeCanvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function fillNoise16(
  ctx: CanvasRenderingContext2D,
  palette: string[],
  seed = 1337
): void {
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

export interface VoxelTexturePack {
  grass: THREE.CanvasTexture;
  limeWool: THREE.CanvasTexture;
  sandstone: THREE.CanvasTexture;
  concreteLight: THREE.CanvasTexture;
  concreteDark: THREE.CanvasTexture;
  steelLattice: THREE.CanvasTexture;
  metalRailing: THREE.CanvasTexture;
  creamCanopy: THREE.CanvasTexture;
  beigeCanopy: THREE.CanvasTexture;
  darkGlass: THREE.CanvasTexture;
  charcoalFrame: THREE.CanvasTexture;
  orangeAccent: THREE.CanvasTexture;
  srhShirt: THREE.CanvasTexture;
  whiteLamp: THREE.CanvasTexture;
  whiteWool: THREE.CanvasTexture;
  oakPlanks: THREE.CanvasTexture;
  redBall: THREE.CanvasTexture;
  ads: THREE.CanvasTexture[];
  banners: THREE.CanvasTexture[];
  placards: THREE.CanvasTexture[]; // [eagle, orangeArmy, fireArmy, uppalRoar]
  srhFlagTex: THREE.CanvasTexture;
  dispose: () => void;
}

// Chunky 5x7 bold pixel glyphs for high-contrast readable ad boards & placards
const BOLD_GLYPHS: Record<string, string[]> = {
  A: ["01110", "11011", "11011", "11111", "11011", "11011", "11011"],
  E: ["11111", "11000", "11110", "11110", "11000", "11000", "11111"],
  F: ["11111", "11000", "11110", "11110", "11000", "11000", "11000"],
  G: ["01111", "11000", "11000", "11011", "11011", "11011", "01111"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  L: ["11000", "11000", "11000", "11000", "11000", "11000", "11111"],
  M: ["11011", "11111", "11111", "11111", "11011", "11011", "11011"],
  N: ["11011", "11111", "11111", "11111", "11011", "11011", "11011"],
  O: ["01110", "11011", "11011", "11011", "11011", "11011", "01110"],
  P: ["11110", "11011", "11011", "11110", "11000", "11000", "11000"],
  R: ["11110", "11011", "11011", "11110", "11011", "11011", "11011"],
  S: ["01111", "11000", "11000", "01110", "00011", "00011", "11110"],
  T: ["11111", "11111", "00100", "00100", "00100", "00100", "00100"],
  U: ["11011", "11011", "11011", "11011", "11011", "11011", "01110"],
  W: ["11011", "11011", "11011", "11111", "11111", "11111", "11011"],
  Y: ["11011", "11011", "01110", "00100", "00100", "00100", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

function drawChunkyText(
  ctx: CanvasRenderingContext2D,
  text: string,
  w: number,
  h: number,
  fg: string,
  outline: string,
  fillRatio = 0.7
): void {
  const pxSize = Math.max(2, Math.floor((h * fillRatio) / 7));
  const charW = 5 * pxSize;
  const gap = Math.max(pxSize, Math.floor(pxSize * 0.9));
  const maxContentW = w - 24;

  let step = charW + gap;
  let totalW = text.length * step - gap;
  let actualPx = pxSize;
  if (totalW > maxContentW) {
    const scale = maxContentW / totalW;
    actualPx = Math.max(2, Math.floor(pxSize * scale));
    step = 5 * actualPx + Math.max(2, Math.floor(actualPx * 0.7));
    totalW = text.length * step - Math.max(2, Math.floor(actualPx * 0.7));
  }

  const startX = Math.floor((w - totalW) / 2);
  const startY = Math.floor((h - 7 * actualPx) / 2);

  // 1-pixel (scaled) dark outline pass
  const drawPass = (ox: number, oy: number, color: string) => {
    ctx.fillStyle = color;
    let cx = startX + ox;
    for (const ch of text) {
      const g = BOLD_GLYPHS[ch] ?? BOLD_GLYPHS[" "];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (g[r][c] === "1") {
            ctx.fillRect(cx + c * actualPx, startY + oy + r * actualPx, actualPx, actualPx);
          }
        }
      }
      cx += step;
    }
  };

  const out = Math.max(2, Math.floor(actualPx * 0.25));
  drawPass(-out, 0, outline);
  drawPass(out, 0, outline);
  drawPass(0, -out, outline);
  drawPass(0, out, outline);
  drawPass(0, 0, fg);
}

function makeHighResAdTexture(
  label: string,
  bg: string,
  fg: string,
  outline = "#090b0f"
): THREE.CanvasTexture {
  return makeCanvasTexture(512, 128, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 128);
    ctx.fillStyle = "#090b0f";
    ctx.fillRect(0, 0, 512, 6);
    ctx.fillRect(0, 122, 512, 6);
    drawChunkyText(ctx, label, 512, 128, fg, outline, 0.7);
  });
}

function makePlacardTextTexture(
  line1: string,
  line2: string,
  bg: string,
  fg: string,
  border: string
): THREE.CanvasTexture {
  return makeCanvasTexture(128, 96, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 96);
    ctx.strokeStyle = border;
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 88);

    const drawSub = (txt: string, yOff: number) => {
      const sub = document.createElement("canvas");
      sub.width = 112;
      sub.height = 36;
      const sctx = sub.getContext("2d")!;
      sctx.imageSmoothingEnabled = false;
      drawChunkyText(sctx, txt, 112, 36, fg, "#090b0f", 0.78);
      ctx.drawImage(sub, 8, yOff);
    };
    drawSub(line1, 12);
    drawSub(line2, 48);
  });
}

export function createVoxelTextures(): VoxelTexturePack {
  const grass = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#418a2a", "#4a9630", "#3a7f24", "#51a035"], 101);
  });

  const limeWool = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#62b339", "#6cc040", "#58a632", "#74c947"], 202);
  });

  const sandstone = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#e0c591", "#d6b880", "#e8cf9f", "#cca972"], 303);
    ctx.fillStyle = "#bfa065";
    ctx.fillRect(2, 5, 4, 2);
    ctx.fillRect(9, 11, 5, 2);
  });

  const concreteLight = makeCanvasTexture(16, 16, (ctx) => {
    // Warm Uppal Hyderabad orange-terracotta fascia
    fillNoise16(ctx, ["#df6226", "#d4571e", "#e86e33", "#c74d17"], 410);
  });

  const concreteDark = makeCanvasTexture(16, 16, (ctx) => {
    // Warm orange-tinted stadium concrete walls & steps
    fillNoise16(ctx, ["#6b4738", "#5e3d30", "#785140", "#523529"], 420);
  });

  const steelLattice = makeCanvasTexture(16, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = "#64748b";
    ctx.fillRect(0, 0, 2, 16);
    ctx.fillRect(14, 0, 2, 16);
    ctx.fillRect(0, 0, 16, 2);
    ctx.fillRect(0, 14, 16, 2);
    for (let i = 0; i < 16; i += 2) {
      ctx.fillRect(i, i, 2, 2);
      ctx.fillRect(14 - i, i, 2, 2);
    }
  });

  const metalRailing = makeCanvasTexture(16, 16, (ctx) => {
    ctx.clearRect(0, 0, 16, 16);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 1, 16, 2);
    ctx.fillRect(0, 13, 16, 2);
    ctx.fillRect(2, 0, 2, 16);
    ctx.fillRect(7, 0, 2, 16);
    ctx.fillRect(12, 0, 2, 16);
  });

  const creamCanopy = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#f5efe0", "#ede4cf", "#faf6eb"], 510);
  });

  const beigeCanopy = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#dfd3b8", "#d4c5a5", "#e6dcc5"], 520);
  });

  const darkGlass = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#0f172a", "#1e293b", "#132036"], 530);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(2, 2, 3, 1);
    ctx.fillRect(3, 3, 2, 1);
  });

  const charcoalFrame = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#1f2937", "#111827", "#273244"], 540);
  });

  const orangeAccent = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#ff5a00", "#ea580c", "#fb923c"], 550);
  });

  // Batting team shirt: bright orange with ~1 in 10 pixels sparse black scatter
  const srhShirt = makeCanvasTexture(16, 16, (ctx) => {
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(0, 0, 16, 16);
    let s = 909;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    ctx.fillStyle = "#111827";
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        if (rand() < 0.1) ctx.fillRect(x, y, 1, 1);
      }
    }
  });

  const whiteLamp = makeCanvasTexture(16, 16, (ctx) => {
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(2, 2, 12, 12);
  });

  const whiteWool = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#f8fafc", "#f1f5f9", "#e2e8f0"], 808);
  });

  const oakPlanks = makeCanvasTexture(16, 16, (ctx) => {
    fillNoise16(ctx, ["#a67341", "#966535", "#b37f4b"], 404);
  });

  const redBall = makeCanvasTexture(16, 16, (ctx) => {
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(0, 0, 16, 16);
    ctx.fillStyle = "#fecaca";
    ctx.fillRect(0, 7, 16, 2);
  });

  // 6 high-contrast 512x128 ad boards repeated evenly (PLAY WITH FIRE instead of PAPAYA ARMY)
  const ads = [
    makeHighResAdTexture("ORANGE ARMY", "#c2410c", "#ffffff"),
    makeHighResAdTexture("FIRE ARMY", "#111827", "#ffffff"),
    makeHighResAdTexture("PLAY WITH FIRE", "#f8fafc", "#111827", "#cbd5e1"),
    makeHighResAdTexture("UPPAL ROAR", "#ff5a00", "#111827", "#ffffff"),
    makeHighResAdTexture("ORANGE STORM", "#111827", "#ffffff"),
    makeHighResAdTexture("WE ARE ORANGE", "#c2410c", "#ffffff"),
  ];

  const banners = [
    makeHighResAdTexture("ORANGE ARMY", "#ff5a00", "#ffffff"),
    makeHighResAdTexture("UPPAL ROAR", "#ea580c", "#111827", "#ffffff"),
    makeHighResAdTexture("FIRE ARMY", "#ff5a00", "#ffffff"),
    makeHighResAdTexture("ORANGE STORM", "#ea580c", "#ffffff"),
  ];

  // Placard textures: [eagle, orangeArmy, fireArmy, uppalRoar]
  const eaglePlacard = makeCanvasTexture(128, 96, (ctx) => {
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(0, 0, 128, 96);
    ctx.strokeStyle = "#f8fafc";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, 120, 88);
  });

  const srhFlagTex = makeCanvasTexture(64, 40, (ctx) => {
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(0, 0, 64, 40);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 62, 38);
  });

  // Async load 24x24 pixel-art SRH eagle onto eaglePlacard and srhFlagTex
  const eagleImg = new Image();
  eagleImg.src = "/stadium/srh-eagle-24.png";
  eagleImg.onload = () => {
    const pCtx = (eaglePlacard.image as HTMLCanvasElement).getContext("2d")!;
    pCtx.imageSmoothingEnabled = false;
    pCtx.drawImage(eagleImg, 28, 12, 72, 72);
    eaglePlacard.needsUpdate = true;

    const fCtx = (srhFlagTex.image as HTMLCanvasElement).getContext("2d")!;
    fCtx.imageSmoothingEnabled = false;
    fCtx.drawImage(eagleImg, 16, 4, 32, 32);
    srhFlagTex.needsUpdate = true;
  };

  const placards = [
    eaglePlacard,
    makePlacardTextTexture("ORANGE", "ARMY", "#111827", "#ffffff", "#ff5a00"),
    makePlacardTextTexture("FIRE", "ARMY", "#ff5a00", "#111827", "#111827"),
    makePlacardTextTexture("UPPAL", "ROAR", "#111827", "#ff6b1a", "#f8fafc"),
  ];

  const all = [
    grass,
    limeWool,
    sandstone,
    concreteLight,
    concreteDark,
    steelLattice,
    metalRailing,
    creamCanopy,
    beigeCanopy,
    darkGlass,
    charcoalFrame,
    orangeAccent,
    srhShirt,
    whiteLamp,
    whiteWool,
    oakPlanks,
    redBall,
    ...ads,
    ...banners,
    ...placards,
    srhFlagTex,
  ];

  return {
    grass,
    limeWool,
    sandstone,
    concreteLight,
    concreteDark,
    steelLattice,
    metalRailing,
    creamCanopy,
    beigeCanopy,
    darkGlass,
    charcoalFrame,
    orangeAccent,
    srhShirt,
    whiteLamp,
    whiteWool,
    oakPlanks,
    redBall,
    ads,
    banners,
    placards,
    srhFlagTex,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
