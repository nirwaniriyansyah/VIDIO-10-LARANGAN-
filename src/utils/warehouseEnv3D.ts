import * as THREE from 'three';

export function createBrightConcreteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8c8c3';
  ctx.fillRect(0, 0, 512, 512);

  // Realistic concrete aggregate variation & subtle sheen patches
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 180 + Math.floor(Math.random() * 34);
    const r = Math.random() < 0.7 ? 2 : 4;
    ctx.fillStyle = `rgb(${v},${v},${v - 4})`;
    ctx.fillRect(x, y, r, r);
  }
  for (let i = 0; i < 18; i++) {
    const gx = Math.random() * 512;
    const gy = Math.random() * 512;
    const rad = 40 + Math.random() * 65;
    const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,250,0.09)' : 'rgba(130,130,126,0.09)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
  }

  // Subtle expansion joint grid
  ctx.strokeStyle = 'rgba(105,108,108,0.42)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(2, 2, 508, 508);
  ctx.beginPath();
  ctx.moveTo(256, 0);
  ctx.lineTo(256, 512);
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCorrugatedWallTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 2 * 16);
    const v = Math.round(176 + wave * 24);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 6})`;
    ctx.fillRect(x, 0, 1, 256);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createYellowBlackStripeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#18181b';
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 30, 64);
    ctx.lineTo(x + 62, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface WarehouseBackdrop {
  group: THREE.Group;
  update: (t: number) => void;
}

/**
 * Bright sunlit modern Indonesian steel warehouse matching the user's reference video:
 * steel trusses, clerestory daylight windows, skylights, rolling yellow overhead bridge crane,
 * steel coils, H-beams, safety walkways, and gently drifting dust motes.
 */
export function buildSunlitWarehouseBackdrop(
  wallTex: THREE.CanvasTexture,
  stripeTex: THREE.CanvasTexture,
  includeSideProps = true
): WarehouseBackdrop {
  const group = new THREE.Group();

  const steelColMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    roughness: 0.48,
    metalness: 0.65,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    roughness: 0.72,
    metalness: 0.35,
  });
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xf4f9ff });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78, metalness: 0.25 });
  const yellowCraneMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.34,
    metalness: 0.42,
  });

  // Back wall + wide open sunny bay doorway
  const backWallLeft = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 0.3), wallMat);
  backWallLeft.position.set(-10.5, 5.5, -11.5);
  group.add(backWallLeft);

  const backWallRight = new THREE.Mesh(new THREE.BoxGeometry(16, 11, 0.3), wallMat);
  backWallRight.position.set(10.5, 5.5, -11.5);
  group.add(backWallRight);

  const backWallTop = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.2, 0.3), wallMat);
  backWallTop.position.set(0, 8.4, -11.5);
  group.add(backWallTop);

  // Bright outdoor sky visible through bay doorway
  const outdoorBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 5.8),
    new THREE.MeshBasicMaterial({ color: 0xe6f2ff })
  );
  outdoorBackdrop.position.set(0, 2.9, -11.75);
  group.add(outdoorBackdrop);

  // High sunlit clerestory windows on back wall
  for (const wx of [-9, -5.2, 5.2, 9]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.5), windowMat);
    win.position.set(wx, 6.2, -11.3);
    group.add(win);
  }

  // Right & far-left walls with windows
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 11, 30), wallMat);
    sideWall.position.set(side * 16.5, 5.5, 1.5);
    group.add(sideWall);

    for (let wz = -8; wz <= 6; wz += 4.6) {
      const sw = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 1.6), windowMat);
      sw.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
      sw.position.set(side * 16.28, 6.0, wz);
      group.add(sw);
    }
  }

  // Structural H-columns along bays
  for (const side of [-1, 1]) {
    for (let cz = -10.8; cz <= 8; cz += 4.7) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 10.6, 0.42), steelColMat);
      col.position.set(side * 15.6, 5.3, cz);
      group.add(col);
    }
    // Crane runway girder along length of bay
    const runway = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 26), new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.55, metalness: 0.55 }));
    runway.position.set(side * 15.2, 6.85, 0.5);
    group.add(runway);
  }

  // Ceiling roof deck + glowing skylights + steel trusses
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(36, 30), roofMat);
  roof.rotation.x = Math.PI / 2;
  roof.position.set(0, 10.6, 1.5);
  group.add(roof);

  for (let sz = -9; sz <= 6; sz += 4.7) {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(31.5, 0.36, 0.28), steelColMat);
    truss.position.set(0, 9.6, sz);
    group.add(truss);

    const skylight = new THREE.Mesh(new THREE.PlaneGeometry(22, 0.9), windowMat);
    skylight.rotation.x = Math.PI / 2;
    skylight.position.set(0, 10.52, sz + 2.3);
    group.add(skylight);
  }

  // Slowly rolling yellow overhead bridge crane high in the background
  const craneBridge = new THREE.Group();
  craneBridge.position.set(0, 7.35, -7.2);
  const girderF = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.58, 0.42), yellowCraneMat);
  girderF.position.z = 0.45;
  const girderB = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.58, 0.42), yellowCraneMat);
  girderB.position.z = -0.45;
  craneBridge.add(girderF, girderB);

  const trolley = new THREE.Group();
  trolley.position.set(2.2, 0.1, 0);
  const tBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.46, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 })
  );
  trolley.add(tBox);
  const hookCable = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8),
    new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.85, roughness: 0.25 })
  );
  hookCable.position.y = -0.9;
  trolley.add(hookCable);
  const hookBlock = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.22), yellowCraneMat);
  hookBlock.position.y = -1.78;
  trolley.add(hookBlock);
  craneBridge.add(trolley);
  group.add(craneBridge);

  // Yellow-black hazard safety strip framing main floor aisle
  const floorStripe = new THREE.Mesh(
    new THREE.PlaneGeometry(0.24, 18),
    new THREE.MeshBasicMaterial({ map: stripeTex, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  floorStripe.rotation.x = -Math.PI / 2;
  floorStripe.position.set(-1.35, 0.015, -2);
  group.add(floorStripe);

  if (includeSideProps) {
    // Shiny steel coils & stacked beams in background matching reference video!
    const coilMat = new THREE.MeshStandardMaterial({
      color: 0xb8c2cc,
      roughness: 0.26,
      metalness: 0.86,
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x5c6670,
      roughness: 0.44,
      metalness: 0.72,
    });

    for (let i = 0; i < 4; i++) {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.82, 24), coilMat);
      coil.rotation.z = Math.PI / 2;
      coil.position.set(-6.8 + i * 1.1, 0.86, -8.5);
      coil.castShadow = true;
      group.add(coil);

      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.86, 16),
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.7 })
      );
      core.rotation.z = Math.PI / 2;
      core.position.copy(coil.position);
      group.add(core);
    }

    // Background steel slabs on far right
    for (let row = 0; row < 4; row++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 2.2), slabMat);
      slab.position.set(7.2, 0.14 + row * 0.32, -8.2);
      slab.castShadow = true;
      group.add(slab);
    }
    for (let row = 0; row < 3; row++) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.34, 0.42), slabMat);
      beam.position.set(-4.6, 0.17 + row * 0.38, -5.8);
      beam.castShadow = true;
      group.add(beam);
    }
  }

  // Sunlit drifting dust motes for living cinematic atmosphere
  const moteCount = 65;
  const motePos = new Float32Array(moteCount * 3);
  const moteSpeed = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 14;
    motePos[i * 3 + 1] = 0.8 + Math.random() * 6.5;
    motePos[i * 3 + 2] = -6 + Math.random() * 12;
    moteSpeed[i] = 0.2 + Math.random() * 0.35;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({ color: 0xfffbe0, size: 0.055, transparent: true, opacity: 0.52 })
  );
  group.add(motes);

  return {
    group,
    update: (t: number) => {
      craneBridge.position.z = -7.2 + Math.sin(t * 0.22) * 2.2;
      trolley.position.x = 1.8 + Math.cos(t * 0.31) * 3.4;
      hookBlock.rotation.z = Math.sin(t * 1.1) * 0.08;

      const attr = moteGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        let y = attr.getY(i) + moteSpeed[i] * 0.008;
        let x = attr.getX(i) + Math.sin(t * 0.4 + i) * 0.002;
        if (y > 7.4) y = 0.8;
        if (x > 7.5) x = -7.5;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;
    },
  };
}

/**
 * Bright sunlit outdoor Indonesian steel-yard horizon for stockpile / gantry / road scenes.
 */
export function buildOutdoorStockyardBackdrop(): WarehouseBackdrop {
  const group = new THREE.Group();
  const shedMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.72, metalness: 0.25 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.5, metalness: 0.45 });
  const treeMat = new THREE.MeshStandardMaterial({ color: 0x2f6e3a, roughness: 0.9 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b3a24, roughness: 0.92 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.7 });

  // Distant industrial warehouse buildings along horizon
  for (const [bx, bz, bw, bh, bd] of [
    [-12, -16, 14, 7.5, 6],
    [12, -18, 16, 8.2, 6],
    [0, -22, 12, 6.2, 5],
  ] as const) {
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), shedMat);
    bldg.position.set(bx, bh / 2, bz);
    group.add(bldg);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.6, 0.5, bd + 0.6), roofMat);
    roof.position.set(bx, bh + 0.2, bz);
    group.add(roof);
  }

  // Distant steel yard stacks for depth
  for (let i = 0; i < 4; i++) {
    const stack = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.35, 3.2), steelMat);
    stack.position.set(-7.5 + i * 5.2, 0.675, -10.5);
    group.add(stack);
  }

  // Tropical industrial perimeter trees (adds realism & scale)
  for (const tx of [-17, -4.5, 4.8, 17]) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.2, 8), trunkMat);
    trunk.position.set(tx, 1.1, -13.2);
    group.add(trunk);
    const crown = new THREE.Mesh(new THREE.SphereGeometry(1.5, 12, 10), treeMat);
    crown.position.set(tx, 3.1, -13.2);
    crown.scale.set(1.2, 0.9, 1.0);
    group.add(crown);
  }

  // Subtle soft drifting clouds high in daylight sky
  const clouds: THREE.Mesh[] = [];
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.72 });
  for (let i = 0; i < 4; i++) {
    const cloud = new THREE.Mesh(new THREE.SphereGeometry(2.2, 12, 10), cloudMat);
    cloud.scale.set(2.8, 0.65, 1.0);
    cloud.position.set(-14 + i * 9.5, 11.5 + (i % 2) * 1.4, -22);
    group.add(cloud);
    clouds.push(cloud);
  }

  return {
    group,
    update: (t: number) => {
      clouds.forEach((c, i) => {
        c.position.x = ((-18 + i * 10 + t * (0.28 + i * 0.04)) % 42) - 21;
      });
    },
  };
}
