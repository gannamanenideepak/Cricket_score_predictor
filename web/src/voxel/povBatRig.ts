import * as THREE from "three";

export type PovBatMode = "idle" | "ready" | "swing";
export type PovBatShot =
  | "cover"
  | "ondrive"
  | "punch"
  | "defense"
  | "pull"
  | "loft"
  | "sweep";

export interface PovBatState {
  mode: PovBatMode;
  shot: PovBatShot;
  progress: number;
  time: number;
}

export interface PovBatRig {
  root: THREE.Group;
  update: (state: PovBatState) => void;
  dispose: () => void;
}

function makePixelTexture(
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

function createWillowFrontTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 32, (ctx) => {
    const grain = ["#ead3a5", "#e2c690", "#d9b87d", "#efe0ba"];
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = (x * 3 + Math.floor(y / 4) + (x % 2)) % grain.length;
        ctx.fillStyle = grain[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // Subtle dark edge shading for crisp voxel definition
    ctx.fillStyle = "#bfa068";
    ctx.fillRect(0, 0, 1, 32);
    ctx.fillRect(15, 0, 1, 32);

    // SRH Orange & Black sticker band across upper-mid blade
    ctx.fillStyle = "#141418";
    ctx.fillRect(1, 5, 14, 9);

    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(2, 6, 12, 7);

    // Inner black chevron/diamond emblem
    ctx.fillStyle = "#141418";
    ctx.fillRect(4, 7, 8, 5);
    ctx.fillStyle = "#ff7a1a";
    ctx.fillRect(6, 8, 4, 3);
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(7, 9, 2, 1);

    // Lower orange accent stripe
    ctx.fillStyle = "#141418";
    ctx.fillRect(2, 15, 12, 2);
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(4, 15, 8, 1);

    // Rubber toe guard at bottom
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 29, 16, 3);
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(1, 29, 14, 1);
  });
}

function createWillowBackTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 32, (ctx) => {
    const grain = ["#e4ca96", "#dab97e", "#d0ab6c", "#ead3a5"];
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = (x * 5 + Math.floor(y / 3)) % grain.length;
        ctx.fillStyle = grain[idx];
        ctx.fillRect(x, y, 1, 1);
      }
    }

    // SRH spine sticker
    ctx.fillStyle = "#141418";
    ctx.fillRect(3, 4, 10, 14);
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(4, 5, 8, 12);
    ctx.fillStyle = "#141418";
    ctx.fillRect(6, 7, 4, 8);
    ctx.fillStyle = "#ff8533";
    ctx.fillRect(7, 8, 2, 6);

    // Rubber toe guard
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 29, 16, 3);
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(1, 29, 14, 1);
  });
}

function createWillowSideTexture(): THREE.CanvasTexture {
  return makePixelTexture(8, 32, (ctx) => {
    for (let y = 0; y < 32; y++) {
      ctx.fillStyle = y >= 29 ? "#18181b" : y % 3 === 0 ? "#cfa96c" : "#dec089";
      ctx.fillRect(0, y, 8, 1);
    }
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(0, 6, 8, 7);
    ctx.fillStyle = "#141418";
    ctx.fillRect(0, 5, 8, 1);
    ctx.fillRect(0, 13, 8, 1);
  });
}

function createGripTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 16, (ctx) => {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const band = (y + Math.floor(x / 2)) % 4;
        if (band === 0 || band === 1) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#ff5a00" : "#e64e00";
        } else {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#18181b" : "#27272a";
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }
  });
}

function createGloveBackTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 16, (ctx) => {
    // Crisp white padded batting glove
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, 16, 16);

    // Padded bolster shading
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 4, 16, 1);
    ctx.fillRect(0, 8, 16, 1);
    ctx.fillRect(0, 12, 16, 1);

    // Vertical finger pad dividers
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(4, 1, 1, 11);
    ctx.fillRect(8, 1, 1, 11);
    ctx.fillRect(12, 1, 1, 11);

    // SRH orange & black knuckle/wrist trim
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(1, 12, 14, 2);
    ctx.fillStyle = "#18181b";
    ctx.fillRect(0, 14, 16, 2);
  });
}

function createGlovePalmTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 16, (ctx) => {
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(0, 0, 16, 16);
    // Reinforced dark grip patch
    ctx.fillStyle = "#334155";
    ctx.fillRect(2, 3, 12, 9);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(4, 5, 8, 5);
    ctx.fillStyle = "#ff5a00";
    ctx.fillRect(2, 13, 12, 2);
  });
}

function createSleeveTexture(): THREE.CanvasTexture {
  return makePixelTexture(16, 16, (ctx) => {
    let s = 4242;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const r = rand();
        ctx.fillStyle = r < 0.12 ? "#18181b" : r < 0.48 ? "#e85000" : "#ff5a00";
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // Black cuff border
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 13, 16, 3);
    ctx.fillStyle = "#ff7a1a";
    ctx.fillRect(0, 12, 16, 1);
  });
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface Pose {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  wristX: number;
  wristY: number;
  wristZ: number;
}

const BASE_POSE: Pose = {
  posX: -0.27,
  posY: -0.20,
  posZ: -0.58,
  rotX: 0.42,
  rotY: 0.32,
  rotZ: -0.26,
  wristX: 0,
  wristY: 0,
  wristZ: 0,
};

function evaluateSwingPose(shot: PovBatShot, rawProgress: number): Pose {
  const p = clamp01(rawProgress);

  // Split swing into: windup (0..0.28), strike (0.28..0.62), follow-through (0.62..1.0)
  let windup = 0;
  let strike = 0;
  let follow = 0;

  if (p < 0.28) {
    windup = smoothstep(p / 0.28);
  } else if (p < 0.62) {
    windup = 1 - smoothstep((p - 0.28) / 0.14);
    strike = smoothstep((p - 0.28) / 0.34);
  } else {
    strike = 1 - smoothstep((p - 0.62) / 0.38);
    follow = smoothstep((p - 0.62) / 0.38);
  }

  switch (shot) {
    case "cover": {
      // Backlift up-left, then crisp drive forward-right through extra cover
      const backlift = windup;
      const drive = strike;
      const easeOut = follow;
      return {
        posX: BASE_POSE.posX - 0.05 * backlift + 0.24 * drive + 0.12 * easeOut,
        posY: BASE_POSE.posY + 0.09 * backlift - 0.03 * drive + 0.04 * easeOut,
        posZ: BASE_POSE.posZ + 0.06 * backlift - 0.12 * drive - 0.04 * easeOut,
        rotX: BASE_POSE.rotX - 0.48 * backlift + 0.72 * drive + 0.34 * easeOut,
        rotY: BASE_POSE.rotY + 0.35 * backlift - 0.78 * drive - 0.38 * easeOut,
        rotZ: BASE_POSE.rotZ + 0.24 * backlift - 0.42 * drive - 0.18 * easeOut,
        wristX: -0.22 * backlift + 0.36 * drive + 0.15 * easeOut,
        wristY: -0.32 * drive,
        wristZ: -0.18 * drive,
      };
    }

    case "ondrive": {
      // Step forward, full bat face straight-to-leg between bowler and mid-on
      const backlift = windup;
      const drive = strike;
      const easeOut = follow;
      return {
        posX: BASE_POSE.posX + 0.04 * backlift + 0.10 * drive + 0.05 * easeOut,
        posY: BASE_POSE.posY + 0.08 * backlift + 0.01 * drive + 0.05 * easeOut,
        posZ: BASE_POSE.posZ + 0.06 * backlift - 0.14 * drive - 0.05 * easeOut,
        rotX: BASE_POSE.rotX - 0.45 * backlift + 0.85 * drive + 0.42 * easeOut,
        rotY: BASE_POSE.rotY - 0.12 * backlift + 0.32 * drive + 0.15 * easeOut,
        rotZ: BASE_POSE.rotZ + 0.12 * backlift + 0.16 * drive + 0.08 * easeOut,
        wristX: -0.18 * backlift + 0.38 * drive + 0.16 * easeOut,
        wristY: 0.18 * drive,
        wristZ: 0.14 * drive,
      };
    }

    case "punch": {
      // Compact back-foot punch with short backlift and firm vertical face
      const backlift = windup * 0.65;
      const punch = strike;
      const easeOut = follow;
      return {
        posX: BASE_POSE.posX - 0.02 * backlift + 0.18 * punch + 0.08 * easeOut,
        posY: BASE_POSE.posY + 0.06 * backlift + 0.03 * punch + 0.02 * easeOut,
        posZ: BASE_POSE.posZ + 0.05 * backlift - 0.10 * punch - 0.03 * easeOut,
        rotX: BASE_POSE.rotX - 0.32 * backlift + 0.56 * punch + 0.22 * easeOut,
        rotY: BASE_POSE.rotY + 0.18 * backlift - 0.44 * punch - 0.18 * easeOut,
        rotZ: BASE_POSE.rotZ + 0.10 * backlift - 0.16 * punch,
        wristX: -0.12 * backlift + 0.28 * punch,
        wristY: -0.18 * punch,
        wristZ: -0.10 * punch,
      };
    }

    case "defense": {
      // Controlled stride forward, bat angled slightly downward to block safely
      const prep = windup * 0.45;
      const block = Math.min(1, strike + follow * 0.55);
      return {
        posX: BASE_POSE.posX + 0.12 * block,
        posY: BASE_POSE.posY + 0.04 * prep - 0.04 * block,
        posZ: BASE_POSE.posZ - 0.10 * block,
        rotX: BASE_POSE.rotX - 0.18 * prep + 0.36 * block,
        rotY: BASE_POSE.rotY - 0.18 * block,
        rotZ: BASE_POSE.rotZ + 0.12 * block,
        wristX: 0.16 * block,
        wristY: -0.06 * block,
        wristZ: 0,
      };
    }

    case "pull": {
      // High hands, sharp horizontal pull across from off-side to leg-side
      const backlift = windup;
      const pull = strike;
      const easeOut = follow;
      return {
        posX: BASE_POSE.posX + 0.18 * backlift - 0.18 * pull - 0.12 * easeOut,
        posY: BASE_POSE.posY + 0.14 * backlift + 0.08 * pull + 0.03 * easeOut,
        posZ: BASE_POSE.posZ + 0.05 * backlift - 0.09 * pull - 0.02 * easeOut,
        rotX: BASE_POSE.rotX - 0.25 * backlift + 0.32 * pull + 0.14 * easeOut,
        rotY: BASE_POSE.rotY - 0.55 * backlift + 1.25 * pull + 0.75 * easeOut,
        rotZ: BASE_POSE.rotZ - 0.45 * backlift + 1.05 * pull + 0.58 * easeOut,
        wristX: -0.15 * backlift + 0.24 * pull,
        wristY: 0.48 * pull + 0.25 * easeOut,
        wristZ: 0.55 * pull + 0.3 * easeOut,
      };
    }

    case "loft": {
      // High vertical backlift, full straight swing up toward the sightscreen
      const backlift = windup;
      const loft = strike;
      const easeOut = follow;
      return {
        posX: BASE_POSE.posX + 0.06 * backlift + 0.16 * loft + 0.10 * easeOut,
        posY: BASE_POSE.posY + 0.10 * backlift + 0.12 * loft + 0.14 * easeOut,
        posZ: BASE_POSE.posZ + 0.08 * backlift - 0.15 * loft - 0.06 * easeOut,
        rotX: BASE_POSE.rotX - 0.62 * backlift + 1.18 * loft + 0.78 * easeOut,
        rotY: BASE_POSE.rotY + 0.12 * backlift - 0.24 * loft - 0.12 * easeOut,
        rotZ: BASE_POSE.rotZ + 0.15 * backlift - 0.08 * loft,
        wristX: -0.28 * backlift + 0.52 * loft + 0.34 * easeOut,
        wristY: -0.10 * loft,
        wristZ: 0.08 * loft,
      };
    }

    case "sweep": {
      // Drop low, flatten bat horizontally and sweep across from right to left
      const crouch = Math.min(1, windup + strike * 0.9 + follow * 0.4);
      const sweep = strike;
      const easeOut = follow;
      return {
        posX: BASE_POSE.posX + 0.16 * windup - 0.16 * sweep - 0.10 * easeOut,
        posY: BASE_POSE.posY - 0.10 * crouch + 0.02 * sweep,
        posZ: BASE_POSE.posZ + 0.04 * windup - 0.10 * sweep - 0.04 * easeOut,
        rotX: BASE_POSE.rotX + 0.18 * crouch + 0.28 * sweep + 0.16 * easeOut,
        rotY: BASE_POSE.rotY - 0.65 * windup + 1.32 * sweep + 0.80 * easeOut,
        rotZ: BASE_POSE.rotZ - 0.78 * crouch + 1.15 * sweep + 0.65 * easeOut,
        wristX: 0.14 * sweep,
        wristY: 0.52 * sweep + 0.28 * easeOut,
        wristZ: 0.62 * sweep + 0.32 * easeOut,
      };
    }
  }
}

