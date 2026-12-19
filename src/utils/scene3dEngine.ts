import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COMPANY_LOGO_URL } from '../data/defaultScenes';

export const ENGINE_W = 1280;
export const ENGINE_H = 720;

const _vecA = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e2733';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle concrete grain
  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 7},${v + 16})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid
  ctx.strokeStyle = '#131a23';
  ctx.lineWidth = 3;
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
  tex.repeat.set(12, 12);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHazardStripeTexture(colorA = '#dc2626', colorB = '#18181b'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = colorB;
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = colorA;
  for (let x = -64; x < 320; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 32, 64);
    ctx.lineTo(x + 64, 0);
    ctx.lineTo(x + 32, 0);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLabelSprite(text: string, bg: string, fg = '#ffffff', w = 256, h = 64): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set((w / 100) * 0.72, (h / 100) * 0.72, 1);
  sprite.renderOrder = 10;
  return sprite;
}

function buildWorkerModel(
  helmetLogoTex: THREE.Texture | null,
  withPpe: boolean
): {
  group: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  head: THREE.Group;
} {
  const group = new THREE.Group();

  // Materials matching exact PT TTRI uniform request
  const creamShirtMat = new THREE.MeshStandardMaterial({
    color: withPpe ? 0xede2c8 : 0x64748b,
    roughness: 0.78,
    metalness: 0.02,
  });
  const silverReflMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.22,
    metalness: 0.72,
    emissive: 0x334155,
    emissiveIntensity: 0.2,
  });
  const redVestMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.58,
    metalness: 0.05,
  });
  const limeReflMat = new THREE.MeshStandardMaterial({
    color: 0xa3e635,
    roughness: 0.35,
    metalness: 0.25,
    emissive: 0x4d7c0f,
    emissiveIntensity: 0.35,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.85,
    metalness: 0.04,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.5,
    metalness: 0.15,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd9a077,
    roughness: 0.65,
    metalness: 0.02,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: withPpe ? 0x475569 : 0xd9a077,
    roughness: 0.65,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.28,
    metalness: 0.12,
  });

  // Legs & steel-toe boots (grounded at y = 0)
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.72, 16), pantsMat);
    leg.position.set(side * 0.14, 0.44, 0);
    leg.castShadow = true;
    group.add(leg);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.32), bootMat);
    boot.position.set(side * 0.14, 0.06, 0.05);
    boot.castShadow = true;
    group.add(boot);
  }

  // Torso (bright cream work shirt)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.62, 18), creamShirtMat);
  torso.position.y = 1.09;
  torso.castShadow = true;
  group.add(torso);

  if (withPpe) {
    // Vivid red safety vest over cream shirt
    const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.298, 0.268, 0.56, 18), redVestMat);
    vest.position.y = 1.09;
    vest.castShadow = true;
    group.add(vest);

    // Waist neon lime-green & silver reflective bands
    for (const yOff of [0.92, 1.06]) {
      const greenBand = new THREE.Mesh(new THREE.CylinderGeometry(0.288 + (yOff - 0.92) * 0.04, 0.284 + (yOff - 0.92) * 0.04, 0.055, 18), limeReflMat);
      greenBand.position.y = yOff;
      group.add(greenBand);

      const silverBand = new THREE.Mesh(new THREE.CylinderGeometry(0.292 + (yOff - 0.92) * 0.04, 0.289 + (yOff - 0.92) * 0.04, 0.025, 18), silverReflMat);
      silverBand.position.y = yOff;
      group.add(silverBand);
    }

    // Vertical shoulder reflective strips
    for (const side of [-1, 1]) {
      const vStrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.02), limeReflMat);
      vStrip.position.set(side * 0.14, 1.24, 0.282);
      group.add(vStrip);
      const vStripB = vStrip.clone();
      vStripB.position.z = -0.282;
      group.add(vStripB);
    }
  }

  // Arms (pivoted at shoulder)
  const makeArm = (side: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 1.32, 0);

    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.078, 0.52, 14), creamShirtMat);
    upper.position.y = -0.24;
    upper.castShadow = true;
    pivot.add(upper);

    if (withPpe) {
      const sleeveRefl = new THREE.Mesh(new THREE.CylinderGeometry(0.089, 0.085, 0.045, 14), silverReflMat);
      sleeveRefl.position.y = -0.3;
      pivot.add(sleeveRefl);
    }

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 14), gloveMat);
    hand.position.y = -0.52;
    pivot.add(hand);

    group.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Head group
  const head = new THREE.Group();
  head.position.y = 1.62;
  group.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 20), skinMat);
  cranium.castShadow = true;
  head.add(cranium);

  // Eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), eyeMat);
    eye.position.set(side * 0.085, 0.02, 0.215);
    head.add(eye);
  }

  // Simple smile
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.012, 8, 16, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x7c2d12 })
  );
  smile.position.set(0, -0.06, 0.215);
  smile.rotation.z = Math.PI;
  head.add(smile);

  if (withPpe) {
    // Clear safety glasses
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      roughness: 0.1,
      metalness: 0.2,
      transparent: true,
      opacity: 0.42,
    });
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.095, 0.04), glassMat);
    visor.position.set(0, 0.025, 0.235);
    head.add(visor);

    // Yellow safety hard hat helmet
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.265, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.58),
      helmetMat
    );
    dome.position.y = 0.04;
    dome.castShadow = true;
    head.add(dome);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.295, 0.032, 24), helmetMat);
    brim.position.set(0, 0.03, 0.03);
    head.add(brim);

    // Front logo badge on helmet
    const badgeMat = helmetLogoTex
      ? new THREE.MeshBasicMaterial({ map: helmetLogoTex })
      : new THREE.MeshBasicMaterial({ color: 0x00c4c4 });
    const badgeBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.145, 0.145),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    badgeBg.position.set(0, 0.17, 0.235);
    badgeBg.rotation.x = -0.34;
    head.add(badgeBg);

    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.125, 0.125), badgeMat);
    badge.position.set(0, 0.17, 0.238);
    badge.rotation.x = -0.34;
    head.add(badge);
  } else {
    // Simple hair cap when not wearing helmet
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.245, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5),
      new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.9 })
    );
    hair.position.y = 0.02;
    head.add(hair);
  }

  return { group, leftArm, rightArm, head };
}

