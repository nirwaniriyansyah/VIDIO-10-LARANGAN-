import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { COMPANY_LOGO_URL } from '../data/defaultScenes';
import {
  buildOutdoorStockyardBackdrop,
  buildSunlitWarehouseBackdrop,
  createBrightConcreteTexture,
  createCorrugatedWallTexture,
  createYellowBlackStripeTexture,
  type WarehouseBackdrop,
} from './warehouseEnv3D';
import {
  buildDetailedWorkerRig,
  updateWorkerAnimation,
  type WorkerRig,
} from './workerRig3D';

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

function createDarkFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1e2733';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 2400; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${v},${v + 7},${v + 16})`;
    ctx.fillRect(x, y, 2, 2);
  }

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

function createLabelSprite(text: string, bg: string, fg = '#ffffff', w = 280, h = 60): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(4, 4, w - 8, h - 8, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set((w / 100) * 0.66, (h / 100) * 0.66, 1);
  sprite.renderOrder = 12;
  return sprite;
}

function buildTruckModel(cabColor = 0xeab308): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  beacon: THREE.Mesh;
} {
  const group = new THREE.Group();
  const wheels: THREE.Mesh[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.52 });
  const cabMat = new THREE.MeshStandardMaterial({ color: cabColor, roughness: 0.3, metalness: 0.3 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.82 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.72 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.28, 3.88), bodyMat);
  chassis.position.set(0, 0.56, 0);
  chassis.castShadow = true;
  group.add(chassis);

  const bed = new THREE.Mesh(
    new THREE.BoxGeometry(1.88, 0.22, 2.58),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.58, metalness: 0.55 })
  );
  bed.position.set(0, 0.76, -0.58);
  bed.castShadow = true;
  bed.receiveShadow = true;
  group.add(bed);

  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.76, 1.14, 1.22), cabMat);
  cab.position.set(0, 1.25, 1.26);
  cab.castShadow = true;
  group.add(cab);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.5, 0.06), glassMat);
  windshield.position.set(0, 1.44, 1.88);
  group.add(windshield);

  // Headlights
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.5,
  });
  for (const s of [-0.62, 0.62]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.06), headMat);
    hl.position.set(s, 0.86, 1.88);
    group.add(hl);
  }

  // Rear tail lights
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.1,
  });
  for (const s of [-0.74, 0.74]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), tailMat);
    tail.position.set(s, 0.66, -1.91);
    group.add(tail);
  }

  // Roof beacon
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.8,
  });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 14), beaconMat);
  beacon.position.set(0, 1.9, 1.26);
  group.add(beacon);

  // Wheels flush at y = 0
  for (const z of [-1.25, -0.35, 1.24]) {
    for (const s of [-0.9, 0.9]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 18), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(s, 0.38, z);
      wheel.castShadow = true;
      group.add(wheel);

      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 12), rimMat);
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
    opacity: 0.55,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(Math.max(0.1, radius - 0.16), radius, 48), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

function buildDangerDisc(radius: number, color = 0xef4444, opacity = 0.2): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.022;
  return mesh;
}

function buildInspectionRack(): THREE.Group {
  const rack = new THREE.Group();
  const blueMat = new THREE.MeshStandardMaterial({ color: 0x1e5ca8, roughness: 0.4, metalness: 0.56 });
  const recessMat = new THREE.MeshStandardMaterial({ color: 0x113666, roughness: 0.68, metalness: 0.42 });
  const basePlateMat = new THREE.MeshStandardMaterial({ color: 0x263547, roughness: 0.66, metalness: 0.52 });
  const lugMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.36, metalness: 0.62 });

  // Thick flat steel base plate flush on floor (y = 0..0.04)
  const floorPlate = new THREE.Mesh(new THREE.BoxGeometry(3.92, 0.04, 1.72), basePlateMat);
  floorPlate.position.y = 0.02;
  floorPlate.receiveShadow = true;
  floorPlate.castShadow = true;
  rack.add(floorPlate);

  // Full-perimeter lower compartmentalized box-girder base skirt (y = 0.04..0.36)
  const beamY = 0.2;
  const beamH = 0.32;
  const frontZ = 0.62;
  const backZ = -0.62;
  const rackLen = 3.74;

  for (const zPos of [frontZ, backZ]) {
    for (const fy of [0.055, 0.345]) {
      const flange = new THREE.Mesh(new THREE.BoxGeometry(rackLen, 0.036, 0.36), blueMat);
      flange.position.set(0, fy, zPos);
      flange.castShadow = true;
      flange.receiveShadow = true;
      rack.add(flange);
    }
    const web = new THREE.Mesh(new THREE.BoxGeometry(rackLen - 0.08, beamH - 0.06, 0.05), recessMat);
    web.position.set(0, beamY, zPos + (zPos > 0 ? -0.12 : 0.12));
    rack.add(web);
    for (let i = 0; i <= 9; i++) {
      const rx = -rackLen / 2 + (rackLen / 9) * i;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.044, beamH - 0.05, 0.32), blueMat);
      rib.position.set(rx, beamY, zPos);
      rib.castShadow = true;
      rack.add(rib);
    }
  }

  // Tall full-height compartmentalized boxed END-WALL frames (left & right ends) with open central window
  for (const ex of [-1.72, 1.72]) {
    const endDepth = 1.6;
    const endThick = 0.3;
    const outerSign = ex > 0 ? 1 : -1;

    // Lower base skirt along end wall
    for (const fy of [0.055, 0.345]) {
      const eBaseFlange = new THREE.Mesh(new THREE.BoxGeometry(endThick, 0.036, endDepth), blueMat);
      eBaseFlange.position.set(ex, fy, 0);
      eBaseFlange.castShadow = true;
      rack.add(eBaseFlange);
    }
    for (let k = 0; k <= 4; k++) {
      const rz = -endDepth / 2 + (endDepth / 4) * k;
      const eBaseRib = new THREE.Mesh(new THREE.BoxGeometry(endThick - 0.02, beamH - 0.05, 0.044), blueMat);
      eBaseRib.position.set(ex, beamY, rz);
      rack.add(eBaseRib);
    }
    const eBaseWeb = new THREE.Mesh(new THREE.BoxGeometry(0.05, beamH - 0.06, endDepth - 0.08), recessMat);
    eBaseWeb.position.set(ex - outerSign * 0.11, beamY, 0);
    rack.add(eBaseWeb);

    // Top horizontal row of square stiffener cells spanning full end depth (y = 1.06..1.32)
    for (const ty of [1.075, 1.305]) {
      const tFlange = new THREE.Mesh(new THREE.BoxGeometry(endThick, 0.036, endDepth), blueMat);
      tFlange.position.set(ex, ty, 0);
      tFlange.castShadow = true;
      rack.add(tFlange);
    }
    for (let k = 0; k <= 4; k++) {
      const rz = -endDepth / 2 + (endDepth / 4) * k;
      const tRib = new THREE.Mesh(new THREE.BoxGeometry(endThick - 0.02, 0.22, 0.044), blueMat);
      tRib.position.set(ex, 1.19, rz);
      rack.add(tRib);
    }
    const tWeb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.21, endDepth - 0.08), recessMat);
    tWeb.position.set(ex - outerSign * 0.11, 1.19, 0);
    rack.add(tWeb);

    // Left & right vertical stacked shelf-cell columns flanking the open central rectangular window (y = 0.36..1.06)
    for (const colZ of [-0.62, 0.62]) {
      for (const sideOff of [-0.17, 0.17]) {
        const vWall = new THREE.Mesh(new THREE.BoxGeometry(endThick, 0.72, 0.038), blueMat);
        vWall.position.set(ex, 0.71, colZ + sideOff);
        vWall.castShadow = true;
        rack.add(vWall);
      }
      const vBack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.34), recessMat);
      vBack.position.set(ex - outerSign * 0.11, 0.71, colZ);
      rack.add(vBack);
      for (let s = 1; s <= 3; s++) {
        const sy = 0.36 + (0.7 / 4) * s;
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(endThick - 0.02, 0.032, 0.34), blueMat);
        shelf.position.set(ex, sy, colZ);
        rack.add(shelf);
      }
    }
  }

  // Rear horizontal upper H-beam connecting both end walls and all 3 buttresses (y = 1.04..1.32)
  const backBeamZ = -0.62;
  for (const fy of [1.06, 1.305]) {
    const uFlange = new THREE.Mesh(new THREE.BoxGeometry(3.64, 0.04, 0.34), blueMat);
    uFlange.position.set(0, fy, backBeamZ);
    uFlange.castShadow = true;
    rack.add(uFlange);
  }
  const uWeb = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.23, 0.06), recessMat);
  uWeb.position.set(0, 1.18, backBeamZ);
  rack.add(uWeb);

  // Triangular sloping buttress cheek profile (in XY before rotating into YZ plane)
  const gussetShape = new THREE.Shape();
  gussetShape.moveTo(-0.68, 0.36); // front base edge (maps to +z)
  gussetShape.lineTo(0.72, 0.36);  // rear base edge (maps to -z)
  gussetShape.lineTo(0.72, 1.32);  // rear top edge
  gussetShape.lineTo(0.42, 1.32);  // top flat lip
  gussetShape.closePath();

  const cheekGeo = new THREE.ExtrudeGeometry(gussetShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  cheekGeo.translate(0, 0, -0.02);
  cheekGeo.rotateY(Math.PI / 2);

  // 3 massive chunky royal-blue triangular buttresses with solid cheeks + recessed stepped horizontal shelf cavities
  for (const x of [-1.42, 0, 1.42]) {
    for (const cx of [-0.14, 0.14]) {
      const cheek = new THREE.Mesh(cheekGeo, blueMat);
      cheek.position.set(x + cx, 0, 0);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      rack.add(cheek);
    }

    // Sloping recessed inner web & stepped horizontal shelf ribs inside the triangular buttress cavity
    const innerBack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.94, 0.045), recessMat);
    innerBack.position.set(x, 0.84, -0.58);
    rack.add(innerBack);
    for (let s = 1; s <= 4; s++) {
      const sy = 0.36 + (0.94 / 5) * s;
      const frac = (sy - 0.36) / 0.96;
      const frontEdgeZ = 0.68 - frac * (0.68 + 0.42);
      const shelfDepth = Math.max(0.18, frontEdgeZ - -0.62);
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, shelfDepth), blueMat);
      shelf.position.set(x, sy, -0.62 + shelfDepth / 2);
      shelf.castShadow = true;
      rack.add(shelf);
    }

    // Compact chunky vertical lifting-lug saddle block flush along top edge (y = 1.32..1.46)
    const lugBlock = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.34), lugMat);
    lugBlock.position.set(x, 1.37, backBeamZ);
    lugBlock.castShadow = true;
    rack.add(lugBlock);

    const lugEye = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 16, Math.PI), lugMat);
    lugEye.position.set(x, 1.41, backBeamZ);
    lugEye.rotation.y = Math.PI / 2;
    rack.add(lugEye);
  }

  // Welded steel lifting padeye lugs on the lower front flange
  for (const lx of [-1.52, -0.71, 0.71, 1.52]) {
    const lug = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.016, 8, 16, Math.PI), lugMat);
    lug.position.set(lx, 0.365, frontZ);
    lug.rotation.y = Math.PI / 2;
    rack.add(lug);
  }

  return rack;
}

