import * as THREE from "three";

export type RigRole =
  | "batsman"
  | "nonstriker"
  | "bowler"
  | "keeper"
  | "umpire"
  | "fielder"
  | "staff";

export type BattingShotType =
  | "cover_drive"
  | "straight_drive"
  | "sweep"
  | "forward_defense"
  | "on_drive"
  | "pull_shot"
  | "square_cut"
  | "back_foot_punch"
  | "reverse_sweep"
  | "scoop"
  | "upper_cut"
  | "helicopter_shot";

export type RigPose =
  | "idle"
  | "run"
  | "bowl"
  | "spin_bowl"
  | "drive"
  | "pull"
  | "lofted"
  | "celebrate"
  | "four_signal"
  | "six_signal"
  | "wide_signal"
  | "out_signal"
  | "powerplay_signal"
  | "tv_replay_signal"
  | "review_signal"
  | "not_out_signal"
  | "out_droop"
  | "sad"
  | "angry"
  | "block"
  | "keeper_catch_stand"
  | "dive"
  | "dive_left"
  | "dive_right"
  | BattingShotType;

export interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  batPivot?: THREE.Group;
  role: RigRole;
}

function makeFaceTexture(skinColor: string, eyeColor = "#1e1e1e"): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = skinColor;
  ctx.fillRect(0, 0, 16, 16);
  ctx.fillStyle = eyeColor;
  ctx.fillRect(3, 6, 2, 2);
  ctx.fillRect(11, 6, 2, 2);
  ctx.fillStyle = "#9a5b3e";
  ctx.fillRect(6, 11, 4, 1);

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const SHARED_FACE_TEX = makeFaceTexture("#e2a87e");

export function createPlayerRig(
  role: RigRole,
  srhShirtTex?: THREE.Texture
): PlayerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const isBatting = role === "batsman" || role === "nonstriker";
  const isUmpire = role === "umpire";
  const isKeeper = role === "keeper";
  const isStaff = role === "staff";

  const torsoColor = isBatting
    ? 0xff5a00
    : isUmpire
    ? 0xf8fafc
    : isStaff
    ? 0x1e293b
    : isKeeper
    ? 0x991b1b
    : 0xdc2626;
  const sleeveColor = isBatting ? 0xff5a00 : isUmpire ? 0xf8fafc : 0x111827;
  const legColor = isBatting ? 0x111827 : isUmpire ? 0x1e293b : 0x111827;
  const helmetColor = isBatting ? 0xff5a00 : isStaff ? 0x0f172a : isKeeper ? 0x991b1b : 0xdc2626;

  const torsoMat = isBatting && srhShirtTex
    ? new THREE.MeshLambertMaterial({ map: srhShirtTex })
    : new THREE.MeshLambertMaterial({ color: torsoColor });
  const sleeveMat = isBatting && srhShirtTex
    ? new THREE.MeshLambertMaterial({ map: srhShirtTex })
    : new THREE.MeshLambertMaterial({ color: sleeveColor });
  const trimBlackMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
  const legMat = new THREE.MeshLambertMaterial({ color: legColor });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe2a87e });
  const faceMat = new THREE.MeshLambertMaterial({ map: SHARED_FACE_TEX });
  const helmetMat = new THREE.MeshLambertMaterial({ color: helmetColor });
  const darkMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const batWoodMat = new THREE.MeshLambertMaterial({ color: 0xd97706 });
  const batHandleMat = new THREE.MeshLambertMaterial({ color: 0x593d29 });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });

  // Torso (fielding team keeps black trim; batting team is completely orange with ~10% black pixel scatter)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.85, 0.36), torsoMat);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;
  bodyGroup.add(torso);

  if (!isUmpire && !isBatting) {
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.38), trimBlackMat);
    sideL.position.set(-0.3, 1.18, 0);
    const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.38), trimBlackMat);
    sideR.position.set(0.3, 1.18, 0);
    bodyGroup.add(sideL, sideR);
  }

  // Head group
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0);
  const headMats = [skinMat, skinMat, skinMat, skinMat, faceMat, skinMat];
  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), headMats);
  headBox.position.set(0, 0.27, 0);
  headBox.castShadow = true;
  head.add(headBox);

  if (isUmpire) {
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.84), whiteMat);
    brim.position.set(0, 0.52, 0);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.56), whiteMat);
    crown.position.set(0, 0.65, 0);
    head.add(brim, crown);
  } else if (isBatting) {
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.62), helmetMat);
    helmet.position.set(0, 0.46, 0);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.08), darkMat);
    grille.position.set(0, 0.2, 0.3);
    head.add(helmet, grille);
  } else if (isKeeper) {
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.62), helmetMat);
    helmet.position.set(0, 0.46, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.64), trimBlackMat);
    stripe.position.set(0, 0.47, 0);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.08), darkMat);
    grille.position.set(0, 0.2, 0.3);
    head.add(helmet, stripe, grille);
  } else {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), helmetMat);
    cap.position.set(0, 0.5, 0);
    const peak = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.24), trimBlackMat);
    peak.position.set(0, 0.44, 0.34);
    head.add(cap, peak);
  }
  bodyGroup.add(head);

  // Legs pivoted at hip
  const makeLeg = (xOff: number) => {
    const piv = new THREE.Group();
    piv.position.set(xOff, 0.75, 0);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.75, 0.3), legMat);
    leg.position.set(0, -0.375, 0);
    leg.castShadow = true;
    piv.add(leg);
    if (isBatting || isKeeper) {
      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.42, 0.08),
        isBatting ? trimBlackMat : whiteMat
      );
      pad.position.set(0, -0.45, 0.14);
      piv.add(pad);
    }
    return piv;
  };
  const leftLeg = makeLeg(-0.17);
  const rightLeg = makeLeg(0.17);
  bodyGroup.add(leftLeg, rightLeg);

  let batPivot: THREE.Group | undefined;

  // Arms pivoted at shoulder
  const makeArm = (xOff: number, withBat = false, withBall = false) => {
    const piv = new THREE.Group();
    piv.position.set(xOff, 1.54, 0);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.26), sleeveMat);
    sleeve.position.set(0, -0.26, 0);
    sleeve.castShadow = true;
    const hand = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.2, 0.24),
      isBatting ? trimBlackMat : isKeeper ? whiteMat : skinMat
    );
    hand.position.set(0, -0.6, 0);
    piv.add(sleeve, hand);

    if (withBat) {
      // Positioned slightly inward so leftArm (top hand) and rightArm (bottom hand) grip the handle together
      batPivot = new THREE.Group();
      batPivot.position.set(-0.04, -0.62, 0.14);
      const batGroup = new THREE.Group();
      batGroup.rotation.x = Math.PI * 0.22;

      const gripOrangeMat = new THREE.MeshLambertMaterial({ color: 0xff5a00 });
      const batToeMat = new THREE.MeshLambertMaterial({ color: 0x18181b });

      // Grip & handle
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.11), batHandleMat);
      handle.position.set(0, -0.04, 0);
      const gripBand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.12), gripOrangeMat);
      gripBand.position.set(0, -0.08, 0);

      // Wide willow blade + raised spine + SRH orange sticker + toe guard
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.96, 0.13), batWoodMat);
      blade.position.set(0, -0.70, 0);
      blade.castShadow = true;

      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.82, 0.06), batWoodMat);
      spine.position.set(0, -0.68, -0.08);
      spine.castShadow = true;

      const sticker = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.28, 0.14), gripOrangeMat);
      sticker.position.set(0, -0.56, 0);

      const toeGuard = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.09, 0.14), batToeMat);
      toeGuard.position.set(0, -1.16, 0);

      batGroup.add(handle, gripBand, blade, spine, sticker, toeGuard);
      batPivot.add(batGroup);
      piv.add(batPivot);
    }

    if (withBall) {
      const ball = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.22, 0.22),
        new THREE.MeshLambertMaterial({ color: 0xdc2626 })
      );
      ball.position.set(0, -0.72, 0.12);
      piv.add(ball);
    }
    return piv;
  };

  const leftArm = makeArm(-0.46, false, false);
  const rightArm = makeArm(0.46, isBatting, role === "bowler");
  bodyGroup.add(leftArm, rightArm);

  return { root, bodyGroup, head, leftArm, rightArm, leftLeg, rightLeg, batPivot, role };
}

