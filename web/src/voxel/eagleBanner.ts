import * as THREE from "three";

export interface EagleBannerHandle {
  root: THREE.Group;
  update: (elapsed: number, dt: number) => void;
  dispose: () => void;
}

function createBannerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  // Cream/ivory stadium cloth with subtle weave
  ctx.fillStyle = "#fffdf5";
  ctx.fillRect(0, 0, 1024, 256);

  // Fiery SRH orange top & bottom borders
  ctx.fillStyle = "#ea580c";
  ctx.fillRect(0, 0, 1024, 22);
  ctx.fillRect(0, 234, 1024, 22);

  // Inner gold trim
  ctx.fillStyle = "#facc15";
  ctx.fillRect(0, 22, 1024, 6);
  ctx.fillRect(0, 228, 1024, 6);

  // Left & right accent bars
  ctx.fillStyle = "#1c1917";
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(1006, 0, 18, 256);

  // Bold "WELCOME TO UPPAL" text
  ctx.font = '900 72px "JetBrains Mono", "Arial Black", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#431407";
  ctx.fillText("WELCOME TO UPPAL", 580, 132);
  ctx.fillStyle = "#ea580c";
  ctx.fillText("WELCOME TO UPPAL", 576, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  // Draw the exact SRH logo (/srh-symbol.jpg) on the left of the banner
  const logoImg = new Image();
  logoImg.onload = () => {
    ctx.save();
    ctx.fillStyle = "#fffdf5";
    ctx.fillRect(26, 32, 188, 192);
    ctx.drawImage(logoImg, 32, 36, 176, 184);
    ctx.restore();
    tex.needsUpdate = true;
  };
  logoImg.src = "/srh-symbol.jpg";

  return tex;
}

/**
 * Builds the 3D Fiery SRH Eagle towing a waving "WELCOME TO UPPAL" cloth banner.
 * Flies across the sky starting at 1.0s after load.
 */