function buildSafetyCone(x: number, z: number): THREE.Group {
  const cone = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.06, 0.38),
    new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.8 })
  );
  base.position.y = 0.03;
  cone.add(base);

  const body = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.56, 14),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 })
  );
  body.position.y = 0.34;
  body.castShadow = true;
  cone.add(body);

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.092, 0.1, 14),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x94a3b8, emissiveIntensity: 0.25 })
  );
  band.position.y = 0.36;
  cone.add(band);

  cone.position.set(x, 0, z);
  return cone;
}

type SceneTheme = 'dark' | 'warehouse-day' | 'outdoor-day';

interface SceneRig {
  root: THREE.Group;
  theme: SceneTheme;
  update: (t: number, audioLevel: number, durationSec: number) => void;
  camPos: [number, number, number];
  lookAt: [number, number, number];
  driftAmp?: number;
}

export class GP3DSceneEngine {
  public readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly rigs: Map<string, SceneRig> = new Map();
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private activeId = 'sk-intro';
  private activeTheme: SceneTheme = 'warehouse-day';
  private helmetLogoTex: THREE.Texture | null = null;

  private readonly darkFloorTex: THREE.CanvasTexture;
  private readonly brightFloorTex: THREE.CanvasTexture;
  private readonly wallTex: THREE.CanvasTexture;
  private readonly redStripeTex: THREE.CanvasTexture;
  private readonly yellowStripeTex: THREE.CanvasTexture;

