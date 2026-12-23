import * as THREE from "three";
import { VoxelTexturePack } from "./textures";

export type ScoreboardEventBanner =
  | "FOUR"
  | "SIX"
  | "OUT"
  | "WIDE"
  | "NOT OUT"
  | "REVIEW";

export interface ScoreboardState {
  total: number;
  wickets: number;
  overs: string;
  predicted: number | null;
  eventBanner?: ScoreboardEventBanner | null;
  superOverBalls?: string[];
}

export interface StumpSet {
  group: THREE.Group;
  pieces: Array<{
    mesh: THREE.Mesh;
    initPos: THREE.Vector3;
    vel: THREE.Vector3;
    rotVel: THREE.Vector3;
  }>;
}

export type SkyMode = "day" | "sunset" | "night";

export interface StadiumBuild {
  root: THREE.Group;
  battingDugout: THREE.Group;
  bowlingDugout: THREE.Group;
  fanStand: THREE.Group;
  leftStumps: StumpSet;
  rightStumps: StumpSet;
  updateScoreboard: (state: ScoreboardState) => void;
  updateCrowd: (time: number, excitement: number, wicketCelebrate?: boolean) => void;
  updateAtmosphere: (time: number, skyMode: SkyMode | boolean) => void;
  updateDugoutBeacon: (time: number, hovered: boolean) => void;
  updateFanStandBeacon: (time: number, hovered: boolean) => void;
  resetStumps: () => void;
  scatterLeftStumps: () => void;
  setZingBails: (end: "left" | "right", lit: boolean, popped: boolean, popProgress?: number) => void;
  stepStumpPhysics: (dt: number) => void;
}

const SEAT_ORANGE = [0xff5a00, 0xea580c, 0xc2410c, 0xfb923c];
const SKIN_TONES = [0xf1c27d, 0xe2a87e, 0xc68642, 0x8d5524];

function createStumpSet(
  x: number,
  oakMat: THREE.Material,
  whiteMat: THREE.Material
): StumpSet {
  const group = new THREE.Group();
  group.position.set(x, 0, 0);

  const pieces: StumpSet["pieces"] = [];
  const stumpGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
  const bailGeo = new THREE.BoxGeometry(0.1, 0.1, 0.36);

  [-0.36, 0, 0.36].forEach((zOff) => {
    const m = new THREE.Mesh(stumpGeo, oakMat);
    m.position.set(0, 0.58, zOff);
    m.castShadow = true;
    group.add(m);
    pieces.push({
      mesh: m,
      initPos: m.position.clone(),
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
    });
  });

  [-0.18, 0.18].forEach((zOff) => {
    const b = new THREE.Mesh(bailGeo, whiteMat);
    b.position.set(0, 1.2, zOff);
    b.castShadow = true;
    group.add(b);
    pieces.push({
      mesh: b,
      initPos: b.position.clone(),
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
    });
  });

  return { group, pieces };
}