interface PoseFrame {
  t: number;
  bodyX?: number;
  bodyY?: number;
  bodyZ?: number;
  bodyRotX?: number;
  bodyRotY?: number;
  bodyRotZ?: number;
  headRotX?: number;
  headRotY?: number;
  lArmX?: number;
  lArmY?: number;
  lArmZ?: number;
  rArmX?: number;
  rArmY?: number;
  rArmZ?: number;
  lLegX?: number;
  lLegZ?: number;
  rLegX?: number;
  rLegZ?: number;
  batX?: number;
  batY?: number;
  batZ?: number;
}

const STANCE_FRAME: PoseFrame = {
  t: 0,
  bodyX: 0,
  bodyY: -0.08,
  bodyZ: 0,
  bodyRotX: 0,
  bodyRotY: -1.32,
  bodyRotZ: 0,
  headRotX: 0,
  headRotY: 1.22,
  lArmX: -0.45,
  lArmY: 0,
  lArmZ: 0.65,
  rArmX: -0.55,
  rArmY: 0,
  rArmZ: -0.55,
  lLegX: 0,
  lLegZ: 0.14,
  rLegX: 0,
  rLegZ: -0.14,
  batX: -0.35,
  batY: 0,
  batZ: 0,
};

const SHOT_KEYFRAMES: Record<BattingShotType, PoseFrame[]> = {
  cover_drive: [
    STANCE_FRAME,
    { t: 0.25, bodyX: -0.09, bodyY: -0.15, bodyZ: 0.18, bodyRotX: 0.08, bodyRotY: -1.25, headRotY: 1.15, lArmX: -1.35, lArmZ: 0.55, rArmX: -1.65, rArmZ: -0.52, lLegX: -0.52, lLegZ: 0.36, rLegX: 0.2, rLegZ: -0.28, batX: -0.55 },
    { t: 0.5, bodyX: -0.14, bodyY: -0.2, bodyZ: 0.28, bodyRotX: 0.18, bodyRotY: -0.95, headRotY: 0.9, lArmX: -0.75, lArmZ: 0.62, rArmX: -0.85, rArmZ: -0.55, lLegX: -0.62, lLegZ: 0.42, rLegX: 0.28, rLegZ: -0.32, batX: 0.15 },
    { t: 1.0, bodyX: -0.12, bodyY: -0.16, bodyZ: 0.26, bodyRotX: 0.1, bodyRotY: -0.75, headRotY: 0.72, lArmX: -1.85, lArmZ: 0.55, rArmX: -2.05, rArmZ: -0.5, lLegX: -0.56, lLegZ: 0.38, rLegX: 0.24, rLegZ: -0.28, batX: -0.4 },
  ],
  straight_drive: [
    STANCE_FRAME,
    { t: 0.25, bodyX: 0, bodyY: -0.12, bodyZ: 0.16, bodyRotX: 0.08, bodyRotY: -1.22, headRotY: 1.12, lArmX: -1.4, lArmZ: 0.6, rArmX: -1.7, rArmZ: -0.55, lLegX: -0.4, lLegZ: 0.26, rLegX: 0.14, rLegZ: -0.2, batX: -0.45 },
    { t: 0.5, bodyX: 0, bodyY: -0.15, bodyZ: 0.26, bodyRotX: 0.16, bodyRotY: -1.05, headRotY: 1.0, lArmX: -0.65, lArmZ: 0.65, rArmX: -0.7, rArmZ: -0.55, lLegX: -0.46, lLegZ: 0.3, rLegX: 0.2, rLegZ: -0.24, batX: 0.2 },
    { t: 1.0, bodyX: 0, bodyY: -0.11, bodyZ: 0.24, bodyRotX: 0.06, bodyRotY: -1.0, headRotY: 0.95, lArmX: -2.0, lArmZ: 0.58, rArmX: -2.25, rArmZ: -0.52, lLegX: -0.4, lLegZ: 0.26, rLegX: 0.16, rLegZ: -0.2, batX: -0.35 },
  ],
  on_drive: [
    STANCE_FRAME,
    { t: 0.25, bodyX: 0.05, bodyY: -0.12, bodyZ: 0.15, bodyRotX: 0.08, bodyRotY: -1.35, headRotY: 1.25, lArmX: -1.35, lArmZ: 0.6, rArmX: -1.6, rArmZ: -0.5, lLegX: -0.4, lLegZ: 0.3, rLegX: 0.18, rLegZ: -0.24, batX: -0.45, batY: 0.1 },
    { t: 0.5, bodyX: 0.08, bodyY: -0.17, bodyZ: 0.24, bodyRotX: 0.16, bodyRotY: -1.48, headRotY: 1.32, lArmX: -0.75, lArmZ: 0.68, rArmX: -0.8, rArmZ: -0.38, lLegX: -0.48, lLegZ: 0.34, rLegX: 0.26, rLegZ: -0.28, batX: 0.18, batY: 0.25 },
    { t: 1.0, bodyX: 0.07, bodyY: -0.12, bodyZ: 0.22, bodyRotX: 0.08, bodyRotY: -1.55, headRotY: 1.38, lArmX: -1.9, lArmZ: 0.62, rArmX: -2.1, rArmZ: -0.3, lLegX: -0.42, lLegZ: 0.3, rLegX: 0.2, rLegZ: -0.24, batX: -0.3, batY: 0.2 },
  ],
  sweep: [
    STANCE_FRAME,
    { t: 0.25, bodyX: -0.04, bodyY: -0.32, bodyZ: 0.14, bodyRotX: 0.2, bodyRotY: -1.45, headRotY: 1.28, lArmX: -1.25, lArmZ: 0.5, rArmX: -1.45, rArmZ: -0.65, lLegX: -0.64, lLegZ: 0.34, rLegX: 0.72, rLegZ: -0.16, batX: -0.4, batZ: 0.55 },
    { t: 0.5, bodyX: -0.06, bodyY: -0.44, bodyZ: 0.24, bodyRotX: 0.26, bodyRotY: -1.82, headRotY: 1.4, lArmX: -1.0, lArmZ: 0.28, rArmX: -1.1, rArmZ: -0.88, lLegX: -0.82, lLegZ: 0.38, rLegX: 0.95, rLegZ: -0.16, batX: 0.1, batZ: 1.15 },
    { t: 1.0, bodyX: -0.06, bodyY: -0.42, bodyZ: 0.22, bodyRotX: 0.22, bodyRotY: -2.0, headRotY: 1.45, lArmX: -1.15, lArmZ: 0.15, rArmX: -1.25, rArmZ: -0.95, lLegX: -0.78, lLegZ: 0.36, rLegX: 0.92, rLegZ: -0.16, batX: -0.1, batZ: 1.35 },
  ],
  forward_defense: [
    STANCE_FRAME,
    { t: 0.25, bodyX: -0.02, bodyY: -0.12, bodyZ: 0.11, bodyRotX: 0.12, bodyRotY: -1.28, headRotX: 0.06, headRotY: 1.18, lArmX: -0.95, lArmZ: 0.62, rArmX: -1.05, rArmZ: -0.55, lLegX: -0.34, lLegZ: 0.24, rLegX: 0.12, rLegZ: -0.2, batX: 0.05 },
    { t: 0.5, bodyX: -0.04, bodyY: -0.16, bodyZ: 0.18, bodyRotX: 0.24, bodyRotY: -1.18, headRotX: 0.12, headRotY: 1.12, lArmX: -0.75, lArmZ: 0.66, rArmX: -0.65, rArmZ: -0.58, lLegX: -0.48, lLegZ: 0.28, rLegX: 0.22, rLegZ: -0.24, batX: 0.45, batZ: 0.05 },
    { t: 1.0, bodyX: -0.04, bodyY: -0.15, bodyZ: 0.17, bodyRotX: 0.22, bodyRotY: -1.18, headRotX: 0.1, headRotY: 1.12, lArmX: -0.72, lArmZ: 0.66, rArmX: -0.62, rArmZ: -0.58, lLegX: -0.46, lLegZ: 0.28, rLegX: 0.2, rLegZ: -0.24, batX: 0.42, batZ: 0.05 },
  ],
  pull_shot: [
    STANCE_FRAME,
    { t: 0.25, bodyX: -0.08, bodyY: -0.04, bodyZ: -0.12, bodyRotX: -0.06, bodyRotY: -1.42, headRotY: 1.25, lArmX: -1.7, lArmZ: 0.55, rArmX: -1.95, rArmZ: -0.45, lLegX: 0.14, lLegZ: 0.22, rLegX: -0.2, rLegZ: -0.22, batX: -0.55, batZ: 0.4 },
    { t: 0.5, bodyX: -0.12, bodyY: -0.05, bodyZ: -0.18, bodyRotX: 0.08, bodyRotY: -1.92, headRotY: 1.4, lArmX: -1.1, lArmZ: 0.68, rArmX: -1.25, rArmZ: 0.35, lLegX: 0.2, lLegZ: 0.26, rLegX: -0.26, rLegZ: -0.24, batX: 0.15, batZ: 1.15 },
    { t: 1.0, bodyX: -0.08, bodyY: -0.06, bodyZ: -0.16, bodyRotX: 0.1, bodyRotY: -2.15, headRotY: 1.45, lArmX: -0.65, lArmZ: 0.72, rArmX: -0.75, rArmZ: 0.55, lLegX: 0.2, lLegZ: 0.24, rLegX: -0.24, rLegZ: -0.24, batX: 0.2, batZ: 1.35 },
  ],
  square_cut: [
    STANCE_FRAME,
    { t: 0.25, bodyX: 0.1, bodyY: -0.05, bodyZ: -0.15, bodyRotX: -0.05, bodyRotY: -1.15, headRotY: 1.08, lArmX: -1.5, lArmZ: 0.45, rArmX: -1.8, rArmZ: -0.75, lLegX: 0.12, lLegZ: 0.16, rLegX: -0.16, rLegZ: -0.26, batX: -0.5, batZ: -0.4 },
    { t: 0.5, bodyX: 0.14, bodyY: -0.08, bodyZ: -0.22, bodyRotX: 0.12, bodyRotY: -0.78, headRotY: 0.75, lArmX: -1.0, lArmZ: 0.48, rArmX: -1.15, rArmZ: -0.85, lLegX: 0.16, lLegZ: 0.18, rLegX: -0.22, rLegZ: -0.3, batX: 0.1, batZ: -1.05 },
    { t: 1.0, bodyX: 0.12, bodyY: -0.06, bodyZ: -0.2, bodyRotX: 0.1, bodyRotY: -0.62, headRotY: 0.6, lArmX: -0.8, lArmZ: 0.42, rArmX: -0.95, rArmZ: -0.92, lLegX: 0.14, lLegZ: 0.16, rLegX: -0.18, rLegZ: -0.28, batX: 0.15, batZ: -1.2 },
  ],
  back_foot_punch: [
    STANCE_FRAME,
    { t: 0.25, bodyX: 0, bodyY: 0.03, bodyZ: -0.12, bodyRotX: -0.04, bodyRotY: -1.25, headRotY: 1.15, lArmX: -1.5, lArmZ: 0.6, rArmX: -1.75, rArmZ: -0.55, lLegX: 0.06, lLegZ: 0.1, rLegX: -0.08, rLegZ: -0.12, batX: -0.45 },
    { t: 0.5, bodyX: 0, bodyY: 0.02, bodyZ: -0.18, bodyRotX: 0.08, bodyRotY: -1.08, headRotY: 1.02, lArmX: -0.75, lArmZ: 0.64, rArmX: -0.85, rArmZ: -0.55, lLegX: 0.08, lLegZ: 0.12, rLegX: -0.1, rLegZ: -0.12, batX: 0.1 },
    { t: 1.0, bodyX: 0, bodyY: 0.02, bodyZ: -0.16, bodyRotX: 0.06, bodyRotY: -1.02, headRotY: 0.96, lArmX: -1.3, lArmZ: 0.6, rArmX: -1.45, rArmZ: -0.52, lLegX: 0.06, lLegZ: 0.1, rLegX: -0.08, rLegZ: -0.12, batX: -0.2 },
  ],
  reverse_sweep: [
    STANCE_FRAME,
    { t: 0.25, bodyX: -0.09, bodyY: -0.3, bodyZ: 0.14, bodyRotX: 0.18, bodyRotY: -1.12, headRotY: 1.05, lArmX: -1.15, lArmZ: 0.72, rArmX: -1.3, rArmZ: -0.75, lLegX: -0.6, lLegZ: 0.3, rLegX: 0.7, rLegZ: -0.2, batX: -0.35, batZ: -0.5 },
    { t: 0.5, bodyX: -0.14, bodyY: -0.42, bodyZ: 0.22, bodyRotX: 0.24, bodyRotY: -0.62, headRotY: 0.62, lArmX: -0.95, lArmZ: 0.85, rArmX: -1.05, rArmZ: -0.95, lLegX: -0.74, lLegZ: 0.36, rLegX: 0.9, rLegZ: -0.22, batX: 0.1, batZ: -1.15 },
    { t: 1.0, bodyX: -0.12, bodyY: -0.4, bodyZ: 0.2, bodyRotX: 0.22, bodyRotY: -0.48, headRotY: 0.48, lArmX: -1.1, lArmZ: 0.92, rArmX: -1.2, rArmZ: -1.05, lLegX: -0.7, lLegZ: 0.34, rLegX: 0.88, rLegZ: -0.22, batX: -0.05, batZ: -1.3 },
  ],
  scoop: [
    STANCE_FRAME,
    { t: 0.25, bodyX: -0.12, bodyY: -0.34, bodyZ: 0.06, bodyRotX: 0.22, bodyRotY: -1.38, headRotX: -0.1, headRotY: 1.25, lArmX: -1.05, lArmZ: 0.65, rArmX: -1.15, rArmZ: -0.55, lLegX: -0.58, lLegZ: 0.26, rLegX: 0.74, rLegZ: -0.18, batX: -0.65, batZ: 0.2 },
    { t: 0.5, bodyX: -0.18, bodyY: -0.46, bodyZ: 0.1, bodyRotX: 0.3, bodyRotY: -1.52, headRotX: -0.18, headRotY: 1.32, lArmX: -1.55, lArmZ: 0.68, rArmX: -1.65, rArmZ: -0.5, lLegX: -0.7, lLegZ: 0.3, rLegX: 0.92, rLegZ: -0.18, batX: -1.15, batZ: 0.35 },
    { t: 1.0, bodyX: -0.18, bodyY: -0.44, bodyZ: 0.08, bodyRotX: 0.26, bodyRotY: -1.58, headRotX: -0.22, headRotY: 1.35, lArmX: -2.0, lArmZ: 0.65, rArmX: -2.15, rArmZ: -0.45, lLegX: -0.66, lLegZ: 0.28, rLegX: 0.9, rLegZ: -0.18, batX: -1.25, batZ: 0.4 },
  ],
  upper_cut: [
    STANCE_FRAME,
    { t: 0.25, bodyX: 0.08, bodyY: -0.08, bodyZ: -0.12, bodyRotX: -0.14, bodyRotY: -1.1, headRotX: -0.15, headRotY: 1.0, lArmX: -1.45, lArmZ: 0.52, rArmX: -1.65, rArmZ: -0.62, lLegX: 0.22, lLegZ: 0.2, rLegX: -0.18, rLegZ: -0.22, batX: -0.5, batZ: -0.35 },
    { t: 0.5, bodyX: 0.12, bodyY: -0.04, bodyZ: -0.18, bodyRotX: -0.26, bodyRotY: -0.78, headRotX: -0.25, headRotY: 0.72, lArmX: -1.85, lArmZ: 0.45, rArmX: -2.05, rArmZ: -0.72, lLegX: 0.32, lLegZ: 0.24, rLegX: -0.24, rLegZ: -0.26, batX: -0.65, batZ: -0.75 },
    { t: 1.0, bodyX: 0.12, bodyY: -0.03, bodyZ: -0.18, bodyRotX: -0.28, bodyRotY: -0.68, headRotX: -0.28, headRotY: 0.64, lArmX: -2.1, lArmZ: 0.4, rArmX: -2.35, rArmZ: -0.78, lLegX: 0.28, lLegZ: 0.22, rLegX: -0.22, rLegZ: -0.24, batX: -0.75, batZ: -0.85 },
  ],
  helicopter_shot: [
    STANCE_FRAME,
    { t: 0.25, bodyX: 0.06, bodyY: -0.1, bodyZ: -0.06, bodyRotX: 0.06, bodyRotY: -1.4, headRotY: 1.25, lArmX: -0.45, lArmZ: 0.68, rArmX: -0.55, rArmZ: -0.58, lLegX: 0.26, lLegZ: 0.38, rLegX: -0.16, rLegZ: -0.22, batX: 0.35, batZ: 0.2 },
    { t: 0.5, bodyX: 0.1, bodyY: -0.14, bodyZ: -0.1, bodyRotX: 0.1, bodyRotY: -1.88, headRotY: 1.38, lArmX: -1.3, lArmZ: 0.62, rArmX: -1.45, rArmZ: -0.45, lLegX: 0.34, lLegZ: 0.44, rLegX: -0.2, rLegZ: -0.26, batX: -0.45, batZ: 0.5 },
    { t: 1.0, bodyX: 0.08, bodyY: -0.06, bodyZ: -0.08, bodyRotX: -0.06, bodyRotY: -2.2, headRotY: 1.45, lArmX: -2.2, lArmZ: 0.55, rArmX: -2.45, rArmZ: -0.4, lLegX: 0.28, lLegZ: 0.4, rLegX: -0.16, rLegZ: -0.22, batX: -0.8, batZ: 0.6 },
  ],
};

