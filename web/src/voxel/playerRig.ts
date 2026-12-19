import * as THREE from "three";

export type RigRole =
  | "batsman"
  | "nonstriker"
  | "bowler"
  | "keeper"
  | "umpire"
  | "fielder"
  | "staff";
export type RigPose =
  | "idle"
  | "run"
  | "bowl"
  | "drive"
  | "pull"
  | "lofted"
  | "celebrate"
  | "four_signal"
  | "six_signal"
  | "out_signal"
  | "out_droop"
  | "sad"
  | "angry"
  | "block"
  | "dive";

export interface PlayerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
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
      const batGroup = new THREE.Group();
      batGroup.position.set(0, -0.68, 0.14);
      batGroup.rotation.x = Math.PI * 0.22;
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.35, 0.1), batHandleMat);
      handle.position.set(0, -0.15, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.95, 0.08), batWoodMat);
      blade.position.set(0, -0.78, 0);
      blade.castShadow = true;
      batGroup.add(handle, blade);
      piv.add(batGroup);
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

  return { root, bodyGroup, head, leftArm, rightArm, leftLeg, rightLeg, role };
}

export function animateRig(rig: PlayerRig, pose: RigPose, time: number): void {
  rig.bodyGroup.position.y = 0;
  rig.bodyGroup.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);

  if (pose === "idle") {
    if (rig.role === "keeper") {
      rig.bodyGroup.position.y = -0.24 + Math.sin(time * 2.5) * 0.04;
      rig.leftLeg.rotation.x = -0.55;
      rig.rightLeg.rotation.x = -0.55;
      rig.leftArm.rotation.x = -0.6;
      rig.rightArm.rotation.x = -0.6;
    } else if (rig.role === "batsman" || rig.role === "nonstriker") {
      rig.bodyGroup.position.y = Math.sin(time * 3) * 0.025;
      rig.rightArm.rotation.x = -0.2 + Math.sin(time * 5) * 0.14;
    } else if (rig.role !== "umpire") {
      rig.bodyGroup.position.y = Math.sin(time * 2.2) * 0.02;
    }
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

  if (pose === "drive") {
    rig.rightArm.rotation.x = -1.35;
    rig.leftArm.rotation.x = -0.9;
    rig.bodyGroup.rotation.y = 0.35;
    return;
  }

  if (pose === "pull") {
    rig.rightArm.rotation.x = -1.6;
    rig.rightArm.rotation.z = 0.85;
    rig.bodyGroup.rotation.y = -0.45;
    return;
  }

  if (pose === "lofted") {
    rig.rightArm.rotation.x = -2.35;
    rig.leftArm.rotation.x = -1.8;
    return;
  }

  if (pose === "celebrate") {
    rig.bodyGroup.position.y = Math.abs(Math.sin(time * 9)) * 0.55;
    rig.leftArm.rotation.z = -2.6;
    rig.rightArm.rotation.z = 2.6;
    return;
  }

  if (pose === "four_signal") {
    rig.rightArm.rotation.z = 1.45 + Math.sin(time * 12) * 0.35;
    return;
  }

  if (pose === "six_signal") {
    rig.leftArm.rotation.z = -2.9;
    rig.rightArm.rotation.z = 2.9;
    return;
  }

  if (pose === "out_signal") {
    rig.rightArm.rotation.z = 2.95;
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

  if (pose === "block") {
    rig.rightArm.rotation.x = -0.75;
    rig.leftArm.rotation.x = -0.65;
    rig.bodyGroup.rotation.x = 0.18;
    return;
  }

  if (pose === "dive") {
    rig.bodyGroup.rotation.z = 1.15;
    rig.bodyGroup.position.y = 0.35;
    rig.leftArm.rotation.z = -2.4;
    rig.rightArm.rotation.z = 2.4;
  }
}