export function buildEagleBanner(): EagleBannerHandle {
  const root = new THREE.Group();
  root.visible = false;

  const eagleGroup = new THREE.Group();
  root.add(eagleGroup);

  // Materials
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3b1808 });
  const chestMat = new THREE.MeshLambertMaterial({
    color: 0xc2410c,
    emissive: 0x9a3412,
    emissiveIntensity: 0.45,
  });
  const headMat = new THREE.MeshLambertMaterial({
    color: 0xf8fafc,
    emissive: 0xfef3c7,
    emissiveIntensity: 0.18,
  });
  const beakMat = new THREE.MeshLambertMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
  });
  const fireWingMat = new THREE.MeshLambertMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.65,
  });
  const emberTipMat = new THREE.MeshLambertMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
  });
  const ropeMat = new THREE.MeshBasicMaterial({ color: 0x292524 });
  const poleMat = new THREE.MeshLambertMaterial({ color: 0x78350f });

  // Torso & Chest (eagle flies along +X)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 1.4), bodyMat);
  const chest = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 1.52), chestMat);
  chest.position.set(0.35, -0.1, 0);
  eagleGroup.add(torso, chest);

  // White/cream fierce head + hooked golden beak + eyes
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.25, 1.1, 1.05), headMat);
  head.position.set(1.95, 0.35, 0);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.25, 1.1), headMat);
  brow.position.set(2.0, 0.72, 0);
  const beakUpper = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.35, 0.42), beakMat);
  beakUpper.position.set(2.75, 0.22, 0);
  const beakHook = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 0.34), beakMat);
  beakHook.position.set(3.05, 0.02, 0);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.12), eyeMat);
  leftEye.position.set(2.35, 0.5, -0.54);
  const rightEye = leftEye.clone();
  rightEye.position.z = 0.54;
  eagleGroup.add(head, brow, beakUpper, beakHook, leftEye, rightEye);

  // Fanned fiery tail feathers
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-1.6, 0.05, 0);
  [-0.55, -0.27, 0, 0.27, 0.55].forEach((ang, idx) => {
    const feather = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.14, 0.46),
      idx % 2 === 0 ? fireWingMat : emberTipMat
    );
    feather.position.set(-0.95, 0, ang * 1.1);
    feather.rotation.y = -ang * 0.45;
    tailGroup.add(feather);
  });
  eagleGroup.add(tailGroup);

  // Articulated fiery wings (left = -Z, right = +Z)
  const buildWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(0.35, 0.42, side * 0.65);

    const inner = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.24, 3.4), bodyMat);
    inner.position.set(-0.15, 0, side * 1.7);
    const mid = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 3.1), fireWingMat);
    mid.position.set(-0.35, 0.02, side * 3.8);
    pivot.add(inner, mid);

    // 5 primary fiery tip feathers
    for (let i = 0; i < 5; i++) {
      const tip = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.12, 2.2 - i * 0.16),
        i % 2 === 0 ? emberTipMat : fireWingMat
      );
      tip.position.set(0.45 - i * 0.36, 0.03, side * (5.7 - i * 0.22));
      tip.rotation.y = side * (-0.18 + i * 0.08);
      pivot.add(tip);
    }
    return pivot;
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  eagleGroup.add(leftWing, rightWing);

  // Golden talons gripping the tow-ropes
  const talonMat = beakMat;
  const talons = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.7), talonMat);
  talons.position.set(-0.55, -0.75, 0);
  eagleGroup.add(talons);

  // Warm fiery point light on the eagle
  const eagleLight = new THREE.PointLight(0xff7a1a, 14, 28, 1.5);
  eagleLight.position.set(0, 0.5, 0);
  eagleGroup.add(eagleLight);

  // Tow ropes + spreader pole + lengthy waving "WELCOME TO UPPAL" cloth banner
  const bannerOffsetX = -6.2;
  const spreader = new THREE.Mesh(new THREE.BoxGeometry(0.24, 5.4, 0.24), poleMat);
  spreader.position.set(bannerOffsetX, -0.4, 0);
  root.add(spreader);

  const makeRope = (yEnd: number) => {
    const start = new THREE.Vector3(-0.6, -0.8, 0);
    const end = new THREE.Vector3(bannerOffsetX, yEnd, 0);
    const dist = start.distanceTo(end);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, dist, 6), ropeMat);
    rope.position.copy(start).lerp(end, 0.5);
    rope.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      end.clone().sub(start).normalize()
    );
    return rope;
  };
  root.add(makeRope(2.2), makeRope(-3.0));

  const bannerTex = createBannerTexture();
  const bannerWidth = 24;
  const bannerHeight = 5.2;
  const frontGeo = new THREE.PlaneGeometry(bannerWidth, bannerHeight, 24, 4);
  const backGeo = new THREE.PlaneGeometry(bannerWidth, bannerHeight, 24, 4);
  const basePos = Float32Array.from(frontGeo.attributes.position.array as Float32Array);
  const bannerMat = new THREE.MeshLambertMaterial({
    map: bannerTex,
    side: THREE.FrontSide,
    emissive: 0xfff7ed,
    emissiveIntensity: 0.22,
  });
  const frontBanner = new THREE.Mesh(frontGeo, bannerMat);
  frontBanner.position.set(bannerOffsetX - bannerWidth / 2, -0.4, 0.02);
  const backBanner = new THREE.Mesh(backGeo, bannerMat);
  backBanner.position.set(bannerOffsetX - bannerWidth / 2, -0.4, -0.02);
  backBanner.rotation.y = Math.PI;
  root.add(frontBanner, backBanner);

  // Flight state: passes at 1.0s..12.5s, and repeats every 36s if still viewing
  const update = (elapsed: number, _dt: number) => {
    if (elapsed < 1.0) {
      root.visible = false;
      return;
    }
    const cycleT = (elapsed - 1.0) % 36.0;
    const flyDuration = 11.5;
    if (cycleT > flyDuration) {
      root.visible = false;
      return;
    }

    root.visible = true;
    const u = cycleT / flyDuration; // 0 -> 1
    // Fly from well outside the -X stands to outside the +X stands, cleanly above the 20.15-tall canopy roof
    const worldX = THREE.MathUtils.lerp(-78, 96, u);
    const worldY = 24.5 + Math.sin(u * Math.PI) * 2.0 + Math.sin(elapsed * 2.1) * 0.25;
    const worldZ = 2.0;
    root.position.set(worldX, worldY, worldZ);

    // Wing flap animation
    const flap = Math.sin(elapsed * 6.8) * 0.52;
    leftWing.rotation.x = flap;
    rightWing.rotation.x = -flap;
    eagleGroup.position.y = Math.sin(elapsed * 6.8 - 0.5) * 0.22;
    eagleGroup.rotation.z = Math.cos(elapsed * 2.1) * 0.04;

    // Cloth wave animation along the banner's length (synced on both non-mirrored faces)
    const frontPosAttr = frontGeo.attributes.position as THREE.BufferAttribute;
    const backPosAttr = backGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < frontPosAttr.count; i++) {
      const bx = basePos[i * 3];
      const by = basePos[i * 3 + 1];

      // Front face (+Z): leading edge at bx == +bannerWidth/2
      const frontDist = Math.max(0, bannerWidth / 2 - bx);
      const frontAmp = Math.min(1.0, frontDist / 5.5);
      const frontWaveZ = Math.sin(frontDist * 0.55 - elapsed * 7.2) * 0.85 * frontAmp;
      const frontFlutterY = Math.cos(frontDist * 0.4 - elapsed * 5.0) * 0.22 * frontAmp;
      frontPosAttr.setXYZ(i, bx, by + frontFlutterY, frontWaveZ);

      // Back face (-Z, rotated PI around Y): leading edge at bx == -bannerWidth/2
      const backDist = Math.max(0, bannerWidth / 2 + bx);
      const backAmp = Math.min(1.0, backDist / 5.5);
      const backWaveZ = -Math.sin(backDist * 0.55 - elapsed * 7.2) * 0.85 * backAmp;
      const backFlutterY = Math.cos(backDist * 0.4 - elapsed * 5.0) * 0.22 * backAmp;
      backPosAttr.setXYZ(i, bx, by + backFlutterY, backWaveZ);
    }
    frontPosAttr.needsUpdate = true;
    backPosAttr.needsUpdate = true;
    frontGeo.computeVertexNormals();
    backGeo.computeVertexNormals();
  };

  const dispose = () => {
    bannerTex.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  };

  return { root, update, dispose };
}