function buildTruckModel(cabColor = 0xeab308): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  beacon: THREE.Mesh;
} {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.5 });
  const cabMat = new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.35, metalness: 0.25 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.15, metalness: 0.65 });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.28, 3.8), bodyMat);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;
  group.add(chassis);

  // Rear flatbed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.2, 2.55), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6, metalness: 0.55 }));
  bed.position.set(0, 0.76, -0.58);
  bed.castShadow = true;
  bed.receiveShadow = true;
  group.add(bed);

  // Front cab
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.12, 1.18), cabMat);
  cab.position.set(0, 1.24, 1.25);
  cab.castShadow = true;
  group.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.48, 0.06), glassMat);
  windshield.position.set(0, 1.42, 1.85);
  group.add(windshield);

  // Side warning lights / tail lights
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.1 });
  for (const s of [-0.72, 0.72]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), tailMat);
    tail.position.set(s, 0.66, -1.89);
    group.add(tail);
  }

  // Amber beacon on roof
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.6 });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 14), beaconMat);
  beacon.position.set(0, 1.88, 1.25);
  group.add(beacon);

  // Wheels (grounded y=0)
  const wheelZ = [-1.25, -0.35, 1.22];
  for (const z of wheelZ) {
    for (const s of [-0.88, 0.88]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 18), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(s, 0.38, z);
      wheel.castShadow = true;
      group.add(wheel);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 12), rimMat);
      rim.rotation.z = Math.PI / 2;
      rim.position.set(s, 0.38, z);
      group.add(rim);

      wheels.push(wheel);
    }
  }

  return { group, wheels, beacon };
}

function buildDangerRing(radius: number, color = 0xef4444): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, radius - 0.18), radius, 48), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

function buildDangerDisc(radius: number, color = 0xef4444, opacity = 0.18): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

interface RuleRig {
  root: THREE.Group;
  update: (t: number) => void;
  camPos: [number, number, number];
  lookAt: [number, number, number];
}

export class GP3DSceneEngine {
  public readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rigs: Map<string, RuleRig> = new Map();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private activeId = 'rule-01';
  private helmetLogoTex: THREE.Texture | null = null;
  private readonly floorTex: THREE.CanvasTexture;
  private readonly stripeTex: THREE.CanvasTexture;

  constructor() {
    const isSoftwareGl = detectSoftwareGl();
    this.canvas = document.createElement('canvas');
    this.canvas.width = ENGINE_W;
    this.canvas.height = ENGINE_H;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(ENGINE_W, ENGINE_H, false);
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f1722);
    this.scene.fog = new THREE.Fog(0x0f1722, 16, 36);

    // Mandatory studio environment map via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    // Camera framed for 16:9 widescreen with subject clearly on the RIGHT side
    this.camera = new THREE.PerspectiveCamera(40, ENGINE_W / ENGINE_H, 0.1, 80);