export function buildVoxelStadium(
  textures: VoxelTexturePack,
  isMobile = false
): StadiumBuild {
  const root = new THREE.Group();

  // Materials
  const grassMat = new THREE.MeshLambertMaterial({ map: textures.grass });
  const limeMat = new THREE.MeshLambertMaterial({ map: textures.limeWool });
  const sandMat = new THREE.MeshLambertMaterial({ map: textures.sandstone });
  const whiteMat = new THREE.MeshLambertMaterial({ map: textures.whiteWool });
  const oakMat = new THREE.MeshLambertMaterial({ map: textures.oakPlanks });
  const concreteLightMat = new THREE.MeshLambertMaterial({ map: textures.concreteLight });
  const concreteDarkMat = new THREE.MeshLambertMaterial({ map: textures.concreteDark });
  const darkGlassMat = new THREE.MeshLambertMaterial({ map: textures.darkGlass });
  const charcoalMat = new THREE.MeshLambertMaterial({ map: textures.charcoalFrame });
  const orangeAccentMat = new THREE.MeshLambertMaterial({ map: textures.orangeAccent });
  const creamCanopyMat = new THREE.MeshLambertMaterial({
    map: textures.creamCanopy,
    emissive: new THREE.Color(0xff5a00),
    emissiveIntensity: 0,
    side: THREE.DoubleSide,
  });
  const beigeCanopyMat = new THREE.MeshLambertMaterial({
    map: textures.beigeCanopy,
    emissive: new THREE.Color(0xff4d00),
    emissiveIntensity: 0,
    side: THREE.DoubleSide,
  });
  const steelMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const steelLatticeMat = new THREE.MeshLambertMaterial({
    map: textures.steelLattice,
    transparent: true,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const metalRailingMat = new THREE.MeshLambertMaterial({
    map: textures.metalRailing,
    transparent: true,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
  });
  const lampMat = new THREE.MeshBasicMaterial({ map: textures.whiteLamp });

  const makeInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    coords: Array<[number, number, number]>,
    receiveShadow = true,
    castShadow = false
  ) => {
    const im = new THREE.InstancedMesh(geo, mat, coords.length);
    im.receiveShadow = receiveShadow;
    im.castShadow = castShadow;
    const dummy = new THREE.Object3D();
    coords.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    return im;
  };

  // 1. CIRCULAR FIELD + THIN FLAT DECAL BOUNDARY LINE & 30-YARD CIRCLE
  const unitGeo = new THREE.BoxGeometry(1, 1, 1);
  const grassPositions: Array<[number, number, number]> = [];
  const limePositions: Array<[number, number, number]> = [];

  const R = 48;
  const RX = R;
  const RZ = R;
  const tier1Start = R + 2.0;

  for (let x = -(R + 3); x <= R + 3; x++) {
    for (let z = -(R + 3); z <= R + 3; z++) {
      const r = Math.hypot(x, z);
      if (r <= tier1Start + 0.5) {
        const stripe = Math.floor((x + 100) / 4) % 2 === 0;
        if (stripe) grassPositions.push([x, -0.5, z]);
        else limePositions.push([x, -0.5, z]);
      }
    }
  }
  root.add(makeInstanced(unitGeo, grassMat, grassPositions));
  root.add(makeInstanced(unitGeo, limeMat, limePositions));

  // Very thin (~0.25 block wide) flat decal BLUE boundary line ~2.44 blocks of open grass in FRONT of ad boards
  const boundaryLineGeo = new THREE.RingGeometry(0.976, 0.985, 96);
  boundaryLineGeo.rotateX(-Math.PI / 2);
  const boundaryLine = new THREE.Mesh(
    boundaryLineGeo,
    new THREE.MeshBasicMaterial({ color: 0x2563eb })
  );
  boundaryLine.scale.set(R - 1.0, 1, R - 1.0);
  boundaryLine.position.y = 0.025;
  root.add(boundaryLine);

  // Thin (~0.25 block wide), slightly translucent white 30-yard circle flat decal
  const circleDecalGeo = new THREE.RingGeometry(0.985, 0.998, 84);
  circleDecalGeo.rotateX(-Math.PI / 2);
  const circleDecal = new THREE.Mesh(
    circleDecalGeo,
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78 })
  );
  circleDecal.scale.set(21.5, 1, 21.5);
  circleDecal.position.y = 0.025;
  root.add(circleDecal);

  // 2. HORIZONTAL SANDSTONE PITCH + WHITE CREASES + WOODEN STUMPS
  const pitchPositions: Array<[number, number, number]> = [];
  for (let x = -12; x <= 12; x++) {
    for (let z = -2; z <= 2; z++) {
      pitchPositions.push([x, -0.45, z]);
    }
  }
  root.add(makeInstanced(unitGeo, sandMat, pitchPositions));

  const creaseGeo = new THREE.BoxGeometry(0.16, 0.11, 4.6);
  [-10.5, -8.8, 8.8, 10.5].forEach((cx) => {
    const c = new THREE.Mesh(creaseGeo, whiteMat);
    c.position.set(cx, 0.06, 0);
    c.receiveShadow = true;
    root.add(c);
  });

  // Wide guidelines between popping crease (±8.8) and bowling crease (±10.5) at z = ±1.45
  const wideLineGeo = new THREE.BoxGeometry(1.76, 0.11, 0.14);
  [-9.65, 9.65].forEach((wx) => {
    [-1.45, 1.45].forEach((wz) => {
      const w = new THREE.Mesh(wideLineGeo, whiteMat);
      w.position.set(wx, 0.06, wz);
      w.receiveShadow = true;
      root.add(w);
    });
  });

  const leftBailMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const rightBailMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const leftStumps = createStumpSet(-10.5, oakMat, leftBailMat);
  const rightStumps = createStumpSet(10.5, oakMat, rightBailMat);
  root.add(leftStumps.group, rightStumps.group);

  // 3. WIDE, TALL FAN-ARMY AD BOARDS ALL AROUND THE 360° CIRCLE (leaving bays for Sight Screens & Dugouts)
  const adGeo = new THREE.BoxGeometry(6.6, 1.95, 0.42);
  const adCount = 32;
  const adRx = tier1Start - 1.05;
  const adRz = tier1Start - 1.05;
  const srhAngle = Math.PI * 1.28;
  const rcbAngle = Math.PI * 1.72;
  const angleDist = (a: number, b: number) =>
    Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

  for (let i = 0; i < adCount; i++) {
    let angle = (i / adCount) * Math.PI * 2;
    // Leave clean bays at both pitch ends (+X and -X) for Black Sight Screens AND for SRH/RCB Dugouts
    if (
      Math.abs(Math.sin(angle)) < 0.15 ||
      angleDist(angle, srhAngle) < 0.19 ||
      angleDist(angle, rcbAngle) < 0.15
    ) {
      continue;
    }
    // Offset the 4 boards adjacent to the sight-screen bays (i = 1, 15, 17, 31) for a ~1-block gap
    if (i === 1 || i === 17) angle += 0.03;
    else if (i === 15 || i === 31) angle -= 0.03;

    const ax = Math.cos(angle) * adRx;
    const az = -Math.sin(angle) * adRz;
    const nx = -Math.cos(angle) / adRx;
    const nz = Math.sin(angle) / adRz;

    const adMat = new THREE.MeshLambertMaterial({
      map: textures.ads[i % textures.ads.length],
    });
    const board = new THREE.Mesh(adGeo, adMat);
    board.position.set(ax, 1.0, az);
    board.lookAt(ax + nx, 1.0, az + nz);
    board.castShadow = true;
    board.receiveShadow = true;
    root.add(board);
  }

  // 3A. CRICKET SIGHT SCREENS ("BLACK SCREENS") AT BOTH ENDS OF THE PITCH (+X and -X)
  const sightScreenBlackMat = new THREE.MeshLambertMaterial({ color: 0x090b0f });
  const buildSightScreen = (xPos: number, facingSign: 1 | -1) => {
    const ss = new THREE.Group();
    ss.position.set(xPos, 0, 0);

    // Main matte-black screen panel (13 blocks wide in Z, 7.2 blocks tall)
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.2, 13.0), sightScreenBlackMat);
    panel.position.set(0, 3.6, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    ss.add(panel);

    // Dark charcoal outer frame (top, left, right)
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 13.4), charcoalMat);
    topFrame.position.set(0, 7.35, 0);
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, 0.4), charcoalMat);
    leftPost.position.set(0, 3.75, -6.65);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7.5, 0.4), charcoalMat);
    rightPost.position.set(0, 3.75, 6.65);
    ss.add(topFrame, leftPost, rightPost);

    // Rear steel support pillars (tucked underneath clothRamp)
    [-4.5, 0, 4.5].forEach((zOff) => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.35), steelMat);
      strut.position.set(-facingSign * 0.65, 0.5, zOff);
      ss.add(strut);
    });

    // Matte-black bay floor cover behind the boundary line (matching 13.4 screen width)
    const bayFloorCover = new THREE.Mesh(
      new THREE.BoxGeometry(4.25, 0.08, 13.4),
      sightScreenBlackMat
    );
    bayFloorCover.position.set(-facingSign * 1.875, 0.04, 0);
    bayFloorCover.receiveShadow = true;
    ss.add(bayFloorCover);

    // Slanted matte-black cloth ramp sloping upward above Tier 1 step tops
    const clothRamp = new THREE.Mesh(
      new THREE.BoxGeometry(9.84, 0.22, 13.4),
      sightScreenBlackMat
    );
    clothRamp.position.set(-facingSign * 4.325, 3.9, 0);
    clothRamp.rotation.z = -facingSign * Math.atan2(5.5, 8.15);
    clothRamp.castShadow = true;
    clothRamp.receiveShadow = true;
    ss.add(clothRamp);

    root.add(ss);
  };
  buildSightScreen(-(RX - 0.8), 1); // Behind striker's end (-X), facing +X
  buildSightScreen(RX - 0.8, -1); // Behind bowler's end (+X), facing -X

  // 3B. TWO TEAM DUGOUTS BEHIND THE BLUE BOUNDARY LINE (Left = SRH Batting Team, Right = Bowling Team)
  const makeDugoutSign = (label: string, bg: string, fg: string) => {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 32;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 128, 32);
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 3;
    ctx.strokeRect(1, 1, 126, 30);
    ctx.fillStyle = fg;
    ctx.font = 'bold 22px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(label, 64, 24);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const buildDugout = (
    x: number,
    z: number,
    width: number,
    seatColorHex: number,
    signLabel: string,
    signBg: string,
    signFg: string
  ) => {
    const dg = new THREE.Group();
    dg.position.set(x, 0, z);
    dg.lookAt(0, 0, 0);

    const base = new THREE.Mesh(new THREE.BoxGeometry(width, 0.25, 2.2), charcoalMat);
    base.position.set(0, 0.12, 0);
    base.receiveShadow = true;
    dg.add(base);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(width, 2.1, 0.25), darkGlassMat);
    backWall.position.set(0, 1.2, -0.95);
    dg.add(backWall);

    [-width / 2 + 0.15, width / 2 - 0.15].forEach((px) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.2, 0.25), steelMat);
      col.position.set(px, 1.2, 0.9);
      dg.add(col);
    });

    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.22, 2.4), charcoalMat);
    roof.position.set(0, 2.35, 0);
    roof.castShadow = true;
    dg.add(roof);

    // Front fascia sign (e.g. SRH)
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.65),
      new THREE.MeshBasicMaterial({ map: makeDugoutSign(signLabel, signBg, signFg) })
    );
    sign.position.set(0, 2.55, 1.22);
    dg.add(sign);

    const bench = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.6, 0.45, 0.65),
      new THREE.MeshLambertMaterial({ color: seatColorHex })
    );
    bench.position.set(0, 0.45, -0.35);
    dg.add(bench);

    root.add(dg);
    return dg;
  };

  // SRH Batting dugout (wider, holds more players + support staff) behind left boundary
  const dugoutR = tier1Start - 2.1;
  const battingDugout = buildDugout(
    Math.cos(srhAngle) * dugoutR,
    -Math.sin(srhAngle) * dugoutR,
    9.2,
    0xff5a00,
    "SRH",
    "#ff5a00",
    "#111827"
  );

  // Dedicated emissive materials for SRH dugout structure (roof, back wall, bench, pillars, SRH sign)
  const dugoutGlowMats: THREE.MeshLambertMaterial[] = [];
  battingDugout.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.material instanceof THREE.MeshLambertMaterial) {
      const glowMat = obj.material.clone();
      glowMat.emissive = new THREE.Color(0xff7a00);
      glowMat.emissiveIntensity = 0;
      obj.material = glowMat;
      dugoutGlowMats.push(glowMat);
    } else if (obj.material instanceof THREE.MeshBasicMaterial) {
      const glowMat = new THREE.MeshLambertMaterial({
        map: obj.material.map,
        color: obj.material.color.clone(),
        emissive: new THREE.Color(0xff7a00),
        emissiveMap: obj.material.map,
        emissiveIntensity: 0,
      });
      obj.material = glowMat;
      dugoutGlowMats.push(glowMat);
    }
  });

  const dugoutGlowLight = new THREE.PointLight(0xff7a00, 0, 20);
  dugoutGlowLight.position.set(0, 1.8, 0.4);
  battingDugout.add(dugoutGlowLight);

  // Interactive Orange Army Fan Stand Sector (East-South-East audience stand)
  const fanStand = new THREE.Group();
  const fanStandAngle = -Math.PI * 0.22;
  const fanStandR = tier1Start + 5.2;
  fanStand.position.set(
    Math.cos(fanStandAngle) * fanStandR,
    4.6,
    -Math.sin(fanStandAngle) * fanStandR
  );
  fanStand.lookAt(0, 4.6, 0);

  const fanHitboxMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const fanHitbox = new THREE.Mesh(new THREE.BoxGeometry(16, 10, 10), fanHitboxMat);
  fanStand.add(fanHitbox);

  const fanRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.3,
    side: THREE.DoubleSide,
  });
  const fanRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.4, 28), fanRingMat);
  fanRing.rotation.x = -Math.PI * 0.5;
  fanRing.position.set(0, -1.2, 3.6);
  fanStand.add(fanRing);

  const fanGlowLight = new THREE.PointLight(0xff8c00, 0, 28);
  fanGlowLight.position.set(0, 3.5, 2.5);
  fanStand.add(fanGlowLight);

  const fanCanvas = document.createElement("canvas");
  fanCanvas.width = 320;
  fanCanvas.height = 76;
  const fCtx = fanCanvas.getContext("2d");
  if (fCtx) {
    fCtx.fillStyle = "rgba(18, 24, 19, 0.94)";
    fCtx.fillRect(4, 4, 312, 68);
    fCtx.strokeStyle = "#facc15";
    fCtx.lineWidth = 4;
    fCtx.strokeRect(4, 4, 312, 68);
    fCtx.fillStyle = "#ff7a1a";
    fCtx.font = "bold 24px monospace";
    fCtx.textAlign = "center";
    fCtx.textBaseline = "middle";
    fCtx.fillText("★ ORANGE ARMY FANS", 160, 27);
    fCtx.fillStyle = "#fde68a";
    fCtx.font = "bold 16px monospace";
    fCtx.fillText("VOTE BEST MOMENTS", 160, 52);
  }
  const fanMarkerTex = new THREE.CanvasTexture(fanCanvas);
  const fanMarkerMat = new THREE.SpriteMaterial({ map: fanMarkerTex, transparent: true });
  const fanMarker = new THREE.Sprite(fanMarkerMat);
  fanMarker.position.set(0, 6.2, 0.5);
  fanMarker.scale.set(6.2, 1.5, 1);
  fanStand.add(fanMarker);
  root.add(fanStand);

  // Interactive SRH Dugout beacon ring (ground) + floating pixel "★ SRH" marker
  const beaconRingMat = new THREE.MeshBasicMaterial({
    color: 0xff7a1a,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(5.0, 5.48, 48),
    beaconRingMat
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.set(0, 0.06, 0);
  beaconRing.scale.set(1, 0.46, 1);
  battingDugout.add(beaconRing);

  const makeDugoutMarkerTexture = () => {
    const c = document.createElement("canvas");
    c.width = 160;
    c.height = 52;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 160, 52);

    // Pixelated pill background + orange/gold border
    ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
    ctx.fillRect(4, 4, 152, 44);
    ctx.strokeStyle = "#ff5a00";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 152, 44);
    ctx.strokeStyle = "#fbbf24";
    ctx.lineWidth = 2;
    ctx.strokeRect(8, 8, 144, 36);

    ctx.fillStyle = "#fde68a";
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("★ SRH", 80, 27);

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const dugoutMarker = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: makeDugoutMarkerTexture(),
      transparent: true,
      depthWrite: false,
    })
  );
  dugoutMarker.position.set(0, 4.15, 0);
  dugoutMarker.scale.set(3.4, 1.1, 1);
  battingDugout.add(dugoutMarker);
  // RCB Bowling dugout (smaller, fewer players + support staff) on concrete apron behind right boundary
  const bowlingDugout = buildDugout(
    Math.cos(rcbAngle) * dugoutR,
    -Math.sin(rcbAngle) * dugoutR,
    5.2,
    0xdc2626,
    "RCB",
    "#111827",
    "#ef4444"
  );
  // 4. 3-TIER UPPAL BOWL (Concrete steps, white fascia, glass hospitality boxes, orange/charcoal/black seats)
  const concreteStepBlocks: Array<[number, number, number]> = [];
  const fasciaBlocks: Array<[number, number, number]> = [];
  const steelTrussBlocks: Array<[number, number, number]> = [];
  const creamRoofBlocks: Array<[number, number, number]> = [];
  const beigeRoofBlocks: Array<[number, number, number]> = [];
  const railCoords: Array<{ x: number; y: number; z: number }> = [];

  interface SeatMeta {
    x: number;
    y: number;
    z: number;
    angle: number;
    color: number;
  }
  const seats: SeatMeta[] = [];

  interface FanMeta {
    x: number;
    y: number;
    z: number;
    angle: number;
    phase: number;
    tier: number;
    torsoColor: number;
    sleeveColor: number;
    skinColor: number;
    hasBlackHair: boolean;
    isVisiting: boolean;
  }
  const fans: FanMeta[] = [];

  interface FlagMeta {
    x: number;
    y: number;
    z: number;
    phase: number;
    kind: 0 | 1 | 2 | 3; // 0=eagle (40%), 1=ORANGE ARMY (40%), 2=FIRE ARMY (10%), 3=UPPAL ROAR (10%)
    wave: boolean;
  }
  const flags: FlagMeta[] = [];

  const boardAngleMin = (21.5 * Math.PI) / 180;
  const boardAngleMax = (32.5 * Math.PI) / 180;
  const boardCenterAngle = (boardAngleMin + boardAngleMax) / 2;

  const numSteps = 340;
  const blockGeo = new THREE.BoxGeometry(1.65, 1.0, 1.65);

  for (let s = 0; s < numSteps; s++) {
    const angle = (s / numSteps) * Math.PI * 2;
    const deg = (angle * 180) / Math.PI;
    const is3Tier = deg <= 42 || deg >= 318 || (deg >= 152 && deg <= 208);
    const is2Tier = (deg >= 46 && deg <= 148) || (deg >= 212 && deg <= 314);
    const inGap = !is3Tier && !is2Tier;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const inBoardBay = angle >= boardAngleMin && angle <= boardAngleMax;
    const inSightScreenBay = Math.abs(sinA) < 0.15;
    const isAisle = s % 28 === 0;

    // TIER 1 (Lower bowl: 6 rows)
    for (let row = 0; row < 6; row++) {
      const rx = tier1Start + row * 1.15;
      const rz = (rx / RX) * RZ;
      const px = cosA * rx;
      const pz = -sinA * rz;
      const py = 1.0 + row * 0.85;
      concreteStepBlocks.push([px, py, pz]);
      if (row === 0 || row === 5) concreteStepBlocks.push([px, py - 1, pz]);

      if (!isAisle && !inSightScreenBay && !inGap) {
        // Darker charcoal seat sections low in the bowl (ref-3)
        const isCharcoalSection =
          (angle > Math.PI * 0.12 && angle < Math.PI * 0.21) ||
          (angle > Math.PI * 0.72 && angle < Math.PI * 0.82);
        const seatColor = isCharcoalSection
          ? 0x27272a
          : SEAT_ORANGE[(s * 3 + row * 5) % SEAT_ORANGE.length];
        seats.push({ x: px, y: py + 0.55, z: pz, angle, color: seatColor });

        // Crowd ~92% full in lower tier
        const seed = (s * 31 + row * 17) % 100;
        if (seed < 92 && (!isMobile || s % 2 === 0)) {
          const jerseyRoll = (s * 13 + row * 7) % 100;
          let torsoColor = SEAT_ORANGE[(s + row) % SEAT_ORANGE.length];
          let sleeveColor = torsoColor;
          if (jerseyRoll < 22) {
            // (a) bright orange
            torsoColor = 0xff5a00;
            sleeveColor = 0xff5a00;
          } else if (jerseyRoll < 48) {
            // (b) deep orange with black sleeve
            torsoColor = 0xea580c;
            sleeveColor = 0x111827;
          } else if (jerseyRoll < 70) {
            // (c) burnt/amber orange with black trim
            torsoColor = 0xd97706;
            sleeveColor = 0x18181b;
          } else if (jerseyRoll < 85) {
            // (d) orange with white collar/sleeve
            torsoColor = 0xf97316;
            sleeveColor = 0xf8fafc;
          } else if (jerseyRoll < 95) {
            // 10% red visiting fans in small clusters
            torsoColor = 0xdc2626;
            sleeveColor = 0x111827;
          } else {
            // 5% white/black
            torsoColor = jerseyRoll % 2 === 0 ? 0xf8fafc : 0x18181b;
            sleeveColor = torsoColor;
          }

          fans.push({
            x: px,
            y: py + 0.78,
            z: pz,
            angle,
            phase: s * 0.2 + row * 0.7,
            tier: 0,
            torsoColor,
            sleeveColor,
            skinColor: SKIN_TONES[(s + row) % SKIN_TONES.length],
            hasBlackHair: (s + row) % 3 !== 0,
            isVisiting: torsoColor === 0xdc2626,
          });

          // Fan placards (40% eagle, 40% ORANGE ARMY, 10% FIRE ARMY, 10% UPPAL ROAR)
          if (!isMobile || s % 2 === 0) {
            if ((s * 7 + row * 11) % 13 === 0) {
              const roll = (s * 17 + row * 23) % 10;
              const kind: 0 | 1 | 2 | 3 =
                roll < 4 ? 0 : roll < 8 ? 1 : roll === 8 ? 2 : 3;
              flags.push({
                x: px,
                y: py + 1.9,
                z: pz,
                phase: s * 0.3 + row,
                kind,
                wave: (s + row) % 3 === 0,
              });
            }
          }
        }
      }
    }

    // Concourse Band with White Concrete Fascia + Metal Railing
    const concRx = tier1Start + 6.7;
    const concRz = (concRx / RX) * RZ;
    const cx = cosA * concRx;
    const cz = -sinA * concRz;
    const midRx = tier1Start + 6.8;
    const midRz = (midRx / RX) * RZ;
    const mx = cosA * midRx;
    const mz = -sinA * midRz;
    concreteStepBlocks.push([mx, 4.4, mz], [mx, 5.4, mz], [mx, 6.2, mz]);
    fasciaBlocks.push([cx, 6.9, cz]);
    if (s % 2 === 0) railCoords.push({ x: cx, y: 7.7, z: cz });

    // TIER 2 (Middle bowl: 4 rows, y = 7.2..9.8) — cut bay for Scoreboard, skip in quadrant gaps
    const tier2Start = tier1Start + 7.6;
    if (!inGap) {
      for (let row = 0; row < 4; row++) {
        const rx = tier2Start + row * 1.15;
        const rz = (rx / RX) * RZ;
        const px = cosA * rx;
        const pz = -sinA * rz;
        const py = 7.2 + row * 0.85;

        if (!inBoardBay) {
          concreteStepBlocks.push([px, py, pz]);
          if (!isAisle) {
            const seatColor = SEAT_ORANGE[(s * 5 + row * 3 + 1) % SEAT_ORANGE.length];
            seats.push({ x: px, y: py + 0.55, z: pz, angle, color: seatColor });

            const seed = (s * 23 + row * 19) % 100;
            if (seed < 88 && (!isMobile || s % 2 === 0)) {
              const jerseyRoll = (s * 11 + row * 5) % 100;
              const torsoColor =
                jerseyRoll < 85
                  ? SEAT_ORANGE[(s + row * 2) % SEAT_ORANGE.length]
                  : jerseyRoll < 95
                  ? 0xdc2626
                  : 0xf8fafc;
              const sleeveColor =
                jerseyRoll < 45 ? 0x111827 : jerseyRoll < 75 ? torsoColor : 0xf8fafc;

              fans.push({
                x: px,
                y: py + 0.78,
                z: pz,
                angle,
                phase: s * 0.18 + row * 0.6 + 1.5,
                tier: 1,
                torsoColor,
                sleeveColor,
                skinColor: SKIN_TONES[(s * 3 + row) % SKIN_TONES.length],
                hasBlackHair: (s + row) % 4 !== 0,
                isVisiting: torsoColor === 0xdc2626,
              });

              if (!isMobile && (s * 13 + row * 7) % 17 === 0) {
                const roll = (s * 19 + row * 11) % 10;
                const kind: 0 | 1 | 2 | 3 =
                  roll < 4 ? 0 : roll < 8 ? 1 : roll === 8 ? 2 : 3;
                flags.push({
                  x: px,
                  y: py + 1.9,
                  z: pz,
                  phase: s * 0.25 + row,
                  kind,
                  wave: (s + row) % 2 === 0,
                });
              }
            }
          }
        } else {
          // Solid concrete support & bay backing behind scoreboard (row === 3 only so zero blocks poke through face)
          if (row === 0) concreteStepBlocks.push([px, 5.6, pz]);
          if (row === 3) {
            concreteStepBlocks.push([px, py, pz], [px, py - 1.0, pz]);
          }
        }
      }

      // White Fascia + Metal Railing between Tier 2 & Tier 3
      const f2Rx = tier1Start + 12.4;
      const f2Rz = (f2Rx / RX) * RZ;
      const f2x = cosA * f2Rx;
      const f2z = -sinA * f2Rz;
      if (!inBoardBay) {
        fasciaBlocks.push([f2x, 10.6, f2z]);
        if (s % 2 === 0) railCoords.push({ x: f2x, y: 11.5, z: f2z });
      }
    }

    // TIER 3 (Upper bowl: 4 rows, y = 11.2..13.8 — North & South Pavilions ONLY)
    if (is3Tier) {
      for (let row = 0; row < 4; row++) {
        const rx = tier1Start + 13.8 + row * 1.15;
        const rz = (rx / RX) * RZ;
        const px = cosA * rx;
        const pz = -sinA * rz;
        const py = 11.2 + row * 0.85;
        concreteStepBlocks.push([px, py, pz]);

        if (!isAisle) {
          const isBlackSection = angle > Math.PI * 0.56 && angle < Math.PI * 0.68;
          const seatColor = isBlackSection
            ? 0x111827
            : SEAT_ORANGE[(s * 7 + row * 2) % SEAT_ORANGE.length];
          seats.push({ x: px, y: py + 0.55, z: pz, angle, color: seatColor });

          const seed = (s * 19 + row * 29) % 100;
          if (seed < 88 && (!isMobile || s % 2 === 0)) {
            const jerseyRoll = (s * 17 + row * 9) % 100;
            const torsoColor =
              jerseyRoll < 85
                ? SEAT_ORANGE[(s + row) % SEAT_ORANGE.length]
                : jerseyRoll < 95
                ? 0xdc2626
                : 0x18181b;
            fans.push({
              x: px,
              y: py + 0.78,
              z: pz,
              angle,
              phase: s * 0.16 + row * 0.8 + 3.0,
              tier: 2,
              torsoColor,
              sleeveColor: jerseyRoll % 3 === 0 ? 0x111827 : torsoColor,
              skinColor: SKIN_TONES[(s + row * 2) % SKIN_TONES.length],
              hasBlackHair: true,
              isVisiting: torsoColor === 0xdc2626,
            });
            if (!isMobile && (s * 11 + row * 13) % 17 === 0) {
              const roll = (s * 23 + row * 7) % 10;
              const kind: 0 | 1 | 2 | 3 =
                roll < 4 ? 0 : roll < 8 ? 1 : roll === 8 ? 2 : 3;
              flags.push({
                x: px,
                y: py + 1.9,
                z: pz,
                phase: s * 0.22 + row,
                kind,
                wave: (s + row) % 2 === 0,
              });
            }
          }
        }
      }
    }

    // Solid outer backwall per quadrant (3-tier N/S vs 2-tier E/W; skipped in gaps)
    if (!inGap) {
      const wallRx = is3Tier ? tier1Start + 18.6 : tier1Start + 13.2;
      const wallRz = (wallRx / RX) * RZ;
      const wx = cosA * wallRx;
      const wz = -sinA * wallRz;
      const maxWy = is3Tier ? 15 : 11;
      for (let wy = 1; wy <= maxWy; wy += 1) {
        concreteStepBlocks.push([wx, wy, wz]);
      }
    }

  }

  // Concrete End-Walls at the 8 Quadrant Edges so there are no hollow cut-outs
  const quadrantEdges = [42, 46, 148, 152, 208, 212, 314, 318];
  for (const edgeDeg of quadrantEdges) {
    const edgeAngle = (edgeDeg * Math.PI) / 180;
    const cosE = Math.cos(edgeAngle);
    const sinE = Math.sin(edgeAngle);
    const edge3Tier = edgeDeg === 42 || edgeDeg === 152 || edgeDeg === 208 || edgeDeg === 318;
    const rEnd = edge3Tier ? tier1Start + 18.6 : tier1Start + 13.2;
    const yCap = edge3Tier ? 15 : 11;
    for (let r = tier1Start + 7.6; r <= rEnd; r += 1.1) {
      const rz = (r / RX) * RZ;
      const ex = cosE * r;
      const ez = -sinE * rz;
      const rawTop =
        r <= tier1Start + 12.4
          ? 7.2 + ((r - (tier1Start + 7.6)) / 1.15) * 0.85
          : 11.2 + ((r - (tier1Start + 13.8)) / 1.15) * 0.85;
      const yTop = Math.min(yCap, rawTop);
      for (let y = 6.2; y <= Math.ceil(yTop); y += 1.0) {
        concreteStepBlocks.push([ex, y, ez]);
      }
    }
  }

  // 4 SEPARATE CREAM & BEIGE SCALLOPED TENSILE FABRIC CANOPY SHEDS (3-tier N/S higher, 2-tier E/W lower)
  const CANOPY_SHEDS = [
    { minDeg: -42, maxDeg: 42, is3Tier: true, shedSteps: 108 },
    { minDeg: 46, maxDeg: 148, is3Tier: false, shedSteps: 126 },
    { minDeg: 152, maxDeg: 208, is3Tier: true, shedSteps: 72 },
    { minDeg: 212, maxDeg: 314, is3Tier: false, shedSteps: 126 },
  ];

  for (const shed of CANOPY_SHEDS) {
    const outerRx = shed.is3Tier ? tier1Start + 19.6 : tier1Start + 14.2;
    const innerRx = shed.is3Tier ? tier1Start + 7.2 : tier1Start + 5.2;
    const radialSteps = shed.is3Tier ? 14 : 10;

    for (let cs = 0; cs <= shed.shedSteps; cs++) {
      const angle = ((shed.minDeg + (cs / shed.shedSteps) * (shed.maxDeg - shed.minDeg)) * Math.PI) / 180;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const scallop = Math.abs(Math.sin((cs / 18) * Math.PI));
      const archY = shed.is3Tier ? 18.2 + scallop * 1.6 : 13.6 + scallop * 1.4;

      if (cs % 18 === 0) {
        const postStartY = shed.is3Tier ? 14.5 : 10.5;
        const postEndY = shed.is3Tier ? 18.5 : 14.0;
        for (let cy = postStartY; cy < postEndY; cy += 0.9) {
          steelTrussBlocks.push([cosA * outerRx, cy, -sinA * ((outerRx / RX) * RZ)]);
        }
        for (let t = 0; t <= 12; t++) {
          const tr = outerRx - (t / 12) * (outerRx - innerRx);
          steelTrussBlocks.push([cosA * tr, archY + 0.35, -sinA * ((tr / RX) * RZ)]);
        }
      }

      for (let c = 0; c < radialSteps; c++) {
        const cr = outerRx - (c / (radialSteps - 1)) * (outerRx - innerRx);
        const cxp = cosA * cr;
        const czp = -sinA * ((cr / RX) * RZ);
        if ((cs + c) % 2 === 0) creamRoofBlocks.push([cxp, archY, czp]);
        else beigeRoofBlocks.push([cxp, archY, czp]);
      }
    }
  }

  root.add(makeInstanced(blockGeo, concreteDarkMat, concreteStepBlocks, true, true));
  root.add(makeInstanced(new THREE.BoxGeometry(1.65, 0.9, 1.65), concreteLightMat, fasciaBlocks));
  root.add(makeInstanced(new THREE.BoxGeometry(0.55, 0.95, 0.55), steelMat, steelTrussBlocks));
  root.add(makeInstanced(new THREE.BoxGeometry(1.5, 0.55, 1.5), creamCanopyMat, creamRoofBlocks, true, true));
  root.add(makeInstanced(new THREE.BoxGeometry(1.5, 0.55, 1.5), beigeCanopyMat, beigeRoofBlocks, true, true));

  // White/light-grey metal railings
  const barGeo = new THREE.PlaneGeometry(1.5, 0.9);
  const barMesh = new THREE.InstancedMesh(barGeo, metalRailingMat, railCoords.length);
  const barDummy = new THREE.Object3D();
  railCoords.forEach((b, i) => {
    barDummy.position.set(b.x, b.y, b.z);
    barDummy.lookAt(0, b.y, 0);
    barDummy.updateMatrix();
    barMesh.setMatrixAt(i, barDummy.matrix);
  });
  barMesh.instanceMatrix.needsUpdate = true;
  root.add(barMesh);

  // Orange fascia banners hung along Tier 1 & Tier 2 concrete fascia
  const bannerGeo = new THREE.BoxGeometry(5.6, 0.85, 0.25);
  [0.14, 0.44, 0.62, 0.92].forEach((frac, idx) => {
    const ba = Math.PI * frac;
    const br = tier1Start + 6.15;
    const bx = Math.cos(ba) * br;
    const bz = -Math.sin(ba) * ((br / RX) * RZ);
    const bMat = new THREE.MeshLambertMaterial({
      map: textures.banners[idx % textures.banners.length],
    });
    const banner = new THREE.Mesh(bannerGeo, bMat);
    banner.position.set(bx, 6.9, bz);
    banner.lookAt(0, 6.9, 0);
    root.add(banner);
  });

  // Instanced Orange/Charcoal/Black Seats (Seat + Backrest)
  const seatBaseMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 0.22, 0.65),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    seats.length
  );
  const seatBackMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.7, 0.55, 0.16),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    seats.length
  );
  const sDummy = new THREE.Object3D();
  const sCol = new THREE.Color();
  seats.forEach((st, i) => {
    sDummy.position.set(st.x, st.y, st.z);
    sDummy.lookAt(0, st.y, 0);
    sDummy.updateMatrix();
    seatBaseMesh.setMatrixAt(i, sDummy.matrix);

    const backOffX = Math.cos(st.angle) * 0.25;
    const backOffZ = -Math.sin(st.angle) * 0.25;
    sDummy.position.set(st.x + backOffX, st.y + 0.32, st.z + backOffZ);
    sDummy.lookAt(0, st.y + 0.32, 0);
    sDummy.updateMatrix();
    seatBackMesh.setMatrixAt(i, sDummy.matrix);

    sCol.setHex(st.color);
    seatBaseMesh.setColorAt(i, sCol);
    seatBackMesh.setColorAt(i, sCol);
  });
  if (seatBaseMesh.instanceColor) seatBaseMesh.instanceColor.needsUpdate = true;
  if (seatBackMesh.instanceColor) seatBackMesh.instanceColor.needsUpdate = true;
  root.add(seatBaseMesh, seatBackMesh);

  // Instanced Orange Army Crowd
  const crowdCount = fans.length;
  const crowdBodyMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.56, 0.72, 0.4),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    crowdCount
  );
  const crowdHeadMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.46, 0.46, 0.46),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    crowdCount
  );
  const crowdArmLMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.2, 0.56, 0.2),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    crowdCount
  );
  const crowdArmRMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.2, 0.56, 0.2),
    new THREE.MeshLambertMaterial({ color: 0xffffff }),
    crowdCount
  );

  const fCol = new THREE.Color();
  fans.forEach((f, i) => {
    fCol.setHex(f.torsoColor);
    crowdBodyMesh.setColorAt(i, fCol);
    fCol.setHex(f.sleeveColor);
    crowdArmLMesh.setColorAt(i, fCol);
    crowdArmRMesh.setColorAt(i, fCol);
    fCol.setHex(f.hasBlackHair ? 0x1e1b18 : f.skinColor);
    crowdHeadMesh.setColorAt(i, fCol);
  });
  if (crowdBodyMesh.instanceColor) crowdBodyMesh.instanceColor.needsUpdate = true;
  if (crowdHeadMesh.instanceColor) crowdHeadMesh.instanceColor.needsUpdate = true;
  if (crowdArmLMesh.instanceColor) crowdArmLMesh.instanceColor.needsUpdate = true;
  if (crowdArmRMesh.instanceColor) crowdArmRMesh.instanceColor.needsUpdate = true;
  root.add(crowdBodyMesh, crowdHeadMesh, crowdArmLMesh, crowdArmRMesh);

  // Instanced Fan Placards (4 draw calls: eagle, ORANGE ARMY, FIRE ARMY, UPPAL ROAR)
  const placardGroups: Array<{ mesh: THREE.InstancedMesh; items: FlagMeta[] }> = [0, 1, 2, 3].map(
    (k) => {
      const items = flags.filter((f) => f.kind === k);
      const mesh = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.55, 1.15, 0.08),
        new THREE.MeshLambertMaterial({ map: textures.placards[k] }),
        Math.max(1, items.length)
      );
      root.add(mesh);
      return { mesh, items };
    }
  );

  // 5. SCOREBOARD BUILT FLUSH IN FRONT OF TIER 2 BACKING WALL (Dark Charcoal + Orange Accents)
  const boardR = tier1Start + 9.2;
  const boardX = Math.cos(boardCenterAngle) * boardR;
  const boardZ = -Math.sin(boardCenterAngle) * ((boardR / RX) * RZ);
  const boardGroup = new THREE.Group();
  boardGroup.position.set(boardX, 10.6, boardZ);
  boardGroup.lookAt(0, 10.6, 0);

  [-5.2, 5.2].forEach((px) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.0, 0.9), charcoalMat);
    post.position.set(px, -4.4, 0);
    boardGroup.add(post);
  });

  // Solid recessed backing wall right behind scoreboard so zero sky peeks around its edges
  const boardBackWall = new THREE.Mesh(new THREE.BoxGeometry(12.0, 8.6, 1.4), concreteDarkMat);
  boardBackWall.position.set(0, -0.2, -1.8);
  boardGroup.add(boardBackWall);

  const boardBody = new THREE.Mesh(new THREE.BoxGeometry(11.6, 6.8, 2.2), charcoalMat);
  boardBody.castShadow = true;
  boardBody.receiveShadow = true;
  boardGroup.add(boardBody);

  // Orange accent trim on scoreboard roof & edges
  const roofPlank = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.75, 2.8), orangeAccentMat);
  roofPlank.position.set(0, 3.7, 0);
  boardGroup.add(roofPlank);

  const gable = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 2.4), charcoalMat);
  gable.position.set(0, 4.55, 0);
  boardGroup.add(gable);

  const clockFace = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 1.5, 0.25),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  clockFace.position.set(0, 4.55, 1.25);
  boardGroup.add(clockFace);

  const minuteHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.55, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x0f172a })
  );
  minuteHand.position.set(0, 4.55, 1.42);
  boardGroup.add(minuteHand);

  const hourHand = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.36, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xff5a00 })
  );
  hourHand.position.set(0, 4.55, 1.44);
  boardGroup.add(hourHand);

  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.0, 0.18), whiteMat);
  pole.position.set(0, 5.95, 0.15);
  boardGroup.add(pole);
  const flagGroup = new THREE.Group();
  flagGroup.position.set(0.05, 6.3, 0.15);
  const srhFlagMat = new THREE.MeshLambertMaterial({
    map: textures.srhFlagTex,
    emissiveMap: textures.srhFlagTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.12,
  });
  const flagOrange = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.1, 0.14), srhFlagMat);
  flagOrange.position.set(1.6, 0, 0);
  flagGroup.add(flagOrange);
  boardGroup.add(flagGroup);

  const boardGlow = new THREE.PointLight(0xfef08a, 0, 20);
  boardGlow.position.set(0, 0, 3.5);
  boardGroup.add(boardGlow);

  const sbCanvas = document.createElement("canvas");
  sbCanvas.width = 512;
  sbCanvas.height = 256;
  const sbCtx = sbCanvas.getContext("2d")!;
  const sbTex = new THREE.CanvasTexture(sbCanvas);
  sbTex.magFilter = THREE.NearestFilter;
  sbTex.minFilter = THREE.NearestFilter;
  sbTex.colorSpace = THREE.SRGBColorSpace;

  const sbFace = new THREE.Mesh(
    new THREE.PlaneGeometry(10.6, 5.9),
    new THREE.MeshBasicMaterial({ map: sbTex })
  );
  sbFace.position.set(0, -0.05, 1.15);
  boardGroup.add(sbFace);
  root.add(boardGroup);

  const BANNER_STYLES: Record<
    ScoreboardEventBanner,
    { bg: string; accent: string; text: string; sub: string; glowHex: number }
  > = {
    SIX: {
      bg: "#1e1b4b",
      accent: "#fbbf24",
      text: "#fef08a",
      sub: "MAXIMUM!",
      glowHex: 0xfbbf24,
    },
    FOUR: {
      bg: "#0c192c",
      accent: "#38bdf8",
      text: "#e0f2fe",
      sub: "BOUNDARY!",
      glowHex: 0x38bdf8,
    },
    OUT: {
      bg: "#2a0808",
      accent: "#ef4444",
      text: "#fecaca",
      sub: "WICKET!",
      glowHex: 0xef4444,
    },
    WIDE: {
      bg: "#261a04",
      accent: "#f59e0b",
      text: "#fef3c7",
      sub: "EXTRA RUN",
      glowHex: 0xf59e0b,
    },
    "NOT OUT": {
      bg: "#052e16",
      accent: "#22c55e",
      text: "#dcfce7",
      sub: "DRS DECISION",
      glowHex: 0x22c55e,
    },
    REVIEW: {
      bg: "#2e1065",
      accent: "#c084fc",
      text: "#f3e8ff",
      sub: "PLAYER REVIEW",
      glowHex: 0xc084fc,
    },
  };

  let bannerTimer: ReturnType<typeof setTimeout> | null = null;
  let lastScoreState: Omit<ScoreboardState, "eventBanner"> = {
    total: 181,
    wickets: 5,
    overs: "15.4",
    predicted: null,
  };

  const renderNormalScoreboard = (state: Omit<ScoreboardState, "eventBanner">) => {
    sbCtx.shadowBlur = 0;
    sbCtx.fillStyle = "#11161b";
    sbCtx.fillRect(0, 0, 512, 256);

    sbCtx.fillStyle = "#f4edd8";
    sbCtx.font = 'bold 26px "JetBrains Mono", monospace';
    sbCtx.textAlign = "center";
    sbCtx.fillText("TOTAL", 96, 48);
    sbCtx.fillText("FOR", 240, 48);
    sbCtx.fillText("OVERS", 400, 48);

    const drawRecess = (x: number, y: number, w: number, h: number, val: string, orange = false) => {
      sbCtx.fillStyle = "#080b0e";
      sbCtx.fillRect(x, y, w, h);
      sbCtx.strokeStyle = orange ? "#ff5a00" : "#374151";
      sbCtx.lineWidth = 3;
      sbCtx.strokeRect(x, y, w, h);
      sbCtx.fillStyle = orange ? "#fb923c" : "#f4edd8";
      sbCtx.font = 'bold 46px "JetBrains Mono", monospace';
      sbCtx.textAlign = "center";
      sbCtx.fillText(val, x + w / 2, y + h - 16);
    };

    drawRecess(30, 64, 132, 66, String(state.total));
    drawRecess(186, 64, 108, 66, String(state.wickets));
    drawRecess(320, 64, 162, 66, state.overs);

    if (state.superOverBalls) {
      sbCtx.fillStyle = "#fb923c";
      sbCtx.font = 'bold 24px "JetBrains Mono", monospace';
      sbCtx.textAlign = "left";
      sbCtx.fillText("SUPER OVER", 26, 200);

      for (let i = 0; i < 6; i++) {
        const res = state.superOverBalls[i];
        const cx = 228 + i * 44;
        const cy = 191;
        const r = 17;

        sbCtx.beginPath();
        sbCtx.arc(cx, cy, r, 0, Math.PI * 2);
        if (!res) {
          sbCtx.fillStyle = "#080b0e";
          sbCtx.fill();
          sbCtx.strokeStyle = "#4b5563";
          sbCtx.lineWidth = 2.5;
          sbCtx.stroke();
        } else {
          sbCtx.fillStyle =
            res === "W"
              ? "#dc2626"
              : res === "6"
                ? "#f26522"
                : res === "4"
                  ? "#facc15"
                  : res === "0" || res === "•"
                    ? "#374151"
                    : "#f4edd8";
          sbCtx.fill();
          sbCtx.strokeStyle = res === "6" ? "#fdba74" : "#f4edd8";
          sbCtx.lineWidth = 2;
          sbCtx.stroke();

          sbCtx.fillStyle = res === "4" || (res !== "W" && res !== "6" && res !== "0" && res !== "•")
            ? "#11161b"
            : "#ffffff";
          sbCtx.font = 'bold 20px "JetBrains Mono", monospace';
          sbCtx.textAlign = "center";
          sbCtx.fillText(res === "0" ? "•" : res, cx, cy + 7);
        }
      }
    } else {
      sbCtx.fillStyle = "#fb923c";
      sbCtx.font = 'bold 28px "JetBrains Mono", monospace';
      sbCtx.textAlign = "left";
      sbCtx.fillText("PREDICTED", 40, 202);

      drawRecess(
        276,
        154,
        206,
        72,
        state.predicted !== null ? String(state.predicted) : "---",
        true
      );
    }

    boardGlow.intensity = 0;
    sbTex.needsUpdate = true;
  };

  const renderEventBanner = (
    banner: ScoreboardEventBanner,
    state: Omit<ScoreboardState, "eventBanner">
  ) => {
    const style = BANNER_STYLES[banner];
    sbCtx.fillStyle = style.bg;
    sbCtx.fillRect(0, 0, 512, 256);

    sbCtx.strokeStyle = style.accent;
    sbCtx.lineWidth = 8;
    sbCtx.strokeRect(8, 8, 496, 240);

    sbCtx.lineWidth = 2;
    sbCtx.strokeRect(20, 20, 472, 216);

    sbCtx.fillStyle = style.accent;
    sbCtx.font = 'bold 22px "JetBrains Mono", monospace';
    sbCtx.textAlign = "center";
    sbCtx.fillText(style.sub, 256, 56);

    sbCtx.save();
    sbCtx.shadowColor = style.accent;
    sbCtx.shadowBlur = 22;
    sbCtx.fillStyle = style.text;
    sbCtx.font =
      banner === "NOT OUT"
        ? 'bold 78px "JetBrains Mono", monospace'
        : 'bold 92px "JetBrains Mono", monospace';
    sbCtx.textAlign = "center";
    sbCtx.fillText(banner, 256, 164);
    sbCtx.restore();

    sbCtx.fillStyle = "#f4edd8";
    sbCtx.font = 'bold 22px "JetBrains Mono", monospace';
    sbCtx.textAlign = "center";
    sbCtx.fillText(`${state.total}/${state.wickets}  (${state.overs} OV)`, 256, 218);

    boardGlow.color.setHex(style.glowHex);
    boardGlow.intensity = 2.4;
    sbTex.needsUpdate = true;
  };

  const updateScoreboard = (state: ScoreboardState) => {
    lastScoreState = {
      total: state.total,
      wickets: state.wickets,
      overs: state.overs,
      predicted: state.predicted,
      superOverBalls: state.superOverBalls,
    };

    if (bannerTimer !== null) {
      clearTimeout(bannerTimer);
      bannerTimer = null;
    }

    if (state.eventBanner) {
      renderEventBanner(state.eventBanner, lastScoreState);
      bannerTimer = setTimeout(() => {
        bannerTimer = null;
        renderNormalScoreboard(lastScoreState);
      }, 2000);
    } else {
      renderNormalScoreboard(lastScoreState);
    }
  };

  // 6. 4 THIN GREY STEEL LATTICE FLOODLIGHT TOWERS (4 corners of the circular bowl for R = 48)
  const towerPositions: Array<[number, number]> = [
    [-53, -33],
    [53, -33],
    [-53, 33],
    [53, 33],
  ];
  const floodSpots: THREE.SpotLight[] = [];
  const lightCones: THREE.Mesh[] = [];

  towerPositions.forEach(([tx, tz]) => {
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);

    // Thin steel lattice mast
    const mast = new THREE.Mesh(new THREE.BoxGeometry(1.1, 24, 1.1), steelLatticeMat);
    mast.position.set(0, 12, 0);
    tower.add(mast);

    const head = new THREE.Group();
    head.position.set(0, 25.5, 0);
    head.lookAt(0, 2, 0);

    const backing = new THREE.Mesh(new THREE.BoxGeometry(6.4, 4.2, 0.5), steelMat);
    head.add(backing);

    for (let gx = -2; gx <= 2; gx++) {
      for (let gy = -1; gy <= 1; gy++) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 0.35), lampMat);
        lamp.position.set(gx * 1.15, gy * 1.15, 0.32);
        head.add(lamp);
      }
    }
    tower.add(head);

    const spot = new THREE.SpotLight(0xffffff, 0, 160, Math.PI * 0.34, 0.45, 1.0);
    spot.position.set(tx, 25.5, tz);
    spot.target.position.set(0, 0, 0);
    root.add(spot, spot.target);
    floodSpots.push(spot);

    const coneGeo = new THREE.ConeGeometry(18, 36, 4, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.position.set(tx * 0.65, 14, tz * 0.65);
    cone.lookAt(0, 0, 0);
    cone.rotateX(Math.PI / 2);
    root.add(cone);
    lightCones.push(cone);

    root.add(tower);
  });

  // Warm orange canopy uplights for Night mode (ref-2 & ref-3)
  const canopyUplights: THREE.PointLight[] = [];
  if (!isMobile) {
    [0.12, 0.37, 0.62, 0.87, 1.12, 1.37, 1.62, 1.87].forEach((frac) => {
      const a = Math.PI * frac;
      const pl = new THREE.PointLight(0xff5a00, 0, 38);
      pl.position.set(
        Math.cos(a) * (tier1Start + 14.6),
        14.8,
        -Math.sin(a) * (tier1Start + 14.6)
      );
      root.add(pl);
      canopyUplights.push(pl);
    });
  }

  // 7. BRIGHT BLOCKY WHITE CLOUDS & BIRDS
  const cloudTopMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const cloudSideMat = new THREE.MeshBasicMaterial({ color: 0xe6f0ff });
  const cloudBottomMat = new THREE.MeshBasicMaterial({ color: 0xcbdcf5 });
  const cloudMats = [cloudSideMat, cloudSideMat, cloudTopMat, cloudBottomMat, cloudSideMat, cloudSideMat];

  const clouds: THREE.Group[] = [];
  [
    { x: -46, y: 31, z: -40, w: 12, d: 6 },
    { x: -18, y: 34, z: -48, w: 14, d: 7 },
    { x: 14, y: 32, z: -42, w: 13, d: 6 },
    { x: 42, y: 30, z: -36, w: 11, d: 5 },
    { x: -32, y: 29, z: -22, w: 10, d: 5 },
    { x: 26, y: 33, z: -24, w: 11, d: 5 },
  ].forEach((cfg) => {
    const cg = new THREE.Group();
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w, 1.5, cfg.d), cloudMats);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(cfg.w * 0.6, 1.3, cfg.d * 0.8), cloudMats);
    b2.position.set(1.5, 1.2, 0);
    cg.add(b1, b2);
    cg.position.set(cfg.x, cfg.y, cfg.z);
    root.add(cg);
    clouds.push(cg);
  });

  const birds: THREE.Group[] = [];
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  for (let i = 0; i < 4; i++) {
    const bg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.2, 0.6), birdMat);
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.3), birdMat);
    wL.position.set(-0.45, 0.1, 0);
    const wR = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.1, 0.3), birdMat);
    wR.position.set(0.45, 0.1, 0);
    bg.add(body, wL, wR);
    bg.position.set(-50 + i * 26, 26 + (i % 2) * 3, -32 - i * 4);
    root.add(bg);
    birds.push(bg);
  }

  // Day Sky Dome: natural blue sky everywhere, with warm sunset orange glow localized in the West
  const sunsetCanvas = document.createElement("canvas");
  sunsetCanvas.width = 512;
  sunsetCanvas.height = 128;
  const sCtx = sunsetCanvas.getContext("2d")!;
  const sGrad = sCtx.createLinearGradient(0, 0, 0, 128);
  sGrad.addColorStop(0.0, "#1d4ed8");
  sGrad.addColorStop(0.25, "#3b82f6");
  sGrad.addColorStop(0.38, "#60a5fa");
  sGrad.addColorStop(0.45, "#93c5fd");
  sGrad.addColorStop(0.49, "#dbeafe");
  sGrad.addColorStop(0.5, "#fde68a");
  sGrad.addColorStop(1.0, "#fed7aa");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 512, 128);

  // Directional sunset orange glow centered at u=0.5 (x=256) so it never crosses the 0/512 UV seam, rotated to West
  const westGlow = sCtx.createRadialGradient(256, 63, 6, 256, 63, 130);
  westGlow.addColorStop(0.0, "rgba(249, 115, 22, 0.92)");
  westGlow.addColorStop(0.38, "rgba(251, 146, 60, 0.58)");
  westGlow.addColorStop(0.75, "rgba(253, 186, 116, 0.22)");
  westGlow.addColorStop(1.0, "rgba(255, 237, 213, 0)");
  sCtx.fillStyle = westGlow;
  sCtx.fillRect(0, 0, 512, 128);
  const sunsetTex = new THREE.CanvasTexture(sunsetCanvas);
  sunsetTex.colorSpace = THREE.SRGBColorSpace;
  const sunsetDome = new THREE.Mesh(
    new THREE.SphereGeometry(180, 24, 16),
    new THREE.MeshBasicMaterial({ map: sunsetTex, side: THREE.BackSide, fog: false })
  );
  sunsetDome.rotation.y = Math.PI * 0.75;
  sunsetDome.visible = true;
  root.add(sunsetDome);

  // 360-degree Starfield Dome (Night)
  const starGeo = new THREE.BufferGeometry();
  const starVerts: number[] = [];
  for (let i = 0; i < 650; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = 0.08 + Math.random() * 0.42 * Math.PI;
    const rad = 105 + Math.random() * 35;
    starVerts.push(
      Math.cos(theta) * Math.cos(phi) * rad,
      14 + Math.sin(phi) * rad,
      Math.sin(theta) * Math.cos(phi) * rad
    );
  }
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starVerts, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xfef9c3, size: 0.75, sizeAttenuation: true })
  );
  root.add(stars);

  // Crowd & Flags Animation
  const dummy = new THREE.Object3D();
  const updateCrowd = (time: number, excitement: number, wicketCelebrate = false) => {
    const waveAngle = ((time * 0.45) % (Math.PI * 1.4)) - 0.15 * Math.PI;
    for (let i = 0; i < crowdCount; i++) {
      const f = fans[i];
      let bob = 0;
      let armLift = 0;

      if (wicketCelebrate) {
        if (f.isVisiting) {
          // Visiting RCB (red-shirt) fans jump & cheer wildly when a wicket falls!
          bob = Math.abs(Math.sin(time * 12 + f.phase)) * 1.05;
          armLift = 0.65 + Math.sin(time * 14 + f.phase) * 0.25;
        }
      } else {
        const waveHit = Math.abs(f.angle - waveAngle) < 0.14 ? Math.sin(time * 8 + f.phase) * 0.28 : 0;
        const clusterJump =
          excitement > 0.2
            ? Math.abs(Math.sin(time * 9 + f.phase)) * excitement * 0.85
            : Math.sin(time * 1.6 + Math.floor(f.phase)) > 0.9
            ? 0.26
            : 0;
        bob = Math.max(0, waveHit) + clusterJump;
        armLift =
          excitement > 0.2 || clusterJump > 0.15
            ? 0.52 + Math.sin(time * 11 + f.phase) * 0.22
            : 0;
      }

      dummy.position.set(f.x, f.y + bob, f.z);
      dummy.rotation.set(0, f.angle + Math.PI * 0.5, 0);
      dummy.updateMatrix();
      crowdBodyMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(f.x, f.y + 0.62 + bob, f.z);
      dummy.updateMatrix();
      crowdHeadMesh.setMatrixAt(i, dummy.matrix);

      const cosR = Math.cos(f.angle + Math.PI * 0.5);
      const sinR = Math.sin(f.angle + Math.PI * 0.5);
      dummy.position.set(f.x + cosR * 0.4, f.y + 0.04 + bob + armLift, f.z - sinR * 0.4);
      dummy.updateMatrix();
      crowdArmLMesh.setMatrixAt(i, dummy.matrix);

      dummy.position.set(f.x - cosR * 0.4, f.y + 0.04 + bob + armLift, f.z + sinR * 0.4);
      dummy.updateMatrix();
      crowdArmRMesh.setMatrixAt(i, dummy.matrix);
    }

    crowdBodyMesh.instanceMatrix.needsUpdate = true;
    crowdHeadMesh.instanceMatrix.needsUpdate = true;
    crowdArmLMesh.instanceMatrix.needsUpdate = true;
    crowdArmRMesh.instanceMatrix.needsUpdate = true;

    // Fan Placards facing the pitch squarely, a few waving
    const flagBoost = excitement > 0.2 ? 1.8 : 1.0;
    placardGroups.forEach(({ mesh, items }) => {
      items.forEach((fl, i) => {
        const waveY = fl.wave || excitement > 0.2 ? Math.sin(time * 4.5 * flagBoost + fl.phase) * 0.22 : 0;
        const tiltZ = fl.wave || excitement > 0.2 ? Math.sin(time * 5 * flagBoost + fl.phase) * 0.14 : 0;
        dummy.position.set(fl.x, fl.y + waveY, fl.z);
        dummy.lookAt(0, fl.y + waveY, 0);
        dummy.rotateZ(tiltZ);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  };

  const updateAtmosphere = (time: number, skyMode: SkyMode | boolean) => {
    const isNight = typeof skyMode === "boolean" ? skyMode : skyMode === "night";

    flagGroup.rotation.y = Math.sin(time * 4.5) * 0.22;
    srhFlagMat.emissiveIntensity = isNight ? 0.6 : 0.18;
    minuteHand.rotation.z = -time * 0.6;
    hourHand.rotation.z = -time * 0.08;
    stars.visible = isNight;
    sunsetDome.visible = !isNight;
    boardGlow.intensity = isNight ? 3.8 : 0.8;

    // Warm sunlit clouds against the blue-to-orange Day sky
    cloudTopMat.color.setHex(0xfff7ed);
    cloudSideMat.color.setHex(0xffedd5);
    cloudBottomMat.color.setHex(0xfdba74);

    clouds.forEach((c, idx) => {
      c.visible = !isNight;
      c.position.x = -65 + ((c.position.x + 65 + 0.01 + idx * 0.001) % 130);
    });

    birds.forEach((b, idx) => {
      b.visible = !isNight;
      b.position.x = -60 + ((b.position.x + 60 + 0.06 + idx * 0.01) % 120);
      const flap = Math.sin(time * 10 + idx) * 0.35;
      b.children[1].rotation.z = flap;
      b.children[2].rotation.z = -flap;
    });

    floodSpots.forEach((s) => {
      s.intensity = isNight ? 210 : 65;
    });
    lightCones.forEach((cone) => {
      (cone.material as THREE.MeshBasicMaterial).opacity = isNight ? 0.075 : 0.02;
    });
    canopyUplights.forEach((pl) => {
      pl.intensity = isNight ? 60 : 14;
    });
    creamCanopyMat.emissiveIntensity = isNight ? 0.36 : 0.08;
    beigeCanopyMat.emissiveIntensity = isNight ? 0.32 : 0.06;
  };

  const updateDugoutBeacon = (time: number, hovered: boolean) => {
    const pulse = 0.5 + 0.5 * Math.sin(time * (hovered ? 5.2 : 2.6));
    beaconRingMat.opacity = hovered ? 0.72 + pulse * 0.24 : 0.28 + pulse * 0.2;
    beaconRingMat.color.setHex(hovered ? 0xfacc15 : 0xff6b1a);
    const ringScale = hovered ? 1.25 + pulse * 0.06 : 1.0 + pulse * 0.03;
    beaconRing.scale.set(ringScale, ringScale * 0.46, 1);

    dugoutMarker.position.y = (hovered ? 5.1 : 4.15) + Math.sin(time * 2.4) * 0.16;
    const markerScale = hovered ? 1.65 : 1.0;
    dugoutMarker.scale.set(3.4 * markerScale, 1.1 * markerScale, 1);

    const glowIntensity = hovered ? 0.55 + pulse * 0.35 : 0;
    dugoutGlowMats.forEach((mat) => {
      mat.emissiveIntensity = glowIntensity;
    });
    dugoutGlowLight.intensity = hovered ? 18 + pulse * 10 : 0;
  };

  const updateFanStandBeacon = (time: number, hovered: boolean) => {
    const pulse = 0.5 + 0.5 * Math.sin(time * (hovered ? 5.2 : 2.5));
    fanRingMat.opacity = hovered ? 0.78 + pulse * 0.2 : 0.22 + pulse * 0.16;
    fanRingMat.color.setHex(hovered ? 0xfacc15 : 0xff7a1a);
    const ringScale = hovered ? 1.25 + pulse * 0.08 : 1.0 + pulse * 0.04;
    fanRing.scale.set(ringScale, ringScale, 1);

    fanMarker.position.y = (hovered ? 7.2 : 6.0) + Math.sin(time * 2.3) * 0.22;
    const markerScale = hovered ? 1.35 : 1.0;
    fanMarker.scale.set(6.2 * markerScale, 1.5 * markerScale, 1);
    fanGlowLight.intensity = hovered ? 26 + pulse * 12 : 0;
  };

  let stumpsScattered = false;

  const resetStumps = () => {
    stumpsScattered = false;
    [leftBailMat, rightBailMat].forEach((m) => {
      m.color.setHex(0xf8fafc);
      m.emissive.setHex(0x000000);
      m.emissiveIntensity = 0;
    });
    [leftStumps, rightStumps].forEach((set) => {
      set.pieces.forEach((p) => {
        p.mesh.position.copy(p.initPos);
        p.mesh.rotation.set(0, 0, 0);
        p.vel.set(0, 0, 0);
        p.rotVel.set(0, 0, 0);
      });
    });
  };

  const setZingBails = (
    end: "left" | "right",
    lit: boolean,
    popped: boolean,
    popProgress = 1
  ) => {
    const mat = end === "left" ? leftBailMat : rightBailMat;
    const set = end === "left" ? leftStumps : rightStumps;
    if (lit) {
      mat.color.setHex(0xff2a2a);
      mat.emissive.setHex(0xff0000);
      mat.emissiveIntensity = 1.6;
    } else {
      mat.color.setHex(0xf8fafc);
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    const dir = end === "left" ? -1 : 1;
    // pieces[3] and pieces[4] are the two bails
    [3, 4].forEach((idx, bIdx) => {
      const p = set.pieces[idx];
      if (!p) return;
      if (!popped) {
        p.mesh.position.copy(p.initPos);
        p.mesh.rotation.set(0, 0, 0);
      } else {
        const u = Math.max(0, Math.min(1, popProgress));
        const zDir = bIdx === 0 ? -1 : 1;
        p.mesh.position.set(
          p.initPos.x + dir * (0.28 * u),
          p.initPos.y + 0.52 * Math.sin(u * Math.PI * 0.75) + 0.16 * u,
          p.initPos.z + zDir * 0.34 * u
        );
        p.mesh.rotation.set(zDir * 0.9 * u, 0.6 * u, dir * 1.1 * u);
      }
    });
  };

  const scatterLeftStumps = () => {
    stumpsScattered = true;
    leftStumps.pieces.forEach((p, idx) => {
      p.vel.set(-2.5 - Math.random() * 2.5, 3.5 + Math.random() * 2.5, (idx - 2) * 1.1);
      p.rotVel.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
    });
  };

  const stepStumpPhysics = (dt: number) => {
    if (!stumpsScattered) return;
    leftStumps.pieces.forEach((p) => {
      if (p.vel.lengthSq() < 0.001 && p.mesh.position.y <= 0.12) return;
      p.vel.y -= 14 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      if (p.mesh.position.y < 0.1) {
        p.mesh.position.y = 0.1;
        p.vel.y *= -0.35;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
        p.rotVel.multiplyScalar(0.5);
      }
    });
  };

  updateScoreboard({ total: 181, wickets: 5, overs: "15.4", predicted: null });
  updateCrowd(0, 0);

  return {
    root,
    battingDugout,
    bowlingDugout,
    fanStand,
    leftStumps,
    rightStumps,
    updateScoreboard,
    updateCrowd,
    updateAtmosphere,
    updateDugoutBeacon,
    updateFanStandBeacon,
    resetStumps,
    scatterLeftStumps,
    setZingBails,
    stepStumpPhysics,
  };
}