export function createPovBatRig(): PovBatRig {
  const root = new THREE.Group();
  root.name = "PovBatRigRoot";

  const rigPivot = new THREE.Group();
  rigPivot.position.set(BASE_POSE.posX, BASE_POSE.posY, BASE_POSE.posZ);
  rigPivot.rotation.set(BASE_POSE.rotX, BASE_POSE.rotY, BASE_POSE.rotZ);
  root.add(rigPivot);

  const wristPivot = new THREE.Group();
  rigPivot.add(wristPivot);

  // Procedural pixel textures (NearestFilter)
  const willowFrontTex = createWillowFrontTexture();
  const willowBackTex = createWillowBackTexture();
  const willowSideTex = createWillowSideTexture();
  const gripTex = createGripTexture();
  const gloveBackTex = createGloveBackTexture();
  const glovePalmTex = createGlovePalmTexture();
  const sleeveTex = createSleeveTexture();

  const textures: THREE.Texture[] = [
    willowFrontTex,
    willowBackTex,
    willowSideTex,
    gripTex,
    gloveBackTex,
    glovePalmTex,
    sleeveTex,
  ];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const willowFrontMat = trackMat(new THREE.MeshLambertMaterial({ map: willowFrontTex }));
  const willowBackMat = trackMat(new THREE.MeshLambertMaterial({ map: willowBackTex }));
  const willowSideMat = trackMat(new THREE.MeshLambertMaterial({ map: willowSideTex }));
  const willowPlainMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xe2c690 }));
  const toeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x18181b }));
  const gripMat = trackMat(new THREE.MeshLambertMaterial({ map: gripTex }));
  const spineMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xd9b87d }));
  const srhOrangeMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xff5a00 }));
  const srhBlackMat = trackMat(new THREE.MeshLambertMaterial({ color: 0x141418 }));
  const gloveBackMat = trackMat(new THREE.MeshLambertMaterial({ map: gloveBackTex }));
  const glovePalmMat = trackMat(new THREE.MeshLambertMaterial({ map: glovePalmTex }));
  const gloveWhiteMat = trackMat(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  const sleeveMat = trackMat(new THREE.MeshLambertMaterial({ map: sleeveTex }));

  // Bat assembly (origin at mid-grip between the two gloved hands)
  const batGroup = new THREE.Group();
  wristPivot.add(batGroup);

  const handle = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.25, 0.036)),
    gripMat
  );
  handle.position.set(0, 0.01, 0);
  batGroup.add(handle);

  // Handle top cap
  const handleCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.042, 0.022, 0.042)),
    srhOrangeMat
  );
  handleCap.position.set(0, 0.142, 0);
  batGroup.add(handleCap);

  // Bat shoulder splice
  const shoulder = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.074, 0.045, 0.042)),
    willowPlainMat
  );
  shoulder.position.set(0, -0.132, 0);
  batGroup.add(shoulder);

  // Main willow blade
  const bladeMats = [
    willowSideMat,
    willowSideMat,
    willowPlainMat,
    toeMat,
    willowFrontMat,
    willowBackMat,
  ];
  const blade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.116, 0.54, 0.042)),
    bladeMats
  );
  blade.position.set(0, -0.422, 0);
  batGroup.add(blade);

  // Raised back spine ridge (classic cricket bat profile)
  const spine = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.046, 0.44, 0.022)),
    spineMat
  );
  spine.position.set(0, -0.39, -0.028);
  batGroup.add(spine);

  // SRH sticker accent strip on spine
  const spineSticker = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.048, 0.15, 0.024)),
    srhOrangeMat
  );
  spineSticker.position.set(0, -0.28, -0.028);
  batGroup.add(spineSticker);

  // Helper to build a chunky Minecraft-style gloved hand + SRH forearm
  const makeGlovedHand = (
    yOnHandle: number,
    armOffsetX: number,
    armRotY: number,
    armRotZ: number
  ) => {
    const handGroup = new THREE.Group();
    handGroup.position.set(0, yOnHandle, 0);

    const gloveMats = [
      gloveBackMat,
      gloveBackMat,
      gloveWhiteMat,
      gloveWhiteMat,
      gloveBackMat,
      glovePalmMat,
    ];
    const palm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.076, 0.078, 0.082)),
      gloveMats
    );
    handGroup.add(palm);

    // Padded finger bolster blocks on front/outer side
    const pad1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.078, 0.024, 0.028)),
      gloveBackMat
    );
    pad1.position.set(0, 0.022, 0.046);
    const pad2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.078, 0.024, 0.028)),
      gloveBackMat
    );
    pad2.position.set(0, -0.014, 0.046);
    handGroup.add(pad1, pad2);

    // Thumb guard
    const thumb = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.046, 0.034)),
      gloveWhiteMat
    );
    thumb.position.set(armOffsetX > 0 ? -0.036 : 0.036, 0.032, 0.024);
    handGroup.add(thumb);

    // SRH orange + black wristband
    const cuff = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.082, 0.042, 0.082)),
      srhBlackMat
    );
    cuff.position.set(armOffsetX * 0.25, 0.005, 0.055);
    const cuffStripe = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.084, 0.016, 0.084)),
      srhOrangeMat
    );
    cuffStripe.position.set(armOffsetX * 0.25, 0.005, 0.048);
    handGroup.add(cuff, cuffStripe);

    // SRH orange jersey forearm extending back toward player shoulder
    const armPivot = new THREE.Group();
    armPivot.position.set(armOffsetX * 0.28, 0.0, 0.068);
    armPivot.rotation.set(0.18, armRotY, armRotZ);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.086, 0.086, 0.26)),
      sleeveMat
    );
    forearm.position.set(0, 0, 0.13);
    armPivot.add(forearm);

    handGroup.add(armPivot);
    return handGroup;
  };

  // Top hand (left) higher on handle; bottom hand (right) lower on handle
  const topHand = makeGlovedHand(0.065, -0.08, -0.38, 0.22);
  const bottomHand = makeGlovedHand(-0.022, 0.08, 0.34, -0.18);
  batGroup.add(topHand, bottomHand);

  const update = ({ mode, shot, progress, time }: PovBatState) => {
    if (mode === "swing") {
      const pose = evaluateSwingPose(shot, progress);
      rigPivot.position.set(pose.posX, pose.posY, pose.posZ);
      rigPivot.rotation.set(pose.rotX, pose.rotY, pose.rotZ);
      wristPivot.rotation.set(pose.wristX, pose.wristY, pose.wristZ);
      return;
    }

    if (mode === "ready") {
      // Poised, slightly raised stance with subtle focus micro-bob
      const bob = Math.sin(time * 4.2) * 0.008;
      const tap = Math.max(0, Math.sin(time * 5.0)) * 0.012;
      rigPivot.position.set(
        BASE_POSE.posX + 0.015,
        BASE_POSE.posY + 0.032 + bob - tap * 0.4,
        BASE_POSE.posZ + 0.01
      );
      rigPivot.rotation.set(
        BASE_POSE.rotX - 0.10 + tap * 1.4,
        BASE_POSE.rotY + 0.05,
        BASE_POSE.rotZ + 0.04
      );
      wristPivot.rotation.set(-0.06 + tap * 1.8, 0, 0);
      return;
    }

    // "idle": gentle crease tap + breathing sway
    const breath = Math.sin(time * 2.1) * 0.007;
    const tapWave = Math.pow(Math.max(0, Math.sin(time * 3.4)), 2);
    rigPivot.position.set(
      lerp(BASE_POSE.posX, BASE_POSE.posX + 0.006, 0.5 + 0.5 * Math.sin(time * 1.3)),
      BASE_POSE.posY + breath - tapWave * 0.018,
      BASE_POSE.posZ
    );
    rigPivot.rotation.set(
      BASE_POSE.rotX + tapWave * 0.09,
      BASE_POSE.rotY + Math.sin(time * 1.3) * 0.02,
      BASE_POSE.rotZ
    );
    wristPivot.rotation.set(tapWave * 0.12, 0, 0);
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  };

  return { root, update, dispose };
}