    // Warm/cool 3-point lighting rig
    const hemi = new THREE.HemisphereLight(0xa5d8ff, 0x1e293b, 0.95);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1d6, 2.1);
    key.position.set(8, 12, 9);
    key.castShadow = !isSoftwareGl;
    if (key.castShadow) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -10;
      key.shadow.camera.right = 10;
      key.shadow.camera.top = 10;
      key.shadow.camera.bottom = -10;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.9);
    rim.position.set(-8, 6, -7);
    this.scene.add(rim);

    // Shared industrial concrete ground floor
    this.floorTex = createFloorTexture();
    this.floorTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.stripeTex = createHazardStripeTexture('#ef4444', '#18181b');
    this.disposables.push(this.floorTex, this.stripeTex);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 50),
      new THREE.MeshStandardMaterial({
        map: this.floorTex,
        roughness: 0.88,
        metalness: 0.08,
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle background steel columns for factory depth
    const colMat = new THREE.MeshStandardMaterial({ color: 0x243040, roughness: 0.6, metalness: 0.5 });
    for (let x = -12; x <= 14; x += 6.5) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9, 0.45), colMat);
      col.position.set(x, 4.5, -8.5);
      this.scene.add(col);
    }
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 14),
      new THREE.MeshStandardMaterial({ color: 0x15202e, roughness: 0.92, metalness: 0.05 })
    );
    backWall.position.set(0, 7, -9.2);
    this.scene.add(backWall);

    // Load PT TTRI company logo texture onto helmet badges
    const loader = new THREE.TextureLoader();
    loader.load(COMPANY_LOGO_URL, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.helmetLogoTex = tex;
      this.disposables.push(tex);
      // Rebuild rigs with real logo on helmets
      this.rebuildRigs();
    });

    this.rebuildRigs();
  }

  private rebuildRigs() {
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.root);
    }
    this.rigs.clear();

    const builders: Record<string, () => RuleRig> = {
      'rule-01': () => this.createRule01Apd(),
      'rule-02': () => this.createRule02TruckClimb(),
      'rule-03': () => this.createRule03Crane5m(),
      'rule-04': () => this.createRule04Stockpile1m(),
      'rule-05': () => this.createRule05HotBillet(),
      'rule-06': () => this.createRule06TiltedStack(),
      'rule-07': () => this.createRule07BilletLayers(),
      'rule-08': () => this.createRule08GrinderSparks(),
      'rule-09': () => this.createRule09BlindSpot(),
      'rule-10': () => this.createRule10RoundBillet(),
      'sk-01': () => this.createSk01NeatStack(),
      'sk-02': () => this.createSk02VehicleDistance(),
      'sk-03': () => this.createSk03Gantry5m(),
      'sk-04': () => this.createSk04SlabRackStable(),
      'sk-05': () => this.createSk05RackFrontClear(),
      'sk-06': () => this.createSk06CrossLane(),
      'sk-07': () => this.createSk07NoOverheadLoad(),
      'sk-08': () => this.createSk08SignalmanReady(),
      'sk-09': () => this.createSk09Grinding3m(),
    };

    for (const [id, fn] of Object.entries(builders)) {
      const rig = fn();
      rig.root.visible = id === this.activeId;
      this.scene.add(rig.root);
      this.rigs.set(id, rig);
    }
  }

  // Rule 01: Wajib APD Lengkap (Tanpa APD Dilarang Masuk)
  private createRule01Apd(): RuleRig {
    const root = new THREE.Group();

    const unsafeZone = buildDangerDisc(1.25, 0xef4444, 0.2);
    unsafeZone.position.x = -1.25;
    root.add(unsafeZone);
    const unsafeRing = buildDangerRing(1.25, 0xef4444);
    unsafeRing.position.x = -1.25;
    root.add(unsafeRing);

    const safeZone = buildDangerDisc(1.25, 0x22c55e, 0.2);
    safeZone.position.x = 1.45;
    root.add(safeZone);
    const safeRing = buildDangerRing(1.25, 0x22c55e);
    safeRing.position.x = 1.45;
    root.add(safeRing);

    const badWorker = buildWorkerModel(this.helmetLogoTex, false);
    badWorker.group.position.set(-1.25, 0, 0);
    root.add(badWorker.group);

    const goodWorker = buildWorkerModel(this.helmetLogoTex, true);
    goodWorker.group.position.set(1.45, 0, 0);
    root.add(goodWorker.group);

    // Floating red X barrier in front of non-APD worker
    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.14, 0.1),
      new THREE.MeshStandardMaterial({ map: this.stripeTex, roughness: 0.4 })
    );
    barrier.position.set(-1.25, 1.05, 0.95);
    root.add(barrier);

    const lblNo = createLabelSprite('TANPA APD', '#dc2626', '#ffffff', 240, 56);
    lblNo.position.set(-1.25, 2.55, 0);
    root.add(lblNo);

    const lblOk = createLabelSprite('APD LENGKAP', '#16a34a', '#ffffff', 256, 56);
    lblOk.position.set(1.45, 2.55, 0);
    root.add(lblOk);

    return {
      root,
      camPos: [-1.45, 2.8, 7.6],
      lookAt: [-1.6, 1.15, 0],
      update: (t) => {
        unsafeRing.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
        safeRing.scale.setScalar(1 + Math.sin(t * 2.5) * 0.04);
        badWorker.head.rotation.y = Math.sin(t * 5) * 0.25;
        badWorker.leftArm.rotation.z = -0.35;
        badWorker.rightArm.rotation.z = 0.35;
        goodWorker.rightArm.rotation.z = 1.9 + Math.sin(t * 4) * 0.2;
        goodWorker.head.rotation.y = Math.sin(t * 1.4) * 0.12;
        barrier.position.y = 1.05 + Math.sin(t * 3) * 0.06;
      },
    };
  }

  // Rule 02: Dilarang Naik ke Atas Kendaraan untuk Inspeksi
  private createRule02TruckClimb(): RuleRig {
    const root = new THREE.Group();
    const truck = buildTruckModel(0x3b82f6);
    truck.group.position.set(0.3, 0, -0.3);
    truck.group.rotation.y = -0.55;
    root.add(truck.group);

    // Steel billet cargo on truck bed
    const cargoMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.78 });
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 2.1), cargoMat);
        b.position.set(col * 0.5, 0.98 + row * 0.24, -0.58);
        b.castShadow = true;
        truck.group.add(b);
      }
    }

    // Unsafe worker wobbling on top of truck cargo
    const climber = buildWorkerModel(this.helmetLogoTex, true);
    climber.group.scale.setScalar(0.88);
    climber.group.position.set(0.05, 1.32, -0.55);
    truck.group.add(climber.group);

    const warnRing = buildDangerRing(1.5, 0xef4444);
    warnRing.position.set(0.1, 1.34, -0.55);
    truck.group.add(warnRing);

    // Safe inspector on ground
    const inspector = buildWorkerModel(this.helmetLogoTex, true);
    inspector.group.position.set(2.35, 0, 1.05);
    inspector.group.rotation.y = -0.8;
    root.add(inspector.group);

    const safePad = buildDangerDisc(0.8, 0x22c55e, 0.25);
    safePad.position.set(2.35, 0.02, 1.05);
    root.add(safePad);

    const lblTop = createLabelSprite('DILARANG NAIK', '#dc2626', '#ffffff', 280, 56);
    lblTop.position.set(0.15, 3.65, -0.35);
    root.add(lblTop);

    return {
      root,
      camPos: [-1.8, 3.6, 8.2],
      lookAt: [-1.45, 1.45, 0],
      update: (t) => {
        climber.group.rotation.z = Math.sin(t * 4.5) * 0.14;
        climber.leftArm.rotation.z = -1.2 + Math.sin(t * 6) * 0.35;
        climber.rightArm.rotation.z = 1.2 - Math.sin(t * 6) * 0.35;
        warnRing.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
        truck.beacon.scale.setScalar(1 + Math.sin(t * 8) * 0.15);
        inspector.rightArm.rotation.x = -0.75 + Math.sin(t * 2.5) * 0.12;
      },
    };
  }

  // Rule 03: Jalur & Bawah Crane Radius 5 Meter
  private createRule03Crane5m(): RuleRig {
    const root = new THREE.Group();
    const yellowSteel = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.35 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.72 });

    // Overhead crane gantry columns + bridge
    for (const x of [-2.4, 3.6]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.2, 0.32), darkSteel);
      post.position.set(x, 2.6, -1.6);
      post.castShadow = true;
      root.add(post);

      const postF = post.clone();
      postF.position.z = 1.8;
      root.add(postF);

      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 4.2), darkSteel);
      rail.position.set(x, 5.1, 0.1);
      root.add(rail);
    }

    const craneBridge = new THREE.Group();
    craneBridge.position.set(0, 5.3, 0);
    const girder = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.42, 0.55), yellowSteel);
    girder.castShadow = true;
    craneBridge.add(girder);
    root.add(craneBridge);

    // Trolley + swaying suspended billet load
    const trolley = new THREE.Group();
    trolley.position.set(0.6, -0.25, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.72), darkSteel);
    trolley.add(box);
    craneBridge.add(trolley);

    const hoistPivot = new THREE.Group();
    hoistPivot.position.y = -0.15;
    trolley.add(hoistPivot);

    const cableMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 });
    for (const s of [-0.28, 0.28]) {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.8, 8), cableMat);
      cable.position.set(s, -1.4, 0);
      hoistPivot.add(cable);
    }

    const load = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 0.48, 0.9),
      new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.82 })
    );
    load.position.set(0, -2.95, 0);
    load.castShadow = true;
    hoistPivot.add(load);

    // Pulsing 5m radius danger zone projected directly below crane load
    const zoneDisc = buildDangerDisc(2.25, 0xef4444, 0.24);
    root.add(zoneDisc);
    const zoneRing = buildDangerRing(2.25, 0xef4444);
    root.add(zoneRing);
    const lbl5m = createLabelSprite('RADIUS 5 METER', '#dc2626', '#ffffff', 290, 56);
    lbl5m.position.set(0.6, 0.95, 2.15);
    root.add(lbl5m);

    // Worker stepping outside the 5m zone
    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(3.15, 0, 0.9);
    worker.group.rotation.y = -1.1;
    root.add(worker.group);

    return {
      root,
      camPos: [-1.8, 4.1, 9.6],
      lookAt: [-1.6, 2.0, 0],
      update: (t) => {
        const swayX = Math.sin(t * 0.9) * 1.15;
        trolley.position.x = 0.6 + swayX;
        hoistPivot.rotation.z = Math.cos(t * 1.8) * 0.08;
        zoneDisc.position.x = 0.6 + swayX;
        zoneRing.position.x = 0.6 + swayX;
        zoneRing.scale.setScalar(0.95 + Math.sin(t * 4) * 0.07);
        lbl5m.position.x = 0.6 + swayX;
        worker.rightArm.rotation.z = 1.65 + Math.sin(t * 3) * 0.15;
      },
    };
  }

  // Rule 04: Stockpile — Dilarang Istirahat 1 Meter dari Jalur Crane
  private createRule04Stockpile1m(): RuleRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.3 });

    // Long crane rail along Z axis
    const railBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    railBase.position.set(0.1, 0.07, 0);
    root.add(railBase);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 14), steelMat);
    railTop.position.set(0.1, 0.2, 0);
    root.add(railTop);

    // 1-meter red striped exclusion band beside rail
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 11.5),
      new THREE.MeshBasicMaterial({ map: this.stripeTex, transparent: true, opacity: 0.75 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0.9, 0.025, 0);
    root.add(strip);

    // Rolling gantry crane wheel bogie
    const bogie = new THREE.Group();
    bogie.position.set(0.1, 0.28, -3);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 2.2), yellowMat);
    beam.position.y = 0.48;
    beam.castShadow = true;
    bogie.add(beam);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 3.8, 0.55), yellowMat);
    leg.position.set(-0.15, 2.45, 0);
    leg.castShadow = true;
    bogie.add(leg);
    for (const wz of [-0.65, 0.65]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 18), steelMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(0, 0.2, wz);
      bogie.add(wheel);
    }
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 0.18, 12),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.5 })
    );
    beacon.position.set(0.32, 0.85, 0.9);
    bogie.add(beacon);
    root.add(bogie);

    // Worker standing safely >1m away
    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(2.35, 0, 1.4);
    worker.group.rotation.y = -1.2;
    root.add(worker.group);

    const lbl = createLabelSprite('ZONA BAHAYA 1 METER', '#dc2626', '#ffffff', 320, 56);
    lbl.position.set(0.95, 1.15, 2.6);
    root.add(lbl);

    return {
      root,
      camPos: [-2.0, 3.3, 8.2],
      lookAt: [-1.1, 1.2, 0.3],
      update: (t) => {
        bogie.position.z = Math.sin(t * 0.85) * 2.8;
        beacon.scale.setScalar(1 + Math.sin(t * 10) * 0.25);
        worker.head.rotation.y = Math.sin(t * 1.2) * 0.35;
        this.stripeTex.offset.x = t * 0.5;
      },
    };
  }

  // Rule 05: Dilarang Menyentuh atau Menginjak Billet Panas
  private createRule05HotBillet(): RuleRig {
    const root = new THREE.Group();
    const glowMaterials: THREE.MeshStandardMaterial[] = [];

    // Row of glowing red-hot steel slab billets
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x450a0a,
        emissive: 0xff4500,
        emissiveIntensity: 1.5,
        roughness: 0.45,
        metalness: 0.55,
      });
      glowMaterials.push(mat);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.38, 3.3), mat);
      slab.position.set((i - 1) * 1.32 + 0.65, 0.26, -0.3);
      slab.castShadow = true;
      root.add(slab);
    }

    const heatLight = new THREE.PointLight(0xff5a1f, 4.5, 9);
    heatLight.position.set(0.65, 1.2, -0.3);
    root.add(heatLight);

    // Rising heat-shimmer spark particles
    const count = 90;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 0.65 + (Math.random() - 0.5) * 3.5;
      positions[i * 3 + 1] = 0.3 + Math.random() * 2.5;
      positions[i * 3 + 2] = -0.3 + (Math.random() - 0.5) * 3.0;
      speeds[i] = 0.6 + Math.random() * 1.2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const pMat = new THREE.PointsMaterial({ color: 0xfdba74, size: 0.09, transparent: true, opacity: 0.85 });
    const particles = new THREE.Points(pGeo, pMat);
    root.add(particles);

    const warnRing = buildDangerRing(2.45, 0xff4500);
    warnRing.position.set(0.65, 0.03, -0.3);
    root.add(warnRing);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(3.25, 0, 1.15);
    worker.group.rotation.y = -1.2;
    root.add(worker.group);

    const lbl = createLabelSprite('SUHU TINGGI · BAHAYA', '#ea580c', '#ffffff', 320, 56);
    lbl.position.set(0.65, 2.2, -0.3);
    root.add(lbl);

    return {
      root,
      camPos: [-1.8, 3.2, 8.2],
      lookAt: [-1.2, 1.0, 0],
      update: (t) => {
        const pulse = 1.25 + Math.sin(t * 3.5) * 0.45;
        heatLight.intensity = 3.5 + Math.sin(t * 4) * 1.3;
        for (const m of glowMaterials) m.emissiveIntensity = pulse;
        const pos = pGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < count; i++) {
          let y = pos.getY(i) + speeds[i] * 0.025;
          if (y > 2.9) y = 0.35;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
        worker.rightArm.rotation.z = 1.8;
      },
    };
  }

  // Rule 06: Dilarang Mendekati Susunan Tumpukan Baja Miring
  private createRule06TiltedStack(): RuleRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.78 });
    const warnMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.35, emissive: 0x7f1d1d, emissiveIntensity: 0.35 });

    const leanGroup = new THREE.Group();
    leanGroup.position.set(0.55, 0, -0.2);
    for (let i = 0; i < 6; i++) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.34, 2.6),
        i >= 4 ? warnMat : steelMat
      );
      slab.position.set(i * 0.16, 0.17 + i * 0.36, 0);
      slab.rotation.z = -0.05 * i;
      slab.castShadow = true;
      leanGroup.add(slab);
    }
    root.add(leanGroup);

    const dropZone = buildDangerDisc(2.2, 0xef4444, 0.24);
    dropZone.position.set(2.1, 0.02, -0.2);
    root.add(dropZone);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-1.35, 0, 1.3);
    worker.group.rotation.y = 0.9;
    root.add(worker.group);

    const lbl = createLabelSprite('RISIKO ROBOH!', '#dc2626', '#ffffff', 260, 56);
    lbl.position.set(1.25, 3.05, -0.2);
    root.add(lbl);

    return {
      root,
      camPos: [-1.8, 3.0, 8.2],
      lookAt: [-1.25, 1.25, 0],
      update: (t) => {
        leanGroup.rotation.z = -0.08 - Math.abs(Math.sin(t * 2.2)) * 0.07;
        dropZone.scale.setScalar(0.95 + Math.sin(t * 4.5) * 0.06);
        worker.rightArm.rotation.z = 1.9 + Math.sin(t * 4) * 0.1;
      },
    };
  }

  // Rule 07: Batas Susunan Inspeksi Billet Papan & Balok (4 susun 180x180, 5 susun 150x150)
  private createRule07BilletLayers(): RuleRig {
    const root = new THREE.Group();
    const safeMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4, metalness: 0.65 });
    const overMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.4 });
    const overMeshes: THREE.Mesh[] = [];

    // Left stack: 180x180 (6 layers — top 2 RED!)
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 2.2), i >= 4 ? overMat : safeMat);
      m.position.set(-0.35, 0.17 + i * 0.36, -0.2);
      m.castShadow = true;
      root.add(m);
      if (i >= 4) overMeshes.push(m);
    }

    // Right stack: 150x150 (7 layers — top 2 RED!)
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 2.2), i >= 5 ? overMat : safeMat);
      m.position.set(1.65, 0.14 + i * 0.3, -0.2);
      m.castShadow = true;
      root.add(m);
      if (i >= 5) overMeshes.push(m);
    }

    // Horizontal limit bar at safe height
    const limitBarA = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 0.045, 2.35),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    limitBarA.position.set(-0.35, 1.44, -0.2);
    root.add(limitBarA);

    const limitBarB = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.045, 2.35),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    limitBarB.position.set(1.65, 1.5, -0.2);
    root.add(limitBarB);

    const lblA = createLabelSprite('180×180 MAKS 4', '#1d4ed8', '#ffffff', 280, 56);
    lblA.position.set(-0.35, 2.85, -0.2);
    root.add(lblA);

    const lblB = createLabelSprite('150×150 MAKS 5', '#1d4ed8', '#ffffff', 280, 56);
    lblB.position.set(1.65, 2.85, -0.2);
    root.add(lblB);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(3.2, 0, 1.1);
    worker.group.rotation.y = -0.9;
    root.add(worker.group);

    return {
      root,
      camPos: [-1.8, 3.3, 8.6],
      lookAt: [-1.25, 1.35, 0],
      update: (t) => {
        const blink = 0.35 + Math.abs(Math.sin(t * 4)) * 0.75;
        overMat.emissiveIntensity = blink;
        limitBarA.scale.x = 1 + Math.sin(t * 3) * 0.05;
        limitBarB.scale.x = 1 + Math.sin(t * 3) * 0.05;
        worker.head.rotation.x = -0.18 + Math.sin(t * 2) * 0.1;
      },
    };
  }

  // Rule 08: Mesin Gurinda — Percikan Terak > 3 Meter
  private createRule08GrinderSparks(): RuleRig {
    const root = new THREE.Group();

    // Steel billet block being ground
    const billet = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.78, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.78 })
    );
    billet.position.set(-0.9, 0.39, -0.2);
    billet.castShadow = true;
    root.add(billet);

    // Angle grinder tool + spinning wheel
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.8, roughness: 0.3 })
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.set(-0.35, 0.92, -0.2);
    root.add(disc);

    // Red 3-meter spark danger fan wedge
    const fanGeo = new THREE.CircleGeometry(3.2, 24, -0.45, 0.9);
    const fan = new THREE.Mesh(
      fanGeo,
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    fan.rotation.x = -Math.PI / 2;
    fan.position.set(-0.35, 0.03, -0.2);
    root.add(fan);

    // Continuous spark particle spray cone
    const sparkCount = 160;
    const posArr = new Float32Array(sparkCount * 3);
    const velArr = new Float32Array(sparkCount * 3);
    const lifeArr = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      lifeArr[i] = Math.random();
      velArr[i * 3] = 2.6 + Math.random() * 2.8;
      velArr[i * 3 + 1] = 0.2 + Math.random() * 1.4;
      velArr[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
      posArr[i * 3] = -0.3;
      posArr[i * 3 + 1] = 0.9;
      posArr[i * 3 + 2] = -0.2;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const sparks = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({ color: 0xfde047, size: 0.1, transparent: true, opacity: 0.95 })
    );
    root.add(sparks);

    const sparkLight = new THREE.PointLight(0xfbbf24, 3.5, 6);
    sparkLight.position.set(-0.15, 0.95, -0.2);
    root.add(sparkLight);

    // Safe worker positioned beyond 3m line
    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(3.25, 0, -0.1);
    worker.group.rotation.y = -Math.PI / 2;
    root.add(worker.group);

    const safeRing = buildDangerRing(0.8, 0x22c55e);
    safeRing.position.set(3.25, 0.03, -0.1);
    root.add(safeRing);

    const lbl = createLabelSprite('JARAK AMAN > 3M', '#dc2626', '#ffffff', 300, 56);
    lbl.position.set(1.25, 2.2, -0.2);
    root.add(lbl);

    return {
      root,
      camPos: [-1.8, 3.2, 8.2],
      lookAt: [-1.1, 1.0, 0],
      update: (t) => {
        disc.rotation.z = t * 18;
        sparkLight.intensity = 2.8 + Math.sin(t * 25) * 1.1;
        const pos = sparkGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sparkCount; i++) {
          lifeArr[i] += 0.032;
          if (lifeArr[i] > 1) lifeArr[i] = 0;
          const lt = lifeArr[i];
          const x = -0.3 + velArr[i * 3] * lt;
          const y = Math.max(0.05, 0.9 + velArr[i * 3 + 1] * lt - 1.9 * lt * lt);
          const z = -0.2 + velArr[i * 3 + 2] * lt;
          pos.setXYZ(i, x, y, z);
        }
        pos.needsUpdate = true;
        worker.rightArm.rotation.z = 1.6;
      },
    };
  }

  // Rule 09: Area Titik Buta (Blind Spot) Kendaraan Mundur
  private createRule09BlindSpot(): RuleRig {
    const root = new THREE.Group();
    const truck = buildTruckModel(0xf59e0b);
    truck.group.rotation.y = -Math.PI / 2;
    truck.group.position.set(0.4, 0, -0.2);
    root.add(truck.group);

    // Swept red blind spot wedge pointing strictly behind truck (-Z in local space)
    const wedge = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 28, Math.PI / 2 - 0.58, 1.16),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    );
    wedge.rotation.x = -Math.PI / 2;
    wedge.position.set(0, 0.03, -1.9);
    truck.group.add(wedge);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(3.25, 0, 1.7);
    worker.group.rotation.y = -1.2;
    root.add(worker.group);

    const lbl = createLabelSprite('TITIK BUTA MUNDUR', '#dc2626', '#ffffff', 320, 56);
    lbl.position.set(1.65, 2.55, -0.2);
    root.add(lbl);

    return {
      root,
      camPos: [-1.8, 3.8, 8.6],
      lookAt: [-1.05, 1.0, 0],
      update: (t) => {
        const shift = Math.sin(t * 1.1) * 0.65;
        truck.group.position.x = 0.25 + shift;
        for (const w of truck.wheels) w.rotation.x = -shift * 2.4;
        truck.beacon.scale.setScalar(1 + Math.sin(t * 9) * 0.2);
        (wedge.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.abs(Math.sin(t * 4)) * 0.28;
      },
    };
  }

  // Rule 10: Billet Bulat Tanpa Pengganjal & Menginjak Billet
  private createRule10RoundBillet(): RuleRig {
    const root = new THREE.Group();
    const billetMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.34, metalness: 0.85 });

    // Grounded round billet base row
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.8, 24), billetMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(-0.2 + i * 0.78, 0.38, -0.2);
      b.castShadow = true;
      root.add(b);
    }

    // Upper billet that rolls outward because chock/pengganjal is missing!
    const rollingBillet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 2.8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.72 })
    );
    rollingBillet.rotation.x = Math.PI / 2;
    rollingBillet.position.set(1.0, 1.04, -0.2);
    rollingBillet.castShadow = true;
    root.add(rollingBillet);

    // Missing chock warning slot indicator on floor
    const missingChock = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 2.9),
      new THREE.MeshBasicMaterial({ color: 0xef4444, wireframe: true })
    );
    missingChock.position.set(1.9, 0.12, -0.2);
    root.add(missingChock);

    const dangerRoll = buildDangerDisc(1.5, 0xef4444, 0.22);
    dangerRoll.position.set(2.2, 0.025, -0.2);
    root.add(dangerRoll);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-1.35, 0, 1.2);
    worker.group.rotation.y = 0.8;
    root.add(worker.group);

    const lbl = createLabelSprite('TANPA PENGGANJAL!', '#dc2626', '#ffffff', 320, 56);
    lbl.position.set(1.15, 2.35, -0.2);
    root.add(lbl);

    return {
      root,
      camPos: [-1.8, 3.0, 7.8],
      lookAt: [-1.2, 0.9, 0],
      update: (t) => {
        const cycle = (t * 0.48) % 1;
        let x = 0.96;
        let y = 1.04;
        if (cycle < 0.25) {
          x = 0.96 + cycle * 1.4;
        } else if (cycle < 0.55) {
          const p = (cycle - 0.25) / 0.3;
          x = 1.31 + p * 0.85;
          y = Math.max(0.38, 1.04 - p * p * 0.66);
        } else {
          const p = (cycle - 0.55) / 0.45;
          x = 2.16 + p * 0.9;
          y = 0.38;
        }
        rollingBillet.position.set(x, y, -0.2);
        rollingBillet.rotation.y = cycle * Math.PI * 3;
        worker.rightArm.rotation.z = 1.9 + Math.sin(t * 4) * 0.12;
      },
    };
  }

  // Shisa Kanko helper: blue A-frame steel slab inspection rack matching warehouse photo
  private buildInspectionRack(): THREE.Group {
    const rack = new THREE.Group();
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.45, metalness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 2.2), blueMat);
    base.position.y = 0.11;
    base.castShadow = true;
    rack.add(base);

    for (const x of [-1.05, 0, 1.05]) {
      for (const s of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.14), blueMat);
        post.position.set(x, 0.85, s * 0.34);
        post.rotation.x = s * 0.24;
        post.castShadow = true;
        rack.add(post);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.42), blueMat);
      cap.position.set(x, 1.54, 0);
      rack.add(cap);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.14), blueMat);
    bar.position.set(0, 1.5, 0);
    rack.add(bar);
    return rack;
  }

  // Shisa Kanko 01: Pastikan tumpukan billet rapi, stabil & tidak miring
  private createSk01NeatStack(): RuleRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 });
    const okMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.75 });

    for (const sx of [0.3, 2.9]) {
      for (const tz of [-0.9, 0.9]) {
        const skid = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.22), woodMat);
        skid.position.set(sx, 0.06, tz - 0.6);
        root.add(skid);
      }
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.32, 2.5), steelMat);
          b.position.set(sx - 0.62 + col * 0.62, 0.28 + row * 0.36, -0.6);
          b.castShadow = true;
          b.receiveShadow = true;
          root.add(b);
        }
      }
    }

    // Crisp emerald vertical plumb lines verifying 90° level stack
    const guides: THREE.Mesh[] = [];
    for (const gx of [-0.72, 1.32, 1.88, 3.92]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.0, 0.06), okMat.clone());
      line.position.set(gx, 1.0, 0.7);
      root.add(line);
      guides.push(line);
    }

    const safePad = buildDangerDisc(1.4, 0x22c55e, 0.16);
    safePad.position.set(1.5, 0.025, 2.2);
    root.add(safePad);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(1.5, 0, 2.2);
    worker.group.rotation.y = Math.PI - 0.22;
    root.add(worker.group);

    const lbl = createLabelSprite('TIDAK MIRING · AMAN!', '#16a34a', '#ffffff', 340, 56);
    lbl.position.set(1.6, 2.55, -0.6);
    root.add(lbl);

    return {
      root,
      camPos: [-1.4, 3.0, 7.6],
      lookAt: [-0.8, 1.05, 0.0],
      update: (t) => {
        // Signature Shisa Kanko point-and-call gesture
        worker.rightArm.rotation.x = -2.05 + Math.sin(t * 2.8) * 0.14;
        worker.rightArm.rotation.z = -0.15;
        worker.head.rotation.x = -0.22 + Math.sin(t * 1.4) * 0.06;
        for (const g of guides) {
          (g.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.abs(Math.sin(t * 2.4)) * 0.45;
        }
      },
    };
  }

  // Shisa Kanko 02: Jaga jarak aman dari kendaraan yang beroperasi / melintas
  private createSk02VehicleDistance(): RuleRig {
    const root = new THREE.Group();
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(2.3, 0.015, 0);
    root.add(road);

    const sepLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 20),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    sepLine.rotation.x = -Math.PI / 2;
    sepLine.position.set(0.15, 0.028, 0);
    root.add(sepLine);

    const safeWalk = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 16),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.22 })
    );
    safeWalk.rotation.x = -Math.PI / 2;
    safeWalk.position.set(-0.9, 0.02, 0);
    root.add(safeWalk);

    const truck = buildTruckModel(0xef4444);
    truck.group.position.set(2.3, 0, -4);
    root.add(truck.group);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-0.75, 0, 1.4);
    worker.group.rotation.y = Math.PI / 2 - 0.15;
    root.add(worker.group);

    const lbl = createLabelSprite('JAGA JARAK KENDARAAN', '#16a34a', '#ffffff', 350, 56);
    lbl.position.set(1.2, 2.75, 0.0);
    root.add(lbl);

    return {
      root,
      camPos: [-2.4, 3.6, 8.8],
      lookAt: [-1.0, 1.0, 0],
      update: (t) => {
        const z = ((t * 2.4) % 16) - 8;
        truck.group.position.z = z;
        for (const w of truck.wheels) w.rotation.x = z * 2.2;
        truck.beacon.scale.setScalar(1 + Math.sin(t * 9) * 0.22);
        worker.rightArm.rotation.x = -1.55 + Math.sin(t * 2.8) * 0.12;
        worker.head.rotation.y = Math.max(-0.5, Math.min(0.6, (z - 1.4) * 0.08));
      },
    };
  }

  // Shisa Kanko 03: Jaga jarak aman minimal 5 meter dari gantry crane
  private createSk03Gantry5m(): RuleRig {
    const root = new THREE.Group();
    const legMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.6 });
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.45, metalness: 0.6 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.85 });

    // Ground rails
    for (const rz of [-2.2, 1.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(16, 0.12, 0.18), railMat);
      rail.position.set(2.0, 0.06, rz);
      root.add(rail);
    }

    // Moving gantry frame
    const gantry = new THREE.Group();
    for (const lz of [-2.2, 1.4]) {
      for (const lx of [-1.2, 1.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.2, 0.28), legMat);
        leg.position.set(lx, 2.6, lz);
        leg.castShadow = true;
        gantry.add(leg);
      }
    }
    const girder = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.55, 4.3), beamMat);
    girder.position.set(0, 5.2, -0.4);
    girder.castShadow = true;
    gantry.add(girder);
    gantry.position.x = 3.2;
    root.add(gantry);

    // 5m safe distance floor bar & emerald zone
    const distBar = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.06, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    distBar.position.set(0.7, 0.05, 1.6);
    root.add(distBar);

    const safeRing = buildDangerRing(1.1, 0x22c55e);
    safeRing.position.set(-0.9, 0.03, 1.6);
    root.add(safeRing);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-0.9, 0, 1.6);
    worker.group.rotation.y = Math.PI / 2 - 0.15;
    root.add(worker.group);

    const lbl = createLabelSprite('JARAK 5M GANTRY AMAN', '#16a34a', '#ffffff', 350, 56);
    lbl.position.set(1.2, 2.3, 1.2);
    root.add(lbl);

    return {
      root,
      camPos: [-2.4, 3.8, 9.8],
      lookAt: [-0.8, 1.8, -0.2],
      update: (t) => {
        const gx = 3.4 + Math.sin(t * 0.65) * 1.1;
        gantry.position.x = gx;
        worker.rightArm.rotation.x = -1.95 + Math.sin(t * 2.5) * 0.12;
        worker.head.rotation.x = -0.2;
        distBar.scale.x = 0.92 + Math.sin(t * 2.2) * 0.08;
      },
    };
  }

  // Shisa Kanko 04: Slab diletakkan aman & stabil di rak inspeksi sebelum inspeksi
  private createSk04SlabRackStable(): RuleRig {
    const root = new THREE.Group();
    const rack = this.buildInspectionRack();
    rack.position.set(1.8, 0, -0.4);
    root.add(rack);

    // Two thick steel slabs safely resting angled inside rack
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.78 });
    for (const s of [-1, 1]) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.28, 0.24), slabMat);
      slab.position.set(1.8, 0.88, -0.4 + s * 0.68);
      slab.rotation.x = s * 0.24;
      slab.castShadow = true;
      slab.receiveShadow = true;
      root.add(slab);
    }

    const okFloor = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 1.92, 48),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    okFloor.rotation.x = -Math.PI / 2;
    okFloor.position.set(1.8, 0.03, -0.4);
    root.add(okFloor);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-0.65, 0, 1.3);
    worker.group.rotation.y = 1.05;
    root.add(worker.group);

    const lbl = createLabelSprite('SLAB STABIL · AMAN!', '#16a34a', '#ffffff', 320, 56);
    lbl.position.set(1.8, 2.35, -0.4);
    root.add(lbl);

    return {
      root,
      camPos: [-2.0, 3.0, 7.6],
      lookAt: [-0.9, 0.95, 0],
      update: (t) => {
        worker.rightArm.rotation.x = -1.7 + Math.sin(t * 2.6) * 0.12;
        worker.head.rotation.x = -0.1;
        (okFloor.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.abs(Math.sin(t * 2.4)) * 0.4;
      },
    };
  }

  // Shisa Kanko 05: Pastikan tidak ada baja di depan rak inspeksi
  private createSk05RackFrontClear(): RuleRig {
    const root = new THREE.Group();
    const rack = this.buildInspectionRack();
    rack.position.set(1.9, 0, -1.2);
    root.add(rack);

    // Swept clean emerald floor clearance rectangle directly in front of rack
    const clearZone = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 2.1),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.25 })
    );
    clearZone.rotation.x = -Math.PI / 2;
    clearZone.position.set(1.9, 0.025, 1.05);
    root.add(clearZone);

    const borderMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    for (const [bx, bz, bw, bd] of [
      [1.9, 0.0, 3.0, 0.1],
      [1.9, 2.1, 3.0, 0.1],
      [0.4, 1.05, 0.1, 2.1],
      [3.4, 1.05, 0.1, 2.1],
    ] as const) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.04, bd), borderMat);
      strip.position.set(bx, 0.04, bz);
      root.add(strip);
    }

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-0.55, 0, 1.2);
    worker.group.rotation.y = 1.48;
    root.add(worker.group);

    const lbl = createLabelSprite('DEPAN RAK BERSIH!', '#16a34a', '#ffffff', 320, 56);
    lbl.position.set(1.9, 2.25, -0.4);
    root.add(lbl);

    return {
      root,
      camPos: [-2.0, 3.2, 7.6],
      lookAt: [-0.85, 0.9, 0.2],
      update: (t) => {
        worker.rightArm.rotation.x = -1.25 + Math.sin(t * 2.4) * 0.14;
        (clearZone.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.abs(Math.sin(t * 2.2)) * 0.2;
      },
    };
  }

  // Shisa Kanko 06: Melintasi jalur kendaraan dengan kondisi aman
  private createSk06CrossLane(): RuleRig {
    const root = new THREE.Group();
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 18),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88 })
    );
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(1.8, 0.015, 0);
    root.add(lane);

    // Zebra crossing stripes
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    for (let x = 0.3; x <= 3.3; x += 0.65) {
      const zBar = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.6), whiteMat);
      zBar.rotation.x = -Math.PI / 2;
      zBar.position.set(x, 0.028, 0.5);
      root.add(zBar);
    }

    // Green clear-sightline scanning bar along vehicle lane
    const scanLine = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.4),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 })
    );
    scanLine.rotation.x = -Math.PI / 2;
    scanLine.position.set(1.8, 0.032, -2);
    root.add(scanLine);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-0.5, 0, 0.5);
    worker.group.rotation.y = Math.PI / 2;
    root.add(worker.group);

    const lbl = createLabelSprite('JALUR DEPAN AMAN', '#16a34a', '#ffffff', 320, 56);
    lbl.position.set(1.8, 2.35, 0.5);
    root.add(lbl);

    return {
      root,
      camPos: [-2.2, 3.4, 8.2],
      lookAt: [-0.9, 0.9, 0.2],
      update: (t) => {
        // Scanning green bar shows clear traffic lane
        scanLine.position.z = -3.8 + ((t * 2.2) % 7.6);
        // Worker looks left-right before stepping forward
        worker.head.rotation.y = Math.sin(t * 1.8) * 0.55;
        worker.rightArm.rotation.x = -1.55 + Math.sin(t * 2.6) * 0.1;
      },
    };
  }

  // Shisa Kanko 07: Tidak ada crane atau beban gantung di atas area inspeksi
  private createSk07NoOverheadLoad(): RuleRig {
    const root = new THREE.Group();
    const beamMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.38, metalness: 0.65 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.72 });

    // Overhead crane rails running high across warehouse
    for (const rx of [-2, 6]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 14), railMat);
      rail.position.set(rx, 5.2, -0.5);
      root.add(rail);
    }

    // Crane bridge parked far back (NOT above inspector!)
    const bridge = new THREE.Group();
    const girder = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.38, 0.48), beamMat);
    girder.position.set(2, 5.05, 0);
    bridge.add(girder);
    const cable = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 1.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8 })
    );
    cable.position.set(3.4, 4.3, 0);
    bridge.add(cable);
    bridge.position.z = -5.5;
    root.add(bridge);

    // Emerald clear sky-cone directly above worker inspection zone
    const clearCone = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.5, 4.8, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false })
    );
    clearCone.position.set(1.2, 2.4, 0.6);
    root.add(clearCone);

    const safeDisc = buildDangerDisc(1.5, 0x22c55e, 0.2);
    safeDisc.position.set(1.2, 0.025, 0.6);
    root.add(safeDisc);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(1.2, 0, 0.6);
    worker.group.rotation.y = 0.25;
    root.add(worker.group);

    const lbl = createLabelSprite('ATAS BEBAS BEBAN!', '#16a34a', '#ffffff', 320, 56);
    lbl.position.set(1.2, 3.8, 0.6);
    root.add(lbl);

    return {
      root,
      camPos: [-1.8, 2.8, 8.8],
      lookAt: [-0.8, 2.1, -0.2],
      update: (t) => {
        // Pointing skyward confirming zero hanging load overhead
        worker.rightArm.rotation.x = -2.65 + Math.sin(t * 2.5) * 0.12;
        worker.head.rotation.x = -0.45;
        bridge.position.z = -5.2 + Math.sin(t * 0.5) * 0.6;
        (clearCone.material as THREE.MeshBasicMaterial).opacity = 0.09 + Math.abs(Math.sin(t * 2.2)) * 0.1;
      },
    };
  }

  // Shisa Kanko 08: Petugas pemberi aba-aba crane telah siap
  private createSk08SignalmanReady(): RuleRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.72 });
    for (let row = 0; row < 2; row++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.34, 1.4), steelMat);
      slab.position.set(1.7, 0.17 + row * 0.38, -2.0);
      slab.castShadow = true;
      root.add(slab);
    }

    // Signalman/rigger standing visibly waving glowing orange batons
    const rigger = buildWorkerModel(this.helmetLogoTex, true);
    rigger.group.position.set(2.3, 0, 0.3);
    rigger.group.rotation.y = -0.5;
    root.add(rigger.group);

    const batonMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xf97316,
      emissiveIntensity: 1.8,
    });
    const batonR = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.48, 12), batonMat);
    batonR.position.set(0, -0.7, 0);
    rigger.rightArm.add(batonR);
    const batonL = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.48, 12), batonMat);
    batonL.position.set(0, -0.7, 0);
    rigger.leftArm.add(batonL);

    const riggerRing = buildDangerRing(0.85, 0x22c55e);
    riggerRing.position.set(2.3, 0.03, 0.3);
    root.add(riggerRing);

    // Inspector pointing to signalman confirming readiness
    const inspector = buildWorkerModel(this.helmetLogoTex, true);
    inspector.group.position.set(-0.3, 0, 1.4);
    inspector.group.rotation.y = 1.2;
    root.add(inspector.group);

    const lbl = createLabelSprite('PEMBERI ABA-ABA SIAP!', '#16a34a', '#ffffff', 350, 56);
    lbl.position.set(2.1, 2.55, 0.3);
    root.add(lbl);

    return {
      root,
      camPos: [-2.0, 3.0, 7.8],
      lookAt: [-0.85, 1.05, 0],
      update: (t) => {
        rigger.rightArm.rotation.z = 2.3 + Math.sin(t * 5.0) * 0.38;
        rigger.leftArm.rotation.z = -2.3 - Math.sin(t * 5.0) * 0.38;
        inspector.rightArm.rotation.x = -1.6 + Math.sin(t * 2.5) * 0.1;
      },
    };
  }

  // Shisa Kanko 09: Personel wajib menjaga jarak 3 meter dari area pengerindaan
  private createSk09Grinding3m(): RuleRig {
    const root = new THREE.Group();
    const table = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.85, 1.3),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.72 })
    );
    table.position.set(2.7, 0.425, -0.3);
    table.castShadow = true;
    root.add(table);

    // Animated grinding sparks flying off billet
    const sparkCount = 24;
    const sparks: Array<{ mesh: THREE.Mesh; speed: number; angle: number; phase: number }> = [];
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
    for (let i = 0; i < sparkCount; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), sparkMat);
      root.add(m);
      sparks.push({
        mesh: m,
        speed: 1.8 + Math.random() * 2.4,
        angle: (Math.random() - 0.5) * 0.9,
        phase: Math.random(),
      });
    }

    // 3m safe distance floor bar & stanchion cones
    const distLine = new THREE.Mesh(
      new THREE.BoxGeometry(2.9, 0.06, 0.2),
      new THREE.MeshBasicMaterial({ color: 0x22c55e })
    );
    distLine.position.set(0.6, 0.04, 0.5);
    root.add(distLine);

    const safeZone = buildDangerDisc(0.95, 0x22c55e, 0.22);
    safeZone.position.set(-0.9, 0.025, 0.5);
    root.add(safeZone);

    const worker = buildWorkerModel(this.helmetLogoTex, true);
    worker.group.position.set(-0.9, 0, 0.5);
    worker.group.rotation.y = Math.PI / 2 - 0.1;
    root.add(worker.group);

    const lbl = createLabelSprite('JARAK 3M GRINDING AMAN', '#16a34a', '#ffffff', 360, 56);
    lbl.position.set(1.2, 2.35, -0.1);
    root.add(lbl);

    return {
      root,
      camPos: [-2.2, 3.0, 8.2],
      lookAt: [-0.8, 1.0, 0],
      update: (t) => {
        for (const s of sparks) {
          const p = (t * 1.45 + s.phase) % 1;
          s.mesh.position.set(
            2.1 - p * s.speed * 0.72,
            1.02 + Math.sin(p * Math.PI) * 0.55 - p * 0.4,
            -0.3 + Math.sin(s.angle) * p * 1.6
          );
          s.mesh.scale.setScalar(1 - p * 0.75);
        }
        worker.rightArm.rotation.x = -1.6 + Math.sin(t * 2.6) * 0.12;
      },
    };
  }

  public hasScene(sceneId: string): boolean {
    return this.rigs.has(sceneId);
  }

  public render(sceneId: string, timeSec: number): HTMLCanvasElement | null {
    const rig = this.rigs.get(sceneId);
    if (!rig) return null;

    if (this.activeId !== sceneId) {
      const prev = this.rigs.get(this.activeId);
      if (prev) prev.root.visible = false;
      rig.root.visible = true;
      this.activeId = sceneId;
    }

    // Subtle smooth cinematic camera drift for moving 3D video feel
    const drift = Math.sin(timeSec * 0.55) * 0.42;
    this.camera.position.set(
      rig.camPos[0] + drift,
      rig.camPos[1] + Math.sin(timeSec * 0.35) * 0.12,
      rig.camPos[2]
    );
    _vecA.set(rig.lookAt[0], rig.lookAt[1], rig.lookAt[2]);
    this.camera.lookAt(_vecA);

    rig.update(timeSec);
    this.renderer.render(this.scene, this.camera);
    return this.canvas;
  }

  public dispose() {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.renderer.dispose();
  }
}