  private readonly darkFloorMat: THREE.MeshStandardMaterial;
  private readonly brightFloorMat: THREE.MeshStandardMaterial;
  private readonly floorMesh: THREE.Mesh;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly keyLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly darkBackdropGroup: THREE.Group;
  private readonly warehouseBackdrop: WarehouseBackdrop;
  private readonly outdoorBackdrop: WarehouseBackdrop;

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
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcde2f5);
    this.scene.fog = new THREE.Fog(0xcde2f5, 22, 48);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(40, ENGINE_W / ENGINE_H, 0.1, 80);

    // 3-point warm/cool lighting rig tuned per scene theme
    this.hemiLight = new THREE.HemisphereLight(0xf0f8ff, 0x94a3b8, 1.35);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff6e0, 2.3);
    this.keyLight.position.set(8, 13, 10);
    this.keyLight.castShadow = !isSoftwareGl;
    if (this.keyLight.castShadow) {
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.left = -11;
      this.keyLight.shadow.camera.right = 11;
      this.keyLight.shadow.camera.top = 11;
      this.keyLight.shadow.camera.bottom = -11;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.025;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.75);
    this.rimLight.position.set(-8, 7, -6);
    this.scene.add(this.rimLight);

    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.darkFloorTex = createDarkFloorTexture();
    this.darkFloorTex.anisotropy = maxAniso;
    this.brightFloorTex = createBrightConcreteTexture();
    this.brightFloorTex.anisotropy = maxAniso;
    this.wallTex = createCorrugatedWallTexture();
    this.wallTex.anisotropy = maxAniso;
    this.redStripeTex = createHazardStripeTexture('#ef4444', '#18181b');
    this.yellowStripeTex = createYellowBlackStripeTexture();
    this.disposables.push(
      this.darkFloorTex,
      this.brightFloorTex,
      this.wallTex,
      this.redStripeTex,
      this.yellowStripeTex
    );

    this.darkFloorMat = new THREE.MeshStandardMaterial({
      map: this.darkFloorTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.brightFloorMat = new THREE.MeshStandardMaterial({
      map: this.brightFloorTex,
      roughness: 0.78,
      metalness: 0.1,
    });

    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), this.brightFloorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    // 1. Dark factory backdrop for 10 Larangan
    this.darkBackdropGroup = new THREE.Group();
    const colMat = new THREE.MeshStandardMaterial({ color: 0x243040, roughness: 0.6, metalness: 0.5 });
    for (let x = -12; x <= 14; x += 6.5) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.45, 9, 0.45), colMat);
      col.position.set(x, 4.5, -8.5);
      this.darkBackdropGroup.add(col);
    }
    const backWall = new THREE.Mesh(
      new THREE.PlaneGeometry(50, 14),
      new THREE.MeshStandardMaterial({ color: 0x15202e, roughness: 0.92, metalness: 0.05 })
    );
    backWall.position.set(0, 7, -9.2);
    this.darkBackdropGroup.add(backWall);
    this.scene.add(this.darkBackdropGroup);

    // 2. Bright sunlit steel warehouse backdrop for indoor Shisa Kanko scenes
    this.warehouseBackdrop = buildSunlitWarehouseBackdrop(this.wallTex, this.yellowStripeTex, true);
    this.scene.add(this.warehouseBackdrop.group);

    // 3. Bright sunlit outdoor stockyard backdrop for outdoor Shisa Kanko scenes
    this.outdoorBackdrop = buildOutdoorStockyardBackdrop();
    this.scene.add(this.outdoorBackdrop.group);

    // Load PT TTRI logo texture for helmet shield & vest patch
    const loader = new THREE.TextureLoader();
    loader.load(COMPANY_LOGO_URL, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      this.helmetLogoTex = tex;
      this.disposables.push(tex);
      this.rebuildRigs();
    });

    this.rebuildRigs();
    this.applyTheme('warehouse-day');
  }

  private applyTheme(theme: SceneTheme) {
    this.activeTheme = theme;
    this.darkBackdropGroup.visible = theme === 'dark';
    this.warehouseBackdrop.group.visible = theme === 'warehouse-day';
    this.outdoorBackdrop.group.visible = theme === 'outdoor-day';

    if (theme === 'dark') {
      this.floorMesh.material = this.darkFloorMat;
      (this.scene.background as THREE.Color).setHex(0x0f1722);
      this.scene.fog = new THREE.Fog(0x0f1722, 16, 36);
      this.hemiLight.color.setHex(0xa5d8ff);
      this.hemiLight.groundColor.setHex(0x1e293b);
      this.hemiLight.intensity = 0.95;
      this.keyLight.color.setHex(0xfff1d6);
      this.keyLight.intensity = 2.1;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.9;
      this.renderer.toneMappingExposure = 1.15;
    } else if (theme === 'outdoor-day') {
      this.floorMesh.material = this.brightFloorMat;
      (this.scene.background as THREE.Color).setHex(0xcbe2f7);
      this.scene.fog = new THREE.Fog(0xcbe2f7, 22, 50);
      this.hemiLight.color.setHex(0xf0f9ff);
      this.hemiLight.groundColor.setHex(0xc8c3b8);
      this.hemiLight.intensity = 1.45;
      this.keyLight.color.setHex(0xfff8e7);
      this.keyLight.intensity = 2.35;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.65;
      this.renderer.toneMappingExposure = 1.06;
    } else {
      // Bright sunlit steel warehouse
      this.floorMesh.material = this.brightFloorMat;
      (this.scene.background as THREE.Color).setHex(0xdce8f2);
      this.scene.fog = new THREE.Fog(0xdce8f2, 20, 44);
      this.hemiLight.color.setHex(0xf8fafc);
      this.hemiLight.groundColor.setHex(0xa8a29e);
      this.hemiLight.intensity = 1.35;
      this.keyLight.color.setHex(0xfff5e0);
      this.keyLight.intensity = 2.15;
      this.rimLight.color.setHex(0xbae6fd);
      this.rimLight.intensity = 0.8;
      this.renderer.toneMappingExposure = 1.08;
    }
  }

  private rebuildRigs() {
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.root);
    }
    this.rigs.clear();

    const builders: Record<string, () => SceneRig> = {
      // 10 Larangan Divisi Inspeksi QM-GP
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
      // ALL 11 Shisa Kanko scenes (fully animated bright-daylight warehouse & stockyard!)
      'sk-intro': () => this.createSkIntro(),
      'sk-01': () => this.createSk01NeatStack(),
      'sk-02': () => this.createSk02VehicleDistance(),
      'sk-03': () => this.createSk03Gantry5m(),
      'sk-04': () => this.createSk04SlabRackStable(),
      'sk-05': () => this.createSk05RackFrontClear(),
      'sk-06': () => this.createSk06CrossLane(),
      'sk-07': () => this.createSk07NoOverheadLoad(),
      'sk-08': () => this.createSk08SignalmanReady(),
      'sk-09': () => this.createSk09Grinding3m(),
      'sk-closing': () => this.createSkClosing(),
    };

    for (const [id, fn] of Object.entries(builders)) {
      const rig = fn();
      rig.root.visible = id === this.activeId;
      this.scene.add(rig.root);
      this.rigs.set(id, rig);
    }

    const active = this.rigs.get(this.activeId);
    if (active) this.applyTheme(active.theme);
  }

  // ==================== 11 FULLY ANIMATED SHISA KANKO SCENES ====================

  private createSkIntro(): SceneRig {
    const root = new THREE.Group();

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(2.4, 0, -1.8);
    worker.root.rotation.y = -0.3;
    root.add(worker.root);

    // Neat hero billet stack & safety cones framing right side
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.78 });
    for (let row = 0; row < 3; row++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 1.3), steelMat);
      s.position.set(3.2, 0.17 + row * 0.36, -3.4);
      s.castShadow = true;
      root.add(s);
    }
    root.add(buildSafetyCone(-0.2, -1.6));
    root.add(buildSafetyCone(3.4, 0.8));

    const safeRing = buildDangerRing(1.05, 0x10b981);
    safeRing.position.set(0.85, 0.03, 1.0);
    root.add(safeRing);

    const badge = createLabelSprite('SHISA KANKO · AMAN!', '#059669', '#ffffff', 340, 58);
    badge.position.set(1.05, 2.55, 0.5);
    root.add(badge);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-1.45, 2.15, 5.45],
      lookAt: [-0.35, 1.25, 0.2],
      driftAmp: 0.25,
      update: (t, audio) => {
        const walkEnd = 2.6;
        const prog = Math.min(1, t / walkEnd);
        const ease = 1 - Math.pow(1 - prog, 2.4);
        worker.root.position.set(
          THREE.MathUtils.lerp(2.45, 0.92, ease),
          0,
          THREE.MathUtils.lerp(-2.4, 1.05, ease)
        );
        worker.root.rotation.y = THREE.MathUtils.lerp(-0.55, -0.26, ease);
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'walk-intro' });
        safeRing.position.set(worker.root.position.x, 0.03, worker.root.position.z);
        safeRing.scale.setScalar(0.95 + Math.sin(t * 3.0) * 0.08);
        badge.position.set(worker.root.position.x, 2.45 + Math.sin(t * 2.4) * 0.05, worker.root.position.z);
        badge.visible = t > 1.0;
      },
    };
  }

  private createSk01NeatStack(): SceneRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x5c6773, roughness: 0.38, metalness: 0.78 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.9 });

    // Twin neat billet stacks on timber skids
    for (const sx of [0.85, 3.35]) {
      for (const tz of [-1.1, 0.5]) {
        const skid = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.22), woodMat);
        skid.position.set(sx, 0.06, tz - 0.6);
        skid.castShadow = true;
        root.add(skid);
      }
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.3, 2.65), steelMat);
          b.position.set(sx - 0.62 + col * 0.62, 0.27 + row * 0.33, -0.9);
          b.castShadow = true;
          b.receiveShadow = true;
          root.add(b);
        }
      }
    }

    // Animated emerald vertical plumb laser guides verifying 90° level stack
    const laserMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.8 });
    const lasers: THREE.Mesh[] = [];
    for (const gx of [-0.15, 1.85, 2.35, 4.35]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.9, 0.055), laserMat.clone());
      l.position.set(gx, 0.98, 0.45);
      root.add(l);
      lasers.push(l);
    }

    // Moving green level scanner plane sweeping up and down stacks
    const scanBar = new THREE.Mesh(
      new THREE.PlaneGeometry(4.9, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
    );
    scanBar.position.set(2.1, 0.8, 0.5);
    root.add(scanBar);

    const safePad = buildDangerDisc(0.95, 0x10b981, 0.22);
    safePad.position.set(0.35, 0.025, 2.25);
    root.add(safePad);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(0.35, 0, 2.25);
    worker.root.rotation.y = Math.PI - 0.55;
    root.add(worker.root);

    const lbl = createLabelSprite('TIDAK MIRING · AMAN!', '#059669', '#ffffff', 350, 56);
    lbl.position.set(2.05, 2.35, -0.4);
    root.add(lbl);

    return {
      root,
      theme: 'outdoor-day',
      camPos: [-1.85, 2.45, 6.2],
      lookAt: [-0.25, 1.15, 0.2],
      driftAmp: 0.28,
      update: (t, audio) => {
        const sweep = 0.25 + ((Math.sin(t * 1.55) + 1) / 2) * 1.45;
        scanBar.position.y = sweep;
        for (const l of lasers) {
          (l.material as THREE.MeshBasicMaterial).opacity = 0.4 + Math.abs(Math.sin(t * 2.8)) * 0.55;
        }
        worker.root.rotation.y = Math.PI - 0.52 + Math.sin(t * 0.7) * 0.18;
        updateWorkerAnimation(worker, {
          timeSec: t,
          audioLevel: audio,
          action: 'point-target',
          pointElevation: -1.52,
          pointYaw: -0.15,
        });
      },
    };
  }

  private createSk02VehicleDistance(): SceneRig {
    const root = new THREE.Group();
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(4.6, 30),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(2.85, 0.014, 0);
    road.receiveShadow = true;
    root.add(road);

    const sepLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 28),
      new THREE.MeshBasicMaterial({ color: 0xfacc15, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    sepLine.rotation.x = -Math.PI / 2;
    sepLine.position.set(0.58, 0.025, 0);
    root.add(sepLine);

    const safeWalk = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 22),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.26, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    safeWalk.rotation.x = -Math.PI / 2;
    safeWalk.position.set(-0.35, 0.02, 0);
    root.add(safeWalk);

    const truck = buildTruckModel(0xef4444);
    const cargoMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.78 });
    for (let col = -1; col <= 1; col++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.34, 2.2), cargoMat);
      b.position.set(col * 0.52, 1.04, -0.58);
      b.castShadow = true;
      truck.group.add(b);
    }
    truck.group.position.set(2.85, 0, -5);
    root.add(truck.group);

    root.add(buildSafetyCone(0.58, 2.5));
    root.add(buildSafetyCone(0.58, -1.8));

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-0.3, 0, 1.5);
    worker.root.rotation.y = Math.PI / 2 - 0.35;
    root.add(worker.root);

    const lbl = createLabelSprite('JAGA JARAK KENDARAAN', '#059669', '#ffffff', 360, 56);
    lbl.position.set(1.5, 2.75, 0.2);
    root.add(lbl);

    return {
      root,
      theme: 'outdoor-day',
      camPos: [-2.25, 2.6, 6.8],
      lookAt: [-0.25, 1.15, 0.2],
      driftAmp: 0.28,
      update: (t, audio) => {
        const z = ((t * 2.6) % 20) - 10;
        truck.group.position.z = z;
        for (const w of truck.wheels) w.rotation.x = z * 2.2;
        truck.beacon.scale.setScalar(1 + Math.sin(t * 10) * 0.24);
        const trackY = THREE.MathUtils.clamp((1.5 - z) * 0.08, -0.45, 0.55);
        updateWorkerAnimation(worker, {
          timeSec: t,
          audioLevel: audio,
          action: 'caution-hold',
          lookTargetY: trackY,
        });
      },
    };
  }

  private createSk03Gantry5m(): SceneRig {
    const root = new THREE.Group();
    const legMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.42, metalness: 0.62 });
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, roughness: 0.42, metalness: 0.62 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });

    for (const rz of [-2.4, 1.2]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(18, 0.14, 0.2), railMat);
      rail.position.set(2.5, 0.07, rz);
      root.add(rail);
    }

    const gantry = new THREE.Group();
    for (const lz of [-2.4, 1.2]) {
      for (const lx of [-1.25, 1.25]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.4, 0.32), legMat);
        leg.position.set(lx, 2.7, lz);
        leg.castShadow = true;
        gantry.add(leg);
      }
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.42, 0.45), beamMat);
      bogie.position.set(0, 0.34, lz);
      gantry.add(bogie);
    }
    const girder = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.58, 4.4), beamMat);
    girder.position.set(0, 5.4, -0.6);
    girder.castShadow = true;
    gantry.add(girder);

    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 8), railMat);
    cable.position.set(0, 4.0, -0.6);
    gantry.add(cable);
    const hoist = new THREE.Group();
    hoist.position.set(0, 2.85, -0.6);
    const hookBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.3), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 }));
    hoist.add(hookBox);
    gantry.add(hoist);
    gantry.position.x = 3.5;
    root.add(gantry);

    // Animated 5-meter emerald clearance bar & glowing safe ring
    const distBar = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 0.06, 0.24),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    distBar.position.set(1.0, 0.05, 1.55);
    root.add(distBar);

    const safeRing = buildDangerRing(0.95, 0x10b981);
    safeRing.position.set(-0.55, 0.03, 1.55);
    root.add(safeRing);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-0.55, 0, 1.55);
    worker.root.rotation.y = Math.PI / 2 - 0.32;
    root.add(worker.root);

    const lbl = createLabelSprite('JARAK 5M GANTRY AMAN', '#059669', '#ffffff', 360, 56);
    lbl.position.set(1.65, 2.55, 0.8);
    root.add(lbl);

    return {
      root,
      theme: 'outdoor-day',
      camPos: [-2.15, 2.9, 7.6],
      lookAt: [-0.25, 1.55, 0.0],
      driftAmp: 0.3,
      update: (t, audio) => {
        gantry.position.x = 3.6 + Math.sin(t * 0.65) * 1.1;
        hoist.rotation.z = Math.sin(t * 1.8) * 0.14;
        distBar.scale.x = 0.92 + Math.sin(t * 2.5) * 0.09;
        safeRing.scale.setScalar(0.96 + Math.sin(t * 2.6) * 0.06);
        updateWorkerAnimation(worker, {
          timeSec: t,
          audioLevel: audio,
          action: 'point-target',
          pointElevation: -1.85,
          pointYaw: -0.1,
        });
      },
    };
  }

  private createSk04SlabRackStable(): SceneRig {
    const root = new THREE.Group();
    const rack = buildInspectionRack();
    rack.position.set(2.05, 0, -0.35);
    rack.rotation.y = -0.26;
    root.add(rack);

    // Single wide thick steel slab resting low, flat & solidly across the full top of the boxed end walls & 3 buttresses (y = 1.324)
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.48, metalness: 0.78 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(4.28, 0.18, 1.36), slabMat);
    slab.position.set(0, 1.324 + 0.09, -0.02);
    slab.castShadow = true;
    slab.receiveShadow = true;
    rack.add(slab);

    const okRing = buildDangerRing(2.35, 0x10b981);
    okRing.position.set(2.05, 0.032, -0.35);
    root.add(okRing);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-0.35, 0, 1.55);
    worker.root.rotation.y = 0.85;
    root.add(worker.root);

    const lbl = createLabelSprite('SLAB STABIL · AMAN!', '#059669', '#ffffff', 330, 56);
    lbl.position.set(2.05, 2.55, -0.35);
    root.add(lbl);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-1.95, 2.4, 6.9],
      lookAt: [0.1, 1.2, -0.15],
      driftAmp: 0.26,
      update: (t, audio) => {
        (okRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.abs(Math.sin(t * 2.8)) * 0.48;
        okRing.scale.setScalar(0.97 + Math.sin(t * 2.4) * 0.035);
        updateWorkerAnimation(worker, {
          timeSec: t,
          audioLevel: audio,
          action: 'point-target',
          pointElevation: -0.95,
          pointYaw: 0.08,
        });
      },
    };
  }

  private createSk05RackFrontClear(): SceneRig {
    const root = new THREE.Group();
    const rack = buildInspectionRack();
    rack.position.set(2.15, 0, -1.2);
    rack.rotation.y = -0.22;
    root.add(rack);

    const clearZone = new THREE.Mesh(
      new THREE.PlaneGeometry(4.0, 2.2),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.26, polygonOffset: true, polygonOffsetFactor: -1 })
    );
    clearZone.rotation.x = -Math.PI / 2;
    clearZone.position.set(2.15, 0.024, 1.05);
    root.add(clearZone);

    // Sweeping emerald radar bar gliding across clear zone
    const sweepBar = new THREE.Mesh(
      new THREE.PlaneGeometry(3.92, 0.28),
      new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.7 })
    );
    sweepBar.rotation.x = -Math.PI / 2;
    sweepBar.position.set(2.15, 0.035, 0.2);
    root.add(sweepBar);

    const borderMat = new THREE.MeshBasicMaterial({ color: 0xeab308 });
    for (const [bx, bz, bw, bd] of [
      [2.15, -0.05, 4.0, 0.1],
      [2.15, 2.15, 4.0, 0.1],
      [0.15, 1.05, 0.1, 2.2],
      [4.15, 1.05, 0.1, 2.2],
    ] as const) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.04, bd), borderMat);
      strip.position.set(bx, 0.035, bz);
      root.add(strip);
    }

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-0.45, 0, 1.45);
    worker.root.rotation.y = 1.25;
    root.add(worker.root);

    const lbl = createLabelSprite('DEPAN RAK BERSIH!', '#059669', '#ffffff', 330, 56);
    lbl.position.set(2.15, 2.38, -0.65);
    root.add(lbl);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-1.95, 2.65, 6.9],
      lookAt: [0.1, 1.05, 0.15],
      driftAmp: 0.26,
      update: (t, audio) => {
        sweepBar.position.z = 0.05 + ((t * 1.65) % 2.0);
        (clearZone.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.abs(Math.sin(t * 2.5)) * 0.2;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'point-down' });
      },
    };
  }

  private createSk06CrossLane(): SceneRig {
    const root = new THREE.Group();
    const lane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 })
    );
    lane.rotation.x = -Math.PI / 2;
    lane.position.set(2.15, 0.015, 0);
    lane.receiveShadow = true;
    root.add(lane);

    // Zebra crossing stripes
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, polygonOffset: true, polygonOffsetFactor: -1 });
    for (let x = 0.55; x <= 3.75; x += 0.64) {
      const zBar = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 1.65), whiteMat);
      zBar.rotation.x = -Math.PI / 2;
      zBar.position.set(x, 0.025, 0.65);
      root.add(zBar);
    }

    // Animated green clear-sightline wave sweeping down lane
    const scanLine = new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 0.45),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.58 })
    );
    scanLine.rotation.x = -Math.PI / 2;
    scanLine.position.set(2.15, 0.032, -2);
    root.add(scanLine);

    // Distant parked/waiting truck far back safely stopped
    const distantTruck = buildTruckModel(0xf59e0b);
    distantTruck.group.scale.setScalar(0.82);
    distantTruck.group.position.set(2.2, 0, -9.5);
    root.add(distantTruck.group);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-0.25, 0, 0.65);
    worker.root.rotation.y = Math.PI / 2 - 0.15;
    root.add(worker.root);

    const lbl = createLabelSprite('JALUR DEPAN AMAN', '#059669', '#ffffff', 330, 56);
    lbl.position.set(2.05, 2.38, 0.65);
    root.add(lbl);

    return {
      root,
      theme: 'outdoor-day',
      camPos: [-2.15, 2.55, 6.4],
      lookAt: [-0.25, 1.1, 0.2],
      driftAmp: 0.26,
      update: (t, audio) => {
        scanLine.position.z = -5.5 + ((t * 2.4) % 9.2);
        distantTruck.beacon.scale.setScalar(1 + Math.sin(t * 7) * 0.22);
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'cross-check' });
      },
    };
  }

  private createSk07NoOverheadLoad(): SceneRig {
    const root = new THREE.Group();

    // Vertical emerald clear-ceiling safety zone directly above inspector
    const clearCone = new THREE.Mesh(
      new THREE.CylinderGeometry(1.45, 1.45, 5.2, 32, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    clearCone.position.set(1.25, 2.6, 0.9);
    root.add(clearCone);

    const scanRing = buildDangerRing(1.48, 0x10b981);
    scanRing.position.set(1.25, 1.5, 0.9);
    root.add(scanRing);

    const safeDisc = buildDangerDisc(1.45, 0x10b981, 0.22);
    safeDisc.position.set(1.25, 0.025, 0.9);
    root.add(safeDisc);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(1.25, 0, 0.9);
    worker.root.rotation.y = -0.25;
    root.add(worker.root);

    const lbl = createLabelSprite('ATAS BEBAS BEBAN!', '#059669', '#ffffff', 330, 56);
    lbl.position.set(1.25, 3.65, 0.9);
    root.add(lbl);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-1.75, 2.15, 6.4],
      lookAt: [-0.25, 1.85, 0.1],
      driftAmp: 0.28,
      update: (t, audio) => {
        const ringY = 0.2 + ((t * 1.45) % 4.6);
        scanRing.position.y = ringY;
        (clearCone.material as THREE.MeshBasicMaterial).opacity = 0.1 + Math.abs(Math.sin(t * 2.5)) * 0.09;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'point-up' });
      },
    };
  }

  private createSk08SignalmanReady(): SceneRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.44, metalness: 0.74 });
    for (let row = 0; row < 2; row++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.34, 1.45), steelMat);
      slab.position.set(2.35, 0.17 + row * 0.38, -2.0);
      slab.castShadow = true;
      root.add(slab);
    }

    // Animated signalman waving twin glowing orange marshaling wands
    const rigger = buildDetailedWorkerRig(this.helmetLogoTex, true);
    rigger.root.position.set(2.45, 0, -0.15);
    rigger.root.rotation.y = -0.35;
    root.add(rigger.root);

    const batonMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xff6a00,
      emissiveIntensity: 2.2,
    });
    const batonR = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.48, 12), batonMat);
    batonR.position.set(0, -0.26, 0);
    rigger.rightArm.wrist.add(batonR);
    const batonL = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.48, 12), batonMat);
    batonL.position.set(0, -0.26, 0);
    rigger.leftArm.wrist.add(batonL);

    const riggerRing = buildDangerRing(0.85, 0x10b981);
    riggerRing.position.set(2.45, 0.03, -0.15);
    root.add(riggerRing);

    // Foreground inspector pointing confidently toward ready signalman
    const inspector = buildDetailedWorkerRig(this.helmetLogoTex, true);
    inspector.root.position.set(-0.05, 0, 1.65);
    inspector.root.rotation.y = 0.85;
    root.add(inspector.root);

    const lbl = createLabelSprite('PEMBERI ABA-ABA SIAP!', '#059669', '#ffffff', 360, 56);
    lbl.position.set(2.3, 2.58, -0.15);
    root.add(lbl);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-1.95, 2.35, 6.2],
      lookAt: [-0.2, 1.2, 0.2],
      driftAmp: 0.28,
      update: (t, audio) => {
        riggerRing.scale.setScalar(0.95 + Math.sin(t * 3.8) * 0.08);
        batonMat.emissiveIntensity = 1.7 + Math.abs(Math.sin(t * 6.5)) * 0.9;
        updateWorkerAnimation(rigger, { timeSec: t, audioLevel: audio * 0.6, action: 'signal-wands' });
        updateWorkerAnimation(inspector, {
          timeSec: t,
          audioLevel: audio,
          action: 'point-target',
          pointElevation: -1.55,
          pointYaw: 0.0,
        });
      },
    };
  }

  private createSk09Grinding3m(): SceneRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.78 });

    // Workbench & steel billet
    const table = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 1.25), steelMat);
    table.position.set(3.25, 0.425, -0.45);
    table.castShadow = true;
    root.add(table);

    // Grinding technician in dark mask & leather apron
    const grinder = buildDetailedWorkerRig(this.helmetLogoTex, true, true);
    grinder.root.position.set(3.35, 0, -1.35);
    grinder.root.rotation.y = -0.1;
    root.add(grinder.root);

    // Spinning angle grinder disc
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.045, 20),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.4, roughness: 0.25 })
    );
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(2.85, 0.96, -0.35);
    root.add(wheel);

    // Dynamic warm spark light
    const sparkLight = new THREE.PointLight(0xffb703, 3.8, 7);
    sparkLight.position.set(2.75, 1.05, -0.3);
    root.add(sparkLight);

    // High-energy ballistic golden spark shower
    const sparkCount = 90;
    const posArr = new Float32Array(sparkCount * 3);
    const velArr = new Float32Array(sparkCount * 3);
    const phaseArr = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      phaseArr[i] = Math.random();
      velArr[i * 3] = -(1.6 + Math.random() * 2.1);
      velArr[i * 3 + 1] = 0.2 + Math.random() * 1.25;
      velArr[i * 3 + 2] = (Math.random() - 0.5) * 1.8;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const sparks = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({ color: 0xfde047, size: 0.095, transparent: true, opacity: 0.95 })
    );
    root.add(sparks);

    // Bold 3m yellow-green barrier line + safe floor disc
    const distLine = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.055, 0.18),
      new THREE.MeshBasicMaterial({ color: 0x10b981 })
    );
    distLine.position.set(1.15, 0.04, 0.55);
    root.add(distLine);

    const safeZone = buildDangerDisc(0.9, 0x10b981, 0.24);
    safeZone.position.set(-0.25, 0.025, 0.55);
    root.add(safeZone);

    root.add(buildSafetyCone(1.85, 0.55));
    root.add(buildSafetyCone(1.85, -0.95));

    const inspector = buildDetailedWorkerRig(this.helmetLogoTex, true);
    inspector.root.position.set(-0.25, 0, 0.55);
    inspector.root.rotation.y = Math.PI / 2 - 0.25;
    root.add(inspector.root);

    const lbl = createLabelSprite('JARAK 3M GRINDING AMAN', '#059669', '#ffffff', 360, 56);
    lbl.position.set(1.55, 2.38, -0.2);
    root.add(lbl);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-2.05, 2.4, 6.2],
      lookAt: [-0.25, 1.15, -0.1],
      driftAmp: 0.26,
      update: (t, audio) => {
        wheel.rotation.z = t * 24;
        sparkLight.intensity = 2.6 + Math.sin(t * 28) * 1.4;
        const pos = sparkGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sparkCount; i++) {
          const lt = (t * 1.5 + phaseArr[i]) % 1;
          pos.setXYZ(
            i,
            2.82 + velArr[i * 3] * lt * 0.72,
            Math.max(0.05, 0.98 + velArr[i * 3 + 1] * lt - 1.85 * lt * lt),
            -0.35 + velArr[i * 3 + 2] * lt
          );
        }
        pos.needsUpdate = true;
        updateWorkerAnimation(grinder, { timeSec: t, action: 'grinder-work' });
        updateWorkerAnimation(inspector, {
          timeSec: t,
          audioLevel: audio,
          action: 'point-target',
          pointElevation: -1.55,
          pointYaw: -0.05,
        });
      },
    };
  }

  private createSkClosing(): SceneRig {
    const root = new THREE.Group();
    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(1.05, 0, 1.45);
    worker.root.rotation.y = -0.28;
    root.add(worker.root);

    const safeRing = buildDangerRing(1.1, 0x10b981);
    safeRing.position.set(1.05, 0.03, 1.45);
    root.add(safeRing);

    // Subtle rising emerald celebratory sparkles around mascot
    const spCount = 32;
    const spPos = new Float32Array(spCount * 3);
    const spPhase = new Float32Array(spCount);
    for (let i = 0; i < spCount; i++) {
      spPhase[i] = Math.random();
      const ang = (i / spCount) * Math.PI * 2;
      spPos[i * 3] = 1.05 + Math.cos(ang) * (0.9 + Math.random() * 0.7);
      spPos[i * 3 + 1] = 0.2 + Math.random() * 2.5;
      spPos[i * 3 + 2] = 1.45 + Math.sin(ang) * (0.9 + Math.random() * 0.7);
    }
    const spGeo = new THREE.BufferGeometry();
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    const sparkles = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({ color: 0x34d399, size: 0.085, transparent: true, opacity: 0.8 })
    );
    root.add(sparkles);

    const lbl = createLabelSprite('ZERO ACCIDENT · AMAN!', '#059669', '#ffffff', 350, 58);
    lbl.position.set(1.05, 2.58, 1.35);
    root.add(lbl);

    return {
      root,
      theme: 'warehouse-day',
      camPos: [-1.45, 2.1, 5.2],
      lookAt: [-0.25, 1.25, 0.5],
      driftAmp: 0.24,
      update: (t, audio) => {
        safeRing.scale.setScalar(0.96 + Math.sin(t * 3.0) * 0.08);
        const attr = spGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < spCount; i++) {
          const p = (t * 0.35 + spPhase[i]) % 1;
          attr.setY(i, 0.25 + p * 2.8);
        }
        attr.needsUpdate = true;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'thumbs-up' });
      },
    };
  }

  // ==================== 10 LARANGAN SCENES (UPGRADED RIG) ====================

  private createRule01Apd(): SceneRig {
    const root = new THREE.Group();
    const unsafeZone = buildDangerDisc(1.25, 0xef4444, 0.22);
    unsafeZone.position.x = -0.9;
    root.add(unsafeZone);
    const unsafeRing = buildDangerRing(1.25, 0xef4444);
    unsafeRing.position.x = -0.9;
    root.add(unsafeRing);

    const safeZone = buildDangerDisc(1.25, 0x22c55e, 0.22);
    safeZone.position.x = 1.65;
    root.add(safeZone);
    const safeRing = buildDangerRing(1.25, 0x22c55e);
    safeRing.position.x = 1.65;
    root.add(safeRing);

    const badWorker = buildDetailedWorkerRig(this.helmetLogoTex, false);
    badWorker.root.position.set(-0.9, 0, 0);
    root.add(badWorker.root);

    const goodWorker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    goodWorker.root.position.set(1.65, 0, 0);
    root.add(goodWorker.root);

    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(2.0, 0.14, 0.1),
      new THREE.MeshStandardMaterial({ map: this.redStripeTex, roughness: 0.4 })
    );
    barrier.position.set(-0.9, 1.05, 0.95);
    root.add(barrier);

    const lblNo = createLabelSprite('TANPA APD', '#dc2626', '#ffffff', 240, 56);
    lblNo.position.set(-0.9, 2.55, 0);
    root.add(lblNo);

    const lblOk = createLabelSprite('APD LENGKAP', '#16a34a', '#ffffff', 256, 56);
    lblOk.position.set(1.65, 2.55, 0);
    root.add(lblOk);

    return {
      root,
      theme: 'dark',
      camPos: [-1.45, 2.55, 7.2],
      lookAt: [-1.05, 1.2, 0],
      update: (t, audio) => {
        unsafeRing.scale.setScalar(1 + Math.sin(t * 4) * 0.06);
        safeRing.scale.setScalar(1 + Math.sin(t * 2.5) * 0.04);
        barrier.position.y = 1.05 + Math.sin(t * 3) * 0.06;
        updateWorkerAnimation(badWorker, { timeSec: t, action: 'warn-stop' });
        updateWorkerAnimation(goodWorker, { timeSec: t, audioLevel: audio, action: 'thumbs-up' });
      },
    };
  }

  private createRule02TruckClimb(): SceneRig {
    const root = new THREE.Group();
    const truck = buildTruckModel(0x3b82f6);
    truck.group.position.set(0.3, 0, -0.3);
    truck.group.rotation.y = -0.55;
    root.add(truck.group);

    const cargoMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.78 });
    for (let row = 0; row < 2; row++) {
      for (let col = -1; col <= 1; col++) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.22, 2.1), cargoMat);
        b.position.set(col * 0.5, 0.98 + row * 0.24, -0.58);
        b.castShadow = true;
        truck.group.add(b);
      }
    }

    const climber = buildDetailedWorkerRig(this.helmetLogoTex, true);
    climber.root.scale.setScalar(0.86);
    climber.root.position.set(0.05, 1.32, -0.55);
    truck.group.add(climber.root);

    const warnRing = buildDangerRing(1.5, 0xef4444);
    warnRing.position.set(0.1, 1.34, -0.55);
    truck.group.add(warnRing);

    const inspector = buildDetailedWorkerRig(this.helmetLogoTex, true);
    inspector.root.position.set(2.35, 0, 1.05);
    inspector.root.rotation.y = -0.8;
    root.add(inspector.root);

    const safePad = buildDangerDisc(0.85, 0x22c55e, 0.25);
    safePad.position.set(2.35, 0.02, 1.05);
    root.add(safePad);

    const lblTop = createLabelSprite('DILARANG NAIK', '#dc2626', '#ffffff', 280, 56);
    lblTop.position.set(0.15, 3.65, -0.35);
    root.add(lblTop);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 3.4, 8.2],
      lookAt: [-1.15, 1.45, 0],
      update: (t, audio) => {
        warnRing.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
        truck.beacon.scale.setScalar(1 + Math.sin(t * 8) * 0.15);
        updateWorkerAnimation(climber, { timeSec: t, action: 'wobble-danger' });
        updateWorkerAnimation(inspector, { timeSec: t, audioLevel: audio, action: 'warn-stop' });
      },
    };
  }

  private createRule03Crane5m(): SceneRig {
    const root = new THREE.Group();
    const yellowSteel = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.35 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.72 });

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

    const trolley = new THREE.Group();
    trolley.position.set(0.6, -0.25, 0);
    trolley.add(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.72), darkSteel));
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

    const zoneDisc = buildDangerDisc(2.25, 0xef4444, 0.24);
    root.add(zoneDisc);
    const zoneRing = buildDangerRing(2.25, 0xef4444);
    root.add(zoneRing);
    const lbl5m = createLabelSprite('RADIUS 5 METER', '#dc2626', '#ffffff', 290, 56);
    lbl5m.position.set(0.6, 0.95, 2.15);
    root.add(lbl5m);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(3.15, 0, 0.9);
    worker.root.rotation.y = -1.1;
    root.add(worker.root);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 3.9, 9.4],
      lookAt: [-1.2, 2.0, 0],
      update: (t, audio) => {
        const swayX = Math.sin(t * 0.9) * 1.15;
        trolley.position.x = 0.6 + swayX;
        hoistPivot.rotation.z = Math.cos(t * 1.8) * 0.08;
        zoneDisc.position.x = 0.6 + swayX;
        zoneRing.position.x = 0.6 + swayX;
        zoneRing.scale.setScalar(0.95 + Math.sin(t * 4) * 0.07);
        lbl5m.position.x = 0.6 + swayX;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'point-up' });
      },
    };
  }

  private createRule04Stockpile1m(): SceneRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.85 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.3 });

    const railBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.14, 14),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
    );
    railBase.position.set(0.1, 0.07, 0);
    root.add(railBase);
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 14), steelMat);
    railTop.position.set(0.1, 0.2, 0);
    root.add(railTop);

    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 11.5),
      new THREE.MeshBasicMaterial({ map: this.redStripeTex, transparent: true, opacity: 0.75 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0.9, 0.025, 0);
    root.add(strip);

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

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(2.35, 0, 1.4);
    worker.root.rotation.y = -1.2;
    root.add(worker.root);

    const lbl = createLabelSprite('ZONA BAHAYA 1 METER', '#dc2626', '#ffffff', 320, 56);
    lbl.position.set(0.95, 1.15, 2.6);
    root.add(lbl);

    return {
      root,
      theme: 'dark',
      camPos: [-2.0, 3.1, 8.2],
      lookAt: [-0.85, 1.2, 0.3],
      update: (t, audio) => {
        bogie.position.z = Math.sin(t * 0.85) * 2.8;
        beacon.scale.setScalar(1 + Math.sin(t * 10) * 0.25);
        this.redStripeTex.offset.x = t * 0.5;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'caution-hold', lookTargetY: Math.sin(t * 0.85) * 0.4 });
      },
    };
  }

  private createRule05HotBillet(): SceneRig {
    const root = new THREE.Group();
    const glowMaterials: THREE.MeshStandardMaterial[] = [];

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
    root.add(new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xfdba74, size: 0.09, transparent: true, opacity: 0.85 })));

    const warnRing = buildDangerRing(2.45, 0xff4500);
    warnRing.position.set(0.65, 0.03, -0.3);
    root.add(warnRing);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(3.25, 0, 1.15);
    worker.root.rotation.y = -1.2;
    root.add(worker.root);

    const lbl = createLabelSprite('SUHU TINGGI · BAHAYA', '#ea580c', '#ffffff', 320, 56);
    lbl.position.set(0.65, 2.2, -0.3);
    root.add(lbl);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 3.0, 8.2],
      lookAt: [-1.0, 1.0, 0],
      update: (t, audio) => {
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
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'warn-stop' });
      },
    };
  }

  private createRule06TiltedStack(): SceneRig {
    const root = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.42, metalness: 0.78 });
    const warnMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, metalness: 0.35, emissive: 0x7f1d1d, emissiveIntensity: 0.35 });

    const leanGroup = new THREE.Group();
    leanGroup.position.set(0.55, 0, -0.2);
    for (let i = 0; i < 6; i++) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.34, 2.6), i >= 4 ? warnMat : steelMat);
      slab.position.set(i * 0.16, 0.17 + i * 0.36, 0);
      slab.rotation.z = -0.05 * i;
      slab.castShadow = true;
      leanGroup.add(slab);
    }
    root.add(leanGroup);

    const dropZone = buildDangerDisc(2.2, 0xef4444, 0.24);
    dropZone.position.set(2.1, 0.02, -0.2);
    root.add(dropZone);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-1.35, 0, 1.3);
    worker.root.rotation.y = 0.9;
    root.add(worker.root);

    const lbl = createLabelSprite('RISIKO ROBOH!', '#dc2626', '#ffffff', 260, 56);
    lbl.position.set(1.25, 3.05, -0.2);
    root.add(lbl);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 2.9, 8.2],
      lookAt: [-1.0, 1.25, 0],
      update: (t, audio) => {
        leanGroup.rotation.z = -0.08 - Math.abs(Math.sin(t * 2.2)) * 0.07;
        dropZone.scale.setScalar(0.95 + Math.sin(t * 4.5) * 0.06);
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'warn-stop' });
      },
    };
  }

  private createRule07BilletLayers(): SceneRig {
    const root = new THREE.Group();
    const safeMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.4, metalness: 0.65 });
    const overMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.4 });

    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 2.2), i >= 4 ? overMat : safeMat);
      m.position.set(-0.35, 0.17 + i * 0.36, -0.2);
      m.castShadow = true;
      root.add(m);
    }
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.28, 2.2), i >= 5 ? overMat : safeMat);
      m.position.set(1.65, 0.14 + i * 0.3, -0.2);
      m.castShadow = true;
      root.add(m);
    }

    const limitBarA = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.045, 2.35), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    limitBarA.position.set(-0.35, 1.44, -0.2);
    root.add(limitBarA);

    const limitBarB = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.045, 2.35), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    limitBarB.position.set(1.65, 1.5, -0.2);
    root.add(limitBarB);

    const lblA = createLabelSprite('180×180 MAKS 4', '#1d4ed8', '#ffffff', 280, 56);
    lblA.position.set(-0.35, 2.85, -0.2);
    root.add(lblA);
    const lblB = createLabelSprite('150×150 MAKS 5', '#1d4ed8', '#ffffff', 280, 56);
    lblB.position.set(1.65, 2.85, -0.2);
    root.add(lblB);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(3.2, 0, 1.1);
    worker.root.rotation.y = -0.9;
    root.add(worker.root);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 3.1, 8.6],
      lookAt: [-1.0, 1.35, 0],
      update: (t, audio) => {
        overMat.emissiveIntensity = 0.35 + Math.abs(Math.sin(t * 4)) * 0.75;
        limitBarA.scale.x = 1 + Math.sin(t * 3) * 0.05;
        limitBarB.scale.x = 1 + Math.sin(t * 3) * 0.05;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'point-target', pointElevation: -1.75 });
      },
    };
  }

  private createRule08GrinderSparks(): SceneRig {
    const root = new THREE.Group();
    const billet = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.78, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.78 })
    );
    billet.position.set(-0.9, 0.39, -0.2);
    billet.castShadow = true;
    root.add(billet);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xc2410c, emissiveIntensity: 0.8, roughness: 0.3 })
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.set(-0.35, 0.92, -0.2);
    root.add(disc);

    const fan = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 24, -0.45, 0.9),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false })
    );
    fan.rotation.x = -Math.PI / 2;
    fan.position.set(-0.35, 0.03, -0.2);
    root.add(fan);

    const sparkCount = 140;
    const posArr = new Float32Array(sparkCount * 3);
    const velArr = new Float32Array(sparkCount * 3);
    const lifeArr = new Float32Array(sparkCount);
    for (let i = 0; i < sparkCount; i++) {
      lifeArr[i] = Math.random();
      velArr[i * 3] = 2.6 + Math.random() * 2.8;
      velArr[i * 3 + 1] = 0.2 + Math.random() * 1.4;
      velArr[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    root.add(new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xfde047, size: 0.1, transparent: true, opacity: 0.95 })));

    const sparkLight = new THREE.PointLight(0xfbbf24, 3.5, 6);
    sparkLight.position.set(-0.15, 0.95, -0.2);
    root.add(sparkLight);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(3.25, 0, -0.1);
    worker.root.rotation.y = -Math.PI / 2;
    root.add(worker.root);

    const safeRing = buildDangerRing(0.8, 0x22c55e);
    safeRing.position.set(3.25, 0.03, -0.1);
    root.add(safeRing);

    const lbl = createLabelSprite('JARAK AMAN > 3M', '#dc2626', '#ffffff', 300, 56);
    lbl.position.set(1.25, 2.2, -0.2);
    root.add(lbl);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 3.1, 8.2],
      lookAt: [-0.95, 1.0, 0],
      update: (t, audio) => {
        disc.rotation.z = t * 18;
        sparkLight.intensity = 2.8 + Math.sin(t * 25) * 1.1;
        const pos = sparkGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sparkCount; i++) {
          const lt = (t * 1.6 + lifeArr[i]) % 1;
          pos.setXYZ(
            i,
            -0.3 + velArr[i * 3] * lt,
            Math.max(0.05, 0.9 + velArr[i * 3 + 1] * lt - 1.9 * lt * lt),
            -0.2 + velArr[i * 3 + 2] * lt
          );
        }
        pos.needsUpdate = true;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'warn-stop' });
      },
    };
  }

  private createRule09BlindSpot(): SceneRig {
    const root = new THREE.Group();
    const truck = buildTruckModel(0xf59e0b);
    truck.group.rotation.y = -Math.PI / 2;
    truck.group.position.set(0.4, 0, -0.2);
    root.add(truck.group);

    const wedge = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 28, Math.PI / 2 - 0.58, 1.16),
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
    );
    wedge.rotation.x = -Math.PI / 2;
    wedge.position.set(0, 0.03, -1.9);
    truck.group.add(wedge);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(3.25, 0, 1.7);
    worker.root.rotation.y = -1.2;
    root.add(worker.root);

    const lbl = createLabelSprite('TITIK BUTA MUNDUR', '#dc2626', '#ffffff', 320, 56);
    lbl.position.set(1.65, 2.55, -0.2);
    root.add(lbl);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 3.6, 8.6],
      lookAt: [-0.95, 1.0, 0],
      update: (t, audio) => {
        const shift = Math.sin(t * 1.1) * 0.65;
        truck.group.position.x = 0.25 + shift;
        for (const w of truck.wheels) w.rotation.x = -shift * 2.4;
        truck.beacon.scale.setScalar(1 + Math.sin(t * 9) * 0.2);
        (wedge.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.abs(Math.sin(t * 4)) * 0.28;
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'caution-hold', lookTargetY: shift * 0.45 });
      },
    };
  }

  private createRule10RoundBillet(): SceneRig {
    const root = new THREE.Group();
    const billetMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.34, metalness: 0.85 });

    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 2.8, 24), billetMat);
      b.rotation.x = Math.PI / 2;
      b.position.set(-0.2 + i * 0.78, 0.38, -0.2);
      b.castShadow = true;
      root.add(b);
    }

    const rollingBillet = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 2.8, 24),
      new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.3, metalness: 0.72 })
    );
    rollingBillet.rotation.x = Math.PI / 2;
    rollingBillet.position.set(1.0, 1.04, -0.2);
    rollingBillet.castShadow = true;
    root.add(rollingBillet);

    const missingChock = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 2.9),
      new THREE.MeshBasicMaterial({ color: 0xef4444, wireframe: true })
    );
    missingChock.position.set(1.9, 0.12, -0.2);
    root.add(missingChock);

    const dangerRoll = buildDangerDisc(1.5, 0xef4444, 0.22);
    dangerRoll.position.set(2.2, 0.025, -0.2);
    root.add(dangerRoll);

    const worker = buildDetailedWorkerRig(this.helmetLogoTex, true);
    worker.root.position.set(-1.35, 0, 1.2);
    worker.root.rotation.y = 0.8;
    root.add(worker.root);

    const lbl = createLabelSprite('TANPA PENGGANJAL!', '#dc2626', '#ffffff', 320, 56);
    lbl.position.set(1.15, 2.35, -0.2);
    root.add(lbl);

    return {
      root,
      theme: 'dark',
      camPos: [-1.8, 2.9, 7.8],
      lookAt: [-1.0, 0.9, 0],
      update: (t, audio) => {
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
        updateWorkerAnimation(worker, { timeSec: t, audioLevel: audio, action: 'warn-stop' });
      },
    };
  }

  public hasScene(sceneId: string): boolean {
    return this.rigs.has(sceneId);
  }

  public render(
    sceneId: string,
    timeSec: number,
    audioLevel = 0,
    sceneDurationSec = 17
  ): HTMLCanvasElement | null {
    const rig = this.rigs.get(sceneId);
    if (!rig) return null;

    if (this.activeId !== sceneId) {
      const prev = this.rigs.get(this.activeId);
      if (prev) prev.root.visible = false;
      rig.root.visible = true;
      this.activeId = sceneId;
      this.applyTheme(rig.theme);
    } else if (this.activeTheme !== rig.theme) {
      this.applyTheme(rig.theme);
    }

    // Update ambient background animation (rolling overhead crane, dust motes, drifting clouds!)
    if (rig.theme === 'warehouse-day') {
      this.warehouseBackdrop.update(timeSec);
    } else if (rig.theme === 'outdoor-day') {
      this.outdoorBackdrop.update(timeSec);
    }

    const amp = rig.driftAmp ?? 0.36;
    const driftX = Math.sin(timeSec * 0.48) * amp;
    const driftY = Math.sin(timeSec * 0.32) * 0.08;
    this.camera.position.set(rig.camPos[0] + driftX, rig.camPos[1] + driftY, rig.camPos[2]);
    _vecA.set(rig.lookAt[0], rig.lookAt[1], rig.lookAt[2]);
    this.camera.lookAt(_vecA);

    rig.update(timeSec, audioLevel, sceneDurationSec);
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