const LEGACY_SHOT_KEYFRAMES: Record<"drive" | "pull" | "lofted" | "block", PoseFrame[]> = {
  drive: [
    STANCE_FRAME,
    { t: 0.25, bodyY: -0.14, bodyRotX: 0.08, bodyRotY: -1.25, headRotY: 1.15, lArmX: -1.35, lArmZ: 0.55, rArmX: -1.65, rArmZ: -0.52, lLegX: -0.45, lLegZ: 0.32, rLegX: 0.15, rLegZ: -0.25, batX: -0.55 },
    { t: 0.5, bodyY: -0.18, bodyRotX: 0.18, bodyRotY: -0.95, headRotY: 0.9, lArmX: -0.75, lArmZ: 0.62, rArmX: -0.85, rArmZ: -0.55, lLegX: -0.52, lLegZ: 0.36, rLegX: 0.22, rLegZ: -0.28, batX: 0.15 },
    { t: 1.0, bodyY: -0.14, bodyRotX: 0.1, bodyRotY: -0.75, headRotY: 0.72, lArmX: -1.85, lArmZ: 0.55, rArmX: -2.05, rArmZ: -0.5, lLegX: -0.48, lLegZ: 0.32, rLegX: 0.18, rLegZ: -0.24, batX: -0.4 },
  ],
  pull: [
    STANCE_FRAME,
    { t: 0.25, bodyY: -0.04, bodyRotX: -0.06, bodyRotY: -1.35, headRotY: 1.25, lArmX: -1.7, lArmZ: 0.55, rArmX: -1.95, rArmZ: -0.45, lLegX: 0.12, lLegZ: 0.22, rLegX: -0.18, rLegZ: -0.2, batX: -0.55, batZ: 0.4 },
    { t: 0.5, bodyY: -0.06, bodyRotX: 0.08, bodyRotY: -1.85, headRotY: 1.4, lArmX: -1.1, lArmZ: 0.68, rArmX: -1.25, rArmZ: 0.35, lLegX: 0.18, lLegZ: 0.26, rLegX: -0.22, rLegZ: -0.22, batX: 0.15, batZ: 1.1 },
    { t: 1.0, bodyY: -0.06, bodyRotX: 0.1, bodyRotY: -2.1, headRotY: 1.45, lArmX: -0.65, lArmZ: 0.72, rArmX: -0.75, rArmZ: 0.55, lLegX: 0.18, lLegZ: 0.24, rLegX: -0.2, rLegZ: -0.22, batX: 0.2, batZ: 1.35 },
  ],
  lofted: [
    STANCE_FRAME,
    { t: 0.25, bodyY: -0.12, bodyRotX: 0.06, bodyRotY: -1.28, headRotY: 1.18, lArmX: -1.45, lArmZ: 0.58, rArmX: -1.7, rArmZ: -0.52, lLegX: -0.35, lLegZ: 0.26, rLegX: 0.12, rLegZ: -0.22, batX: -0.5 },
    { t: 0.5, bodyY: -0.14, bodyRotX: 0.1, bodyRotY: -1.2, headRotY: 1.1, lArmX: -1.15, lArmZ: 0.58, rArmX: -1.3, rArmZ: -0.5, lLegX: -0.45, lLegZ: 0.3, rLegX: 0.18, rLegZ: -0.24, batX: 0.1 },
    { t: 1.0, bodyY: -0.08, bodyRotX: -0.04, bodyRotY: -1.05, headRotY: 0.98, lArmX: -2.05, lArmZ: 0.58, rArmX: -2.35, rArmZ: -0.5, lLegX: -0.38, lLegZ: 0.26, rLegX: 0.14, rLegZ: -0.2, batX: -0.55 },
  ],
  block: [
    STANCE_FRAME,
    { t: 0.25, bodyY: -0.12, bodyRotX: 0.1, bodyRotY: -1.28, headRotY: 1.18, lArmX: -0.95, lArmZ: 0.62, rArmX: -1.05, rArmZ: -0.55, lLegX: -0.32, lLegZ: 0.24, rLegX: 0.08, rLegZ: -0.18, batX: 0.05 },
    { t: 0.5, bodyY: -0.16, bodyRotX: 0.18, bodyRotY: -1.18, headRotY: 1.12, lArmX: -0.75, lArmZ: 0.66, rArmX: -0.75, rArmZ: -0.58, lLegX: -0.46, lLegZ: 0.28, rLegX: 0.18, rLegZ: -0.22, batX: 0.42 },
    { t: 1.0, bodyY: -0.15, bodyRotX: 0.18, bodyRotY: -1.18, headRotY: 1.12, lArmX: -0.75, lArmZ: 0.66, rArmX: -0.75, rArmZ: -0.58, lLegX: -0.44, lLegZ: 0.28, rLegX: 0.16, rLegZ: -0.22, batX: 0.42 },
  ],
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function applyShotKeyframes(rig: PlayerRig, frames: PoseFrame[], progress: number): void {
  const p = clamp01(progress);
  let a = frames[0];
  let b = frames[frames.length - 1];
  for (let i = 0; i < frames.length - 1; i++) {
    if (p >= frames[i].t && p <= frames[i + 1].t) {
      a = frames[i];
      b = frames[i + 1];
      break;
    }
  }
  const span = Math.max(1e-5, b.t - a.t);
  const raw = clamp01((p - a.t) / span);
  const t = raw * raw * (3 - 2 * raw);

  rig.bodyGroup.position.set(
    lerp(a.bodyX ?? 0, b.bodyX ?? 0, t),
    lerp(a.bodyY ?? 0, b.bodyY ?? 0, t),
    lerp(a.bodyZ ?? 0, b.bodyZ ?? 0, t)
  );
  rig.bodyGroup.rotation.set(
    lerp(a.bodyRotX ?? 0, b.bodyRotX ?? 0, t),
    lerp(a.bodyRotY ?? 0, b.bodyRotY ?? 0, t),
    lerp(a.bodyRotZ ?? 0, b.bodyRotZ ?? 0, t)
  );
  rig.head.rotation.set(
    lerp(a.headRotX ?? 0, b.headRotX ?? 0, t),
    lerp(a.headRotY ?? 0, b.headRotY ?? 0, t),
    0
  );
  rig.leftArm.rotation.set(
    lerp(a.lArmX ?? 0, b.lArmX ?? 0, t),
    lerp(a.lArmY ?? 0, b.lArmY ?? 0, t),
    lerp(a.lArmZ ?? 0, b.lArmZ ?? 0, t)
  );
  rig.rightArm.rotation.set(
    lerp(a.rArmX ?? 0, b.rArmX ?? 0, t),
    lerp(a.rArmY ?? 0, b.rArmY ?? 0, t),
    lerp(a.rArmZ ?? 0, b.rArmZ ?? 0, t)
  );
  rig.leftLeg.rotation.set(
    lerp(a.lLegX ?? 0, b.lLegX ?? 0, t),
    0,
    lerp(a.lLegZ ?? 0, b.lLegZ ?? 0, t)
  );
  rig.rightLeg.rotation.set(
    lerp(a.rLegX ?? 0, b.rLegX ?? 0, t),
    0,
    lerp(a.rLegZ ?? 0, b.rLegZ ?? 0, t)
  );
  if (rig.batPivot) {
    rig.batPivot.rotation.set(
      lerp(a.batX ?? 0, b.batX ?? 0, t),
      lerp(a.batY ?? 0, b.batY ?? 0, t),
      lerp(a.batZ ?? 0, b.batZ ?? 0, t)
    );
  }
}

export function animateRig(rig: PlayerRig, pose: RigPose, time: number, progress = 0): void {
  rig.bodyGroup.position.set(0, 0, 0);
  rig.bodyGroup.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  if (rig.batPivot) {
    rig.batPivot.rotation.set(0, 0, 0);
  }

  if (pose === "idle") {
    if (rig.role === "keeper") {
      rig.bodyGroup.position.y = -0.24 + Math.sin(time * 2.5) * 0.04;
      rig.leftLeg.rotation.x = -0.55;
      rig.rightLeg.rotation.x = -0.55;
      rig.leftArm.rotation.x = -0.6;
      rig.rightArm.rotation.x = -0.6;
    } else if (rig.role === "batsman") {
      // Side-on athletic batting stance with two-handed grip & ~45 deg backlift/tap
      rig.bodyGroup.rotation.y = -1.32;
      rig.head.rotation.y = 1.22;
      rig.bodyGroup.position.y = -0.08 + Math.sin(time * 3) * 0.02;
      rig.leftLeg.rotation.z = 0.14;
      rig.rightLeg.rotation.z = -0.14;
      const tap = Math.sin(time * 5) * 0.09;
      rig.leftArm.rotation.set(-0.45 + tap * 0.85, 0, 0.65);
      rig.rightArm.rotation.set(-0.55 + tap, 0, -0.55);
      if (rig.batPivot) {
        rig.batPivot.rotation.x = -0.35 + tap * 0.5;
      }
    } else if (rig.role === "nonstriker") {
      // Facing down the pitch in an athletic ready-to-sprint stance, bat grounded on crease
      rig.bodyGroup.rotation.x = 0.12;
      rig.bodyGroup.position.y = -0.05 + Math.sin(time * 2.4) * 0.015;
      rig.head.rotation.x = -0.08;
      rig.leftLeg.rotation.x = -0.18;
      rig.rightLeg.rotation.x = 0.18;
      rig.leftArm.rotation.set(-0.25, 0, -0.12);
      rig.rightArm.rotation.set(-0.45, 0, 0.05);
      if (rig.batPivot) {
        rig.batPivot.rotation.x = 0.25;
      }
    } else if (rig.role !== "umpire") {
      rig.bodyGroup.position.y = Math.sin(time * 2.2) * 0.02;
    }
    return;
  }

  if (pose in SHOT_KEYFRAMES) {
    if (rig.role === "nonstriker") return;
    const shot = pose as BattingShotType;
    applyShotKeyframes(rig, SHOT_KEYFRAMES[shot], progress);
    if (shot === "helicopter_shot" && rig.batPivot && progress > 0.5) {
      const spinPhase = clamp01((progress - 0.5) / 0.5);
      rig.batPivot.rotation.z += spinPhase * Math.PI * 2;
    }
    return;
  }

  if (pose in LEGACY_SHOT_KEYFRAMES) {
    if (rig.role === "nonstriker") return;
    applyShotKeyframes(
      rig,
      LEGACY_SHOT_KEYFRAMES[pose as keyof typeof LEGACY_SHOT_KEYFRAMES],
      progress
    );
    return;
  }

  if (pose === "run") {
    const swing = Math.sin(time * 14) * 0.78;
    rig.leftLeg.rotation.x = swing;
    rig.rightLeg.rotation.x = -swing;
    rig.leftArm.rotation.x = -swing * 0.85;
    rig.rightArm.rotation.x = swing * 0.85;
    rig.bodyGroup.position.y = Math.abs(Math.sin(time * 14)) * 0.1;
    return;
  }

  if (pose === "bowl") {
    rig.rightArm.rotation.x = -time * 14;
    rig.leftArm.rotation.x = 0.6;
    rig.leftLeg.rotation.x = -0.4;
    rig.rightLeg.rotation.x = 0.4;
    return;
  }

  if (pose === "spin_bowl") {
    // Slower, smooth loop-and-flick arm rotation for spinners
    rig.rightArm.rotation.x = -time * 6.5 + Math.sin(time * 6.5) * 0.25;
    rig.rightArm.rotation.z = 0.22 * Math.sin(time * 6.5);
    rig.leftArm.rotation.x = 0.45;
    rig.leftLeg.rotation.x = -0.3;
    rig.rightLeg.rotation.x = 0.3;
    rig.bodyGroup.rotation.y = Math.sin(time * 3.2) * 0.15;
    return;
  }

  if (pose === "celebrate") {
    rig.bodyGroup.position.y = Math.abs(Math.sin(time * 9)) * 0.55;
    rig.leftArm.rotation.z = -2.6;
    rig.rightArm.rotation.z = 2.6;
    return;
  }

  if (pose === "four_signal") {
    // Right arm extended horizontally at shoulder height, swept back & forth across chest
    rig.rightArm.rotation.set(0, -1.0 + Math.sin(time * 10) * 0.55, Math.PI / 2);
    return;
  }

  if (pose === "six_signal") {
    // Both arms raised straight vertically overhead
    rig.leftArm.rotation.z = -Math.PI;
    rig.rightArm.rotation.z = Math.PI;
    return;
  }

  if (pose === "wide_signal") {
    // Both arms extended straight out horizontally to the sides (90° T-pose)
    rig.leftArm.rotation.z = -Math.PI / 2;
    rig.rightArm.rotation.z = Math.PI / 2;
    return;
  }

  if (pose === "out_signal") {
    // Right arm raised straight vertically above head
    rig.rightArm.rotation.z = Math.PI;
    return;
  }

  if (pose === "powerplay_signal") {
    // Right arm raised above head and rotated in a wide circular motion
    const angle = time * 6;
    rig.rightArm.rotation.z = Math.PI + Math.cos(angle) * 0.35;
    rig.rightArm.rotation.x = Math.sin(angle) * 0.35;
    return;
  }

  if (pose === "tv_replay_signal") {
    // Both hands raised to chest/shoulder height, tracing a horizontal rectangle outline
    const phase = (time * 0.9) % 1;
    const seg = Math.floor(phase * 4);
    const u = (phase * 4) % 1;
    let spread = 0.1;
    let elev = -1.65;
    if (seg === 0) {
      spread = lerp(0.1, 0.45, u);
      elev = -1.65;
    } else if (seg === 1) {
      spread = 0.45;
      elev = lerp(-1.65, -1.05, u);
    } else if (seg === 2) {
      spread = lerp(0.45, 0.1, u);
      elev = -1.05;
    } else {
      spread = 0.1;
      elev = lerp(-1.05, -1.65, u);
    }
    rig.leftArm.rotation.set(elev, 0, -spread);
    rig.rightArm.rotation.set(elev, 0, spread);
    return;
  }

  if (pose === "review_signal") {
    // Both arms angled upward and crossed in front of chest in an X shape
    rig.leftArm.rotation.set(-2.0, 0, 0.95);
    rig.rightArm.rotation.set(-1.9, 0, -0.95);
    return;
  }

  if (pose === "not_out_signal") {
    // Neutral upright stance with arms relaxed at sides and subtle head shake
    rig.head.rotation.y = Math.sin(time * 8) * 0.25;
    return;
  }

  if (pose === "out_droop" || pose === "sad") {
    rig.head.rotation.x = 0.55;
    rig.bodyGroup.rotation.x = 0.14;
    rig.leftArm.rotation.x = 0.25;
    rig.leftArm.rotation.z = 0.12;
    rig.rightArm.rotation.x = 0.25;
    rig.rightArm.rotation.z = -0.12;
    return;
  }

  if (pose === "angry") {
    rig.head.rotation.y = Math.sin(time * 12) * 0.24;
    if (rig.role === "batsman" || rig.role === "nonstriker") {
      rig.rightArm.rotation.x = -1.1 + Math.sin(time * 18) * 0.45;
      rig.leftArm.rotation.z = -0.45;
    } else {
      rig.leftArm.rotation.z = -0.65;
      rig.leftArm.rotation.x = -0.2;
      rig.rightArm.rotation.z = 0.65;
      rig.rightArm.rotation.x = -0.2;
    }
    return;
  }

  if (pose === "keeper_catch_stand") {
    rig.bodyGroup.position.y = -0.1;
    rig.leftLeg.rotation.x = -0.35;
    rig.rightLeg.rotation.x = -0.35;
    rig.leftArm.rotation.set(-0.45, 0, 0.35);
    rig.rightArm.rotation.set(-0.45, 0, -0.35);
    return;
  }

  if (pose === "dive" || pose === "dive_left" || pose === "dive_right") {
    const dir = pose === "dive_left" ? -1 : 1; // +1 = +Z (off-side/right), -1 = -Z (leg-side/left)
    rig.bodyGroup.rotation.z = dir * 1.05;
    rig.bodyGroup.position.x = dir * 1.4;
    rig.bodyGroup.position.y = -0.1;
    if (dir > 0) {
      rig.leftArm.rotation.z = -2.6;
      rig.rightArm.rotation.z = -2.9;
    } else {
      rig.leftArm.rotation.z = 2.9;
      rig.rightArm.rotation.z = 2.6;
    }
    return;
  }
}
