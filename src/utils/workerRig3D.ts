import * as THREE from 'three';

export type HandPose = 'open' | 'point' | 'thumbsUp' | 'stop' | 'fist';

export type ExpressionMood = 'smile' | 'focused' | 'callout' | 'alert' | 'grin' | 'neutral';

export type WorkerAction =
  | 'walk-intro'
  | 'point-target'
  | 'point-up'
  | 'point-down'
  | 'caution-hold'
  | 'cross-check'
  | 'signal-wands'
  | 'thumbs-up'
  | 'present-explain'
  | 'wobble-danger'
  | 'warn-stop'
  | 'grinder-work';

export interface ArticulatedArm {
  shoulder: THREE.Group;
  elbow: THREE.Group;
  wrist: THREE.Group;
  fingers: {
    index: THREE.Group;
    middle: THREE.Group;
    ring: THREE.Group;
    pinky: THREE.Group;
    thumb: THREE.Group;
  };
  currentPose: HandPose;
}

export interface ArticulatedLeg {
  hip: THREE.Group;
  knee: THREE.Group;
  ankle: THREE.Group;
}

export interface WorkerRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  leftArm: ArticulatedArm;
  rightArm: ArticulatedArm;
  leftLeg: ArticulatedLeg;
  rightLeg: ArticulatedLeg;
  face: {
    leftLid: THREE.Mesh;
    rightLid: THREE.Mesh;
    leftPupil: THREE.Mesh;
    rightPupil: THREE.Mesh;
    leftBrow: THREE.Mesh;
    rightBrow: THREE.Mesh;
    mouthGroup: THREE.Group;
    mouthOpen: THREE.Mesh;
    teeth: THREE.Mesh;
    tongue: THREE.Mesh;
    smileLip: THREE.Mesh;
    browBaseY: number;
  };
}

export interface WorkerAnimState {
  timeSec: number;
  audioLevel?: number;
  action: WorkerAction;
  sceneDurationSec?: number;
  lookTargetY?: number;
  lookTargetX?: number;
  pointElevation?: number;
  pointYaw?: number;
}

function setHandPose(arm: ArticulatedArm, pose: HandPose) {
  arm.currentPose = pose;
  const { index, middle, ring, pinky, thumb } = arm.fingers;

  switch (pose) {
    case 'point':
      index.rotation.x = 0;
      middle.rotation.x = -1.45;
      ring.rotation.x = -1.5;
      pinky.rotation.x = -1.55;
      thumb.rotation.set(0.3, 0.35, -0.55);
      break;

    case 'thumbsUp':
      index.rotation.x = -1.5;
      middle.rotation.x = -1.55;
      ring.rotation.x = -1.55;
      pinky.rotation.x = -1.55;
      thumb.rotation.set(-0.2, -0.1, 0.25);
      break;

    case 'stop':
      index.rotation.x = 0.05;
      middle.rotation.x = 0.05;
      ring.rotation.x = 0.06;
      pinky.rotation.x = 0.08;
      thumb.rotation.set(-0.1, -0.35, 0.4);
      break;

    case 'fist':
      index.rotation.x = -1.45;
      middle.rotation.x = -1.5;
      ring.rotation.x = -1.55;
      pinky.rotation.x = -1.58;
      thumb.rotation.set(0.35, 0.2, -0.5);
      break;

    case 'open':
    default:
      index.rotation.x = -0.18;
      middle.rotation.x = -0.22;
      ring.rotation.x = -0.26;
      pinky.rotation.x = -0.3;
      thumb.rotation.set(-0.1, -0.15, 0.2);
      break;
  }
}

function buildArticulatedArm(
  side: -1 | 1,
  shirtMat: THREE.Material,
  silverReflMat: THREE.Material,
  gloveMat: THREE.Material,
  skinMat: THREE.Material,
  withPpe: boolean
): ArticulatedArm {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.295, 0.42, 0);

  // Rounded shoulder cap so arm rotations never detach
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.086, 14, 12), shirtMat);
  cap.castShadow = true;
  shoulder.add(cap);

  // Upper arm sleeve
  const upperGeo = new THREE.CylinderGeometry(0.078, 0.069, 0.27, 14);
  const upper = new THREE.Mesh(upperGeo, shirtMat);
  upper.position.y = -0.135;
  upper.castShadow = true;
  shoulder.add(upper);

  // Silver reflective stripe on upper arm (matches PT TTRI uniform)
  if (withPpe) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.077, 0.074, 0.042, 14),
      silverReflMat
    );
    band.position.y = -0.16;
    shoulder.add(band);
  }

  // Elbow pivot
  const elbow = new THREE.Group();
  elbow.position.set(0, -0.27, 0);
  shoulder.add(elbow);

  const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 10), shirtMat);
  elbow.add(elbowBall);

  // Forearm
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.067, 0.056, 0.245, 14), shirtMat);
  forearm.position.y = -0.125;
  forearm.castShadow = true;
  elbow.add(forearm);

  // Forearm silver cuff band
  if (withPpe) {
    const band2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.062, 0.059, 0.032, 14),
      silverReflMat
    );
    band2.position.y = -0.19;
    elbow.add(band2);
  }

  // Wrist & gloved hand
  const wrist = new THREE.Group();
  wrist.position.set(0, -0.25, 0);
  elbow.add(wrist);

  const handMat = withPpe ? gloveMat : skinMat;
  const cuff = new THREE.Mesh(
    new THREE.CylinderGeometry(0.054, 0.052, 0.045, 12),
    withPpe ? new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }) : skinMat
  );
  cuff.position.y = -0.01;
  wrist.add(cuff);

  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.042), handMat);
  palm.position.set(0, -0.065, 0);
  palm.castShadow = true;
  wrist.add(palm);

  const buildFinger = (fx: number, len: number, r: number) => {
    const fg = new THREE.Group();
    fg.position.set(fx, -0.108, 0);
    const seg1 = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.52, 5, 8), handMat);
    seg1.position.y = -len * 0.3;
    fg.add(seg1);
    const seg2 = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.9, len * 0.4, 5, 8), handMat);
    seg2.position.set(0, -len * 0.75, 0.01);
    seg2.rotation.x = -0.15;
    fg.add(seg2);
    wrist.add(fg);
    return fg;
  };

  const thumbGroup = new THREE.Group();
  thumbGroup.position.set(-side * 0.052, -0.065, 0.018);
  const thumbMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.055, 5, 8), handMat);
  thumbMesh.position.set(-side * 0.018, -0.025, 0.01);
  thumbMesh.rotation.z = -side * 0.55;
  thumbGroup.add(thumbMesh);
  wrist.add(thumbGroup);

  const fingers = {
    index: buildFinger(-side * 0.032, 0.075, 0.0125),
    middle: buildFinger(-side * 0.01, 0.082, 0.0125),
    ring: buildFinger(side * 0.012, 0.076, 0.012),
    pinky: buildFinger(side * 0.033, 0.064, 0.011),
    thumb: thumbGroup,
  };

  const arm: ArticulatedArm = {
    shoulder,
    elbow,
    wrist,
    fingers,
    currentPose: 'open',
  };
  setHandPose(arm, 'open');
  return arm;
}

function buildArticulatedLeg(
  side: -1 | 1,
  pantsMat: THREE.Material,
  silverReflMat: THREE.Material,
  bootMat: THREE.Material,
  soleMat: THREE.Material,
  withPpe: boolean
): ArticulatedLeg {
  const hip = new THREE.Group();
  hip.position.set(side * 0.125, 0.0, 0);

  const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.088, 0.38, 16), pantsMat);
  thigh.position.y = -0.19;
  thigh.castShadow = true;
  hip.add(thigh);

  // Side cargo pocket detail
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.15, 0.12), pantsMat);
  pocket.position.set(side * 0.092, -0.22, 0.01);
  hip.add(pocket);

  const knee = new THREE.Group();
  knee.position.set(0, -0.38, 0);
  hip.add(knee);

  const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.084, 12, 10), pantsMat);
  knee.add(kneeCap);

  const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.078, 0.35, 16), pantsMat);
  shin.position.y = -0.175;
  shin.castShadow = true;
  knee.add(shin);

  if (withPpe) {
    const legBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.084, 0.081, 0.055, 16),
      silverReflMat
    );
    legBand.position.y = -0.22;
    knee.add(legBand);
  }

  // Ankle & dark brown steel-toe work boot (total height 0.12 grounded flush at y = 0)
  const ankle = new THREE.Group();
  ankle.position.set(0, -0.36, 0);
  knee.add(ankle);

  const bootUpper = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.095, 0.27), bootMat);
  bootUpper.position.set(0, -0.025, 0.045);
  bootUpper.castShadow = true;
  ankle.add(bootUpper);

  const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.083, 14, 10), bootMat);
  toeCap.scale.set(1.0, 0.58, 1.05);
  toeCap.position.set(0, -0.032, 0.155);
  toeCap.castShadow = true;
  ankle.add(toeCap);

  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.038, 0.31), soleMat);
  sole.position.set(0, -0.082, 0.055);
  sole.castShadow = true;
  ankle.add(sole);

  return { hip, knee, ankle };
}

export function buildDetailedWorkerRig(
  helmetLogoTex: THREE.Texture | null,
  withPpe: boolean,
  isGrinder = false
): WorkerRig {
  const root = new THREE.Group();

  // Authentic PT TTRI uniform PBR materials with clear roughness/metalness contrast
  const creamShirtMat = new THREE.MeshStandardMaterial({
    color: isGrinder ? 0x1e3a5f : withPpe ? 0xefe3c8 : 0x64748b,
    roughness: 0.82,
    metalness: 0.02,
  });
  const creamPantsMat = new THREE.MeshStandardMaterial({
    color: isGrinder ? 0x1e293b : withPpe ? 0xe6d8b9 : 0x334155,
    roughness: 0.86,
    metalness: 0.02,
  });
  const redVestMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    roughness: 0.56,
    metalness: 0.06,
  });
  const limeReflMat = new THREE.MeshStandardMaterial({
    color: 0xb6ff2e,
    roughness: 0.3,
    metalness: 0.15,
    emissive: 0x65a30d,
    emissiveIntensity: 0.25,
  });
  const silverReflMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.2,
    metalness: 0.78,
    emissive: 0x475569,
    emissiveIntensity: 0.18,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x3b2619,
    roughness: 0.55,
    metalness: 0.12,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x181411,
    roughness: 0.92,
    metalness: 0.04,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe3a87d,
    roughness: 0.62,
    metalness: 0.02,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: isGrinder ? 0x44403c : 0x6b7280,
    roughness: 0.76,
    metalness: 0.04,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: isGrinder ? 0x262626 : 0xfacc15,
    roughness: 0.22,
    metalness: 0.12,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1c1714,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Pelvis pivot sits exactly at leg height (0.38 + 0.36 + 0.101 = 0.841)
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.84, 0);
  root.add(pelvis);

  const hipsMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.27), creamPantsMat);
  hipsMesh.position.y = 0.04;
  hipsMesh.castShadow = true;
  pelvis.add(hipsMesh);

  // Legs
  const leftLeg = buildArticulatedLeg(-1, creamPantsMat, silverReflMat, bootMat, soleMat, withPpe && !isGrinder);
  const rightLeg = buildArticulatedLeg(1, creamPantsMat, silverReflMat, bootMat, soleMat, withPpe && !isGrinder);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  // Torso pivot at waist
  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  pelvis.add(torso);

  // Cream long-sleeve torso core
  const bodyCore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.245, 0.215, 0.52, 20),
    creamShirtMat
  );
  bodyCore.scale.set(1.08, 1.0, 0.76);
  bodyCore.position.y = 0.26;
  bodyCore.castShadow = true;
  torso.add(bodyCore);

  // Shirt collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.15, 0.075, 16), creamShirtMat);
  collar.position.set(0, 0.515, 0.01);
  torso.add(collar);

  // Leather welder apron for grinding scene operator
  if (isGrinder) {
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.68, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85, metalness: 0.05 })
    );
    apron.position.set(0, 0.08, 0.2);
    torso.add(apron);
  } else if (withPpe) {
    // Vivid red safety vest
    const vest = new THREE.Mesh(
      new THREE.CylinderGeometry(0.262, 0.232, 0.485, 22),
      redVestMat
    );
    vest.scale.set(1.08, 1.0, 0.8);
    vest.position.y = 0.25;
    vest.castShadow = true;
    torso.add(vest);

    // Center zipper line
    const zip = new THREE.Mesh(
      new THREE.BoxGeometry(0.022, 0.485, 0.018),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 })
    );
    zip.position.set(0, 0.25, 0.205);
    torso.add(zip);

    // Horizontal neon lime + silver reflective waist bands
    for (const [by, rad] of [
      [0.095, 0.244],
      [0.24, 0.255],
    ] as const) {
      const green = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.004, rad, 0.056, 22), limeReflMat);
      green.scale.set(1.085, 1.0, 0.81);
      green.position.y = by;
      torso.add(green);

      const silver = new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.008, rad + 0.004, 0.024, 22), silverReflMat);
      silver.scale.set(1.09, 1.0, 0.816);
      silver.position.y = by;
      torso.add(silver);
    }

    // Vertical shoulder neon-lime + silver reflective straps (front & back)
    for (const side of [-1, 1]) {
      for (const zSign of [1, -1]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.28, 0.022), limeReflMat);
        strap.position.set(side * 0.135, 0.37, zSign * 0.205);
        torso.add(strap);
        const strapIn = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.28, 0.026), silverReflMat);
        strapIn.position.set(side * 0.135, 0.37, zSign * 0.206);
        torso.add(strapIn);
      }
    }

    // PT TTRI chest logo patch
    if (helmetLogoTex) {
      const chestBg = new THREE.Mesh(
        new THREE.PlaneGeometry(0.072, 0.072),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      chestBg.position.set(0.115, 0.365, 0.22);
      torso.add(chestBg);
      const chestLogo = new THREE.Mesh(
        new THREE.PlaneGeometry(0.06, 0.06),
        new THREE.MeshBasicMaterial({ map: helmetLogoTex })
      );
      chestLogo.position.set(0.115, 0.365, 0.222);
      torso.add(chestLogo);
    }
  }

  // Arms mounted on torso so breathing / leaning moves them naturally
  const leftArm = buildArticulatedArm(-1, creamShirtMat, silverReflMat, gloveMat, skinMat, withPpe && !isGrinder);
  const rightArm = buildArticulatedArm(1, creamShirtMat, silverReflMat, gloveMat, skinMat, withPpe && !isGrinder);
  torso.add(leftArm.shoulder, rightArm.shoulder);

  // Neck
  const neck = new THREE.Group();
  neck.position.set(0, 0.525, 0.005);
  torso.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.086, 0.11, 14), skinMat);
  neckMesh.position.y = 0.045;
  neck.add(neckMesh);

  // Expressive Pixar-style Head
  const head = new THREE.Group();
  head.position.set(0, 0.225, 0.01);
  neck.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.215, 28, 22), skinMat);
  cranium.scale.set(0.96, 1.06, 0.98);
  cranium.castShadow = true;
  head.add(cranium);

  // Friendly sculpted cheeks
  const cheekMat = new THREE.MeshStandardMaterial({
    color: 0xe59876,
    roughness: 0.72,
    metalness: 0.0,
  });
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), cheekMat);
    cheek.scale.set(1.2, 0.75, 0.55);
    cheek.position.set(side * 0.105, -0.025, 0.168);
    head.add(cheek);

    // Sculpted ears
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 10), skinMat);
    ear.scale.set(0.45, 0.9, 0.72);
    ear.position.set(side * 0.205, 0.005, -0.01);
    head.add(ear);
  }

  // Sculpted Pixar nose
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
  nose.scale.set(0.88, 0.85, 1.15);
  nose.position.set(0, -0.012, 0.208);
  head.add(nose);

  // Expressive Eyes (sclera, dark iris, glossy specular dot, animated eyelids)
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x1e1b18 });
  const specMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xdba076, roughness: 0.65 });

  const eyes: THREE.Mesh[] = [];
  const lids: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.072, 0.036, 0.175);
    head.add(eyeSocket);

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.043, 14, 12), scleraMat);
    sclera.scale.set(1.0, 1.08, 0.62);
    eyeSocket.add(sclera);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), irisMat);
    pupil.scale.set(1.0, 1.08, 0.55);
    pupil.position.set(0, 0, 0.022);
    eyeSocket.add(pupil);
    eyes.push(pupil);

    const spec = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), specMat);
    spec.position.set(side * 0.007, 0.009, 0.033);
    eyeSocket.add(spec);

    // Animated eyelid cap
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.092, 0.068, 0.055), lidMat);
    lid.position.set(0, 0.032, 0.015);
    lid.scale.y = 0.08;
    eyeSocket.add(lid);
    lids.push(lid);
  }

  // Expressive thick eyebrows (can raise, furrow, slant!)
  const browBaseY = 0.098;
  const browMat = new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.85 });
  const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.024), browMat);
  leftBrow.position.set(-0.074, browBaseY, 0.19);
  head.add(leftBrow);

  const rightBrow = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.022, 0.024), browMat);
  rightBrow.position.set(0.074, browBaseY, 0.19);
  head.add(rightBrow);

  // Expressive animated mouth assembly (lip-sync + smiling + callout O!)
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, -0.088, 0.184);
  head.add(mouthGroup);

  const mouthOpen = new THREE.Mesh(
    new THREE.SphereGeometry(0.052, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0x5c1919 })
  );
  mouthOpen.scale.set(1.15, 0.45, 0.42);
  mouthGroup.add(mouthOpen);

  const teeth = new THREE.Mesh(
    new THREE.BoxGeometry(0.078, 0.02, 0.016),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  teeth.position.set(0, 0.015, 0.018);
  mouthGroup.add(teeth);

  const tongue = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xf472b6 })
  );
  tongue.scale.set(1.1, 0.42, 0.55);
  tongue.position.set(0, -0.015, 0.012);
  mouthGroup.add(tongue);

  const smileLip = new THREE.Mesh(
    new THREE.TorusGeometry(0.052, 0.011, 8, 18, Math.PI),
    new THREE.MeshBasicMaterial({ color: 0x9a3412 })
  );
  smileLip.rotation.z = Math.PI;
  smileLip.position.set(0, 0.012, 0.02);
  mouthGroup.add(smileLip);

  // Hair tuft underneath helmet rim
  const hairBack = new THREE.Mesh(
    new THREE.SphereGeometry(0.218, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hairBack.position.set(0, 0.03, -0.012);
  hairBack.rotation.x = -0.18;
  head.add(hairBack);

  if (isGrinder) {
    // Full dark welding face shield for grinding technician
    const shield = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.23, 0.36, 18, 1, true, -Math.PI * 0.42, Math.PI * 0.84),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.4, metalness: 0.6, side: THREE.DoubleSide })
    );
    shield.position.set(0, 0.01, 0.04);
    head.add(shield);

    const visorGlass = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.09, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x064e3b, emissive: 0x047857, emissiveIntensity: 0.3, roughness: 0.15 })
    );
    visorGlass.position.set(0, 0.04, 0.27);
    head.add(visorGlass);
  } else if (withPpe) {
    // Clear wrap-around safety glasses
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.086, 0.042), glassMat);
    lens.position.set(0, 0.036, 0.215);
    lens.renderOrder = 5;
    head.add(lens);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.6 });
    const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.013, 0.048), frameMat);
    topFrame.position.set(0, 0.078, 0.216);
    head.add(topFrame);

    for (const side of [-1, 1]) {
      const temple = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.16), frameMat);
      temple.position.set(side * 0.145, 0.055, 0.13);
      head.add(temple);
    }

    // Yellow safety hard hat with sculpted ridge + curved brim + real PT TTRI logo
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.242, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmetMat
    );
    dome.position.set(0, 0.068, -0.005);
    dome.castShadow = true;
    head.add(dome);

    // Top structural safety ridge
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.048, 0.38), helmetMat);
    ridge.position.set(0, 0.295, -0.015);
    head.add(ridge);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.258, 0.272, 0.024, 28), helmetMat);
    brim.position.set(0, 0.072, 0.025);
    head.add(brim);

    const visor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.195, 0.02, 20), helmetMat);
    visor.scale.set(1.05, 1.0, 0.72);
    visor.position.set(0, 0.068, 0.18);
    visor.rotation.x = 0.09;
    head.add(visor);

    // Front PT TTRI logo shield
    const badgeBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.132, 0.132),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    badgeBg.position.set(0, 0.19, 0.214);
    badgeBg.rotation.x = -0.34;
    head.add(badgeBg);

    const badgeMat = helmetLogoTex
      ? new THREE.MeshBasicMaterial({ map: helmetLogoTex })
      : new THREE.MeshBasicMaterial({ color: 0x00c4c4 });
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.114, 0.114), badgeMat);
    badge.position.set(0, 0.19, 0.217);
    badge.rotation.x = -0.34;
    head.add(badge);
  }

  return {
    root,
    pelvis,
    torso,
    neck,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    face: {
      leftLid: lids[0],
      rightLid: lids[1],
      leftPupil: eyes[0],
      rightPupil: eyes[1],
      leftBrow,
      rightBrow,
      mouthGroup,
      mouthOpen,
      teeth,
      tongue,
      smileLip,
      browBaseY,
    },
  };
}

function applyFaceExpression(
  rig: WorkerRig,
  t: number,
  mood: ExpressionMood,
  audioLevel: number,
  lookX = 0,
  lookY = 0
) {
  const { face } = rig;

  // Natural automatic blinking every ~3.4s
  const blinkCycle = (t + 0.6) % 3.4;
  const blink =
    blinkCycle > 3.22 ? Math.sin(((blinkCycle - 3.22) / 0.18) * Math.PI) : 0;

  let baseLid = 0.08;
  let browY = face.browBaseY;
  let browTilt = 0; // positive = determined/focused V-angle, negative = happy/surprised
  let mouthScaleY = 0.22;
  let mouthScaleX = 1.05;
  let smileVisible = true;
  let smileY = 0.012;
  let showTeeth = false;

  // Speech energy combines real audio loudness with lively natural syllable cadence
  const cadence = Math.max(0, Math.sin(t * 13.5) * 0.5 + 0.5) * (0.45 + Math.sin(t * 5.2) * 0.35);
  const talk = Math.min(1, audioLevel > 0.05 ? audioLevel * 1.15 + cadence * 0.35 : cadence * 0.55);

  switch (mood) {
    case 'smile':
      browY = face.browBaseY + 0.014;
      browTilt = -0.08;
      mouthScaleY = 0.28 + talk * 0.52;
      mouthScaleX = 1.2;
      smileY = 0.014;
      showTeeth = talk > 0.18;
      break;
    case 'grin':
      browY = face.browBaseY + 0.022;
      browTilt = -0.14;
      mouthScaleY = 0.48 + talk * 0.42;
      mouthScaleX = 1.38;
      smileY = 0.018;
      showTeeth = true;
      break;
    case 'focused':
      baseLid = 0.26;
      browY = face.browBaseY - 0.012;
      browTilt = 0.24;
      mouthScaleY = 0.18 + talk * 0.32;
      mouthScaleX = 0.92;
      smileVisible = false;
      showTeeth = false;
      break;
    case 'callout':
      browY = face.browBaseY + 0.018;
      browTilt = 0.14;
      mouthScaleY = 0.55 + talk * 0.55;
      mouthScaleX = 1.18;
      smileVisible = false;
      showTeeth = true;
      break;
    case 'alert':
      browY = face.browBaseY - 0.008;
      browTilt = -0.22;
      mouthScaleY = 0.34 + talk * 0.36;
      mouthScaleX = 0.85;
      smileVisible = false;
      showTeeth = false;
      break;
    case 'neutral':
    default:
      mouthScaleY = 0.18 + talk * 0.36;
      break;
  }

  const finalLid = Math.min(1.15, Math.max(baseLid, blink * 1.15));
  face.leftLid.scale.y = finalLid;
  face.rightLid.scale.y = finalLid;
  face.leftLid.position.y = 0.036 - finalLid * 0.026;
  face.rightLid.position.y = 0.036 - finalLid * 0.026;

  face.leftPupil.position.x = THREE.MathUtils.clamp(lookX * 0.015, -0.016, 0.016);
  face.rightPupil.position.x = THREE.MathUtils.clamp(lookX * 0.015, -0.016, 0.016);
  face.leftPupil.position.y = THREE.MathUtils.clamp(lookY * 0.012, -0.012, 0.012);
  face.rightPupil.position.y = THREE.MathUtils.clamp(lookY * 0.012, -0.012, 0.012);

  face.leftBrow.position.y = browY;
  face.rightBrow.position.y = browY;
  face.leftBrow.rotation.z = -browTilt;
  face.rightBrow.rotation.z = browTilt;

  face.mouthOpen.scale.set(mouthScaleX, mouthScaleY, 0.45);
  face.teeth.visible = showTeeth;
  face.teeth.position.y = mouthScaleY * 0.03;
  face.tongue.visible = mouthScaleY > 0.4;
  face.tongue.position.y = -mouthScaleY * 0.028;
  face.smileLip.visible = smileVisible;
  face.smileLip.position.y = smileY;
}

export function resetWorkerPose(rig: WorkerRig) {
  rig.pelvis.position.set(0, 0.84, 0);
  rig.pelvis.rotation.set(0, 0, 0);
  rig.torso.rotation.set(0, 0, 0);
  rig.neck.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);
  rig.leftArm.shoulder.rotation.set(0, 0, 0);
  rig.leftArm.elbow.rotation.set(0, 0, 0);
  rig.leftArm.wrist.rotation.set(0, 0, 0);
  rig.rightArm.shoulder.rotation.set(0, 0, 0);
  rig.rightArm.elbow.rotation.set(0, 0, 0);
  rig.rightArm.wrist.rotation.set(0, 0, 0);
  rig.leftLeg.hip.rotation.set(0, 0, 0);
  rig.leftLeg.knee.rotation.set(0, 0, 0);
  rig.rightLeg.hip.rotation.set(0, 0, 0);
  rig.rightLeg.knee.rotation.set(0, 0, 0);
}

/**
 * Expressive procedural character choreography driven by elapsed time & live speech audioLevel.
 * Implements authentic Shisa Kanko 3-phase acting: LIHAT (scan) -> TUNJUK (point) -> UCAPKAN (callout).
 */
export function updateWorkerAnimation(rig: WorkerRig, state: WorkerAnimState) {
  const { timeSec: t, action } = state;
  const audio = state.audioLevel ?? 0;
  resetWorkerPose(rig);

  // Subtle natural breathing & alive torso micro-motion
  const breath = Math.sin(t * 2.2) * 0.012;
  rig.pelvis.position.y = 0.84 + breath * 0.45;
  rig.torso.scale.set(1 + breath * 0.35, 1 + breath * 0.45, 1 + breath * 0.35);

  const cycleDur = 6.2;
  const phase = (t % cycleDur) / cycleDur; // 0..1 repeating Lihat -> Tunjuk -> Ucapkan

  switch (action) {
    case 'walk-intro': {
      // Walks smoothly into frame during first 2.6 seconds, then smiles & waves/presents
      const walkEnd = 2.6;
      if (t < walkEnd) {
        const w = t * 7.2;
        const fade = 1 - Math.pow(Math.max(0, t - 2.0) / 0.6, 2);
        rig.pelvis.position.y = 0.84 + Math.abs(Math.sin(w)) * 0.045 * fade;
        rig.leftLeg.hip.rotation.x = Math.sin(w) * 0.52 * fade;
        rig.rightLeg.hip.rotation.x = -Math.sin(w) * 0.52 * fade;
        rig.leftLeg.knee.rotation.x = Math.max(0, -Math.sin(w)) * 0.65 * fade;
        rig.rightLeg.knee.rotation.x = Math.max(0, Math.sin(w)) * 0.65 * fade;
        rig.leftArm.shoulder.rotation.x = -Math.sin(w) * 0.42 * fade;
        rig.rightArm.shoulder.rotation.x = Math.sin(w) * 0.42 * fade;
        rig.leftArm.elbow.rotation.x = -0.25 * fade;
        rig.rightArm.elbow.rotation.x = -0.25 * fade;
        rig.torso.rotation.y = Math.sin(w) * 0.09 * fade;
        setHandPose(rig.leftArm, 'open');
        setHandPose(rig.rightArm, 'open');
        applyFaceExpression(rig, t, 'smile', audio, 0, 0);
      } else {
        const pt = t - walkEnd;
        rig.pelvis.rotation.y = Math.sin(pt * 0.8) * 0.08;
        rig.torso.rotation.x = 0.04 + Math.sin(pt * 2.1) * 0.025;
        rig.torso.rotation.y = Math.sin(pt * 1.1) * 0.08;
        rig.head.rotation.y = Math.sin(pt * 1.3) * 0.14;
        rig.head.rotation.x = Math.sin(pt * 3.1) * 0.05;

        // Friendly welcoming wave with right arm, open presenting left arm
        rig.rightArm.shoulder.rotation.set(-0.5, 0.1, 2.15 + Math.sin(pt * 5.2) * 0.22);
        rig.rightArm.elbow.rotation.set(-0.45, 0, -0.35 + Math.sin(pt * 5.2) * 0.28);
        setHandPose(rig.rightArm, 'open');

        rig.leftArm.shoulder.rotation.set(-0.65, -0.2, -0.45 + Math.sin(pt * 2.4) * 0.1);
        rig.leftArm.elbow.rotation.set(-0.8, 0, 0.2);
        setHandPose(rig.leftArm, 'open');

        applyFaceExpression(rig, t, pt % 5 > 3.2 ? 'grin' : 'smile', audio, 0, 0);
      }
      break;
    }

    case 'point-target': {
      // Iconic 3-phase Shisa Kanko: LIHAT (0..0.3) -> TUNJUK (0.3..0.68) -> UCAPKAN! (0.68..1.0)
      const elev = state.pointElevation ?? -1.55;
      const yaw = state.pointYaw ?? 0;
      if (phase < 0.3) {
        const p = phase / 0.3;
        const scan = Math.sin(p * Math.PI * 2) * 0.42;
        rig.torso.rotation.x = 0.08;
        rig.torso.rotation.y = scan * 0.25;
        rig.head.rotation.y = scan;
        rig.head.rotation.x = -0.05;
        // Left hand slightly raised ready on waist, right hand shading/preparing
        rig.leftArm.shoulder.rotation.set(-0.25, 0, -0.28);
        rig.leftArm.elbow.rotation.set(-0.85, 0, 0);
        rig.rightArm.shoulder.rotation.set(-0.55 - p * 0.4, yaw * 0.4, 0.18);
        rig.rightArm.elbow.rotation.set(-1.1 + p * 0.45, 0, 0);
        setHandPose(rig.rightArm, 'open');
        setHandPose(rig.leftArm, 'fist');
        applyFaceExpression(rig, t, 'focused', audio, scan * 1.4, 0.15);
      } else if (phase < 0.68) {
        const p = (phase - 0.3) / 0.38;
        const snap = Math.min(1, p * 4);
        rig.torso.rotation.x = 0.06 * snap;
        rig.torso.rotation.y = yaw * 0.42;
        rig.head.rotation.y = yaw * 0.55;
        rig.head.rotation.x = (elev + 1.55) * 0.32;
        // Firm straight Shisa Kanko index-finger point!
        rig.rightArm.shoulder.rotation.set(elev, yaw, 0.06);
        rig.rightArm.elbow.rotation.set(-0.12 + Math.sin(p * Math.PI * 2) * 0.08, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.35, 0, -0.35);
        rig.leftArm.elbow.rotation.set(-0.95, 0, 0);
        setHandPose(rig.rightArm, 'point');
        setHandPose(rig.leftArm, 'fist');
        applyFaceExpression(rig, t, 'focused', audio, yaw * 0.9, -0.1);
      } else {
        const p = (phase - 0.68) / 0.32;
        const pump = Math.sin(p * Math.PI * 3) * 0.14;
        rig.torso.rotation.x = 0.11 + pump * 0.25;
        rig.torso.rotation.y = yaw * 0.25;
        rig.head.rotation.x = Math.abs(Math.sin(p * Math.PI * 2)) * 0.16;
        rig.head.rotation.y = yaw * 0.3;
        // Emphatic Shisa Kanko callout thrust!
        rig.rightArm.shoulder.rotation.set(elev + pump, yaw, 0.08);
        rig.rightArm.elbow.rotation.set(-0.08, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.45, 0, -0.45);
        rig.leftArm.elbow.rotation.set(-1.1, 0, 0);
        setHandPose(rig.rightArm, 'point');
        setHandPose(rig.leftArm, 'fist');
        applyFaceExpression(rig, t, 'callout', audio, 0, 0);
      }
      break;
    }

    case 'point-up': {
      // Shisa Kanko 07: Overhead clear check — look skyward, point straight UP, shout safe!
      const lookUp = -0.58;
      if (phase < 0.3) {
        const scan = Math.sin((phase / 0.3) * Math.PI * 2) * 0.35;
        rig.torso.rotation.x = -0.12;
        rig.head.rotation.set(lookUp, scan, 0);
        rig.rightArm.shoulder.rotation.set(-1.2, 0.1, 0.3);
        rig.rightArm.elbow.rotation.set(-0.8, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.25, 0, -0.25);
        rig.leftArm.elbow.rotation.set(-0.6, 0, 0);
        setHandPose(rig.rightArm, 'open');
        applyFaceExpression(rig, t, 'focused', audio, scan, 0.85);
      } else {
        const call = phase >= 0.68;
        const pump = call ? Math.sin(t * 9) * 0.09 : Math.sin(t * 3) * 0.05;
        rig.torso.rotation.x = -0.14;
        rig.head.rotation.set(lookUp + pump * 0.5, 0.08, 0);
        rig.rightArm.shoulder.rotation.set(-2.72 + pump, 0, 0.25);
        rig.rightArm.elbow.rotation.set(-0.08, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.3, 0, -0.32);
        rig.leftArm.elbow.rotation.set(-0.95, 0, 0);
        setHandPose(rig.rightArm, 'point');
        setHandPose(rig.leftArm, 'fist');
        applyFaceExpression(rig, t, call ? 'callout' : 'focused', audio, 0, 0.9);
      }
      break;
    }

    case 'point-down': {
      // Shisa Kanko 05: Sweeping floor clearance check in front of blue rack
      const sweep = Math.sin(t * 2.2) * 0.32;
      rig.torso.rotation.x = 0.2 + Math.sin(t * 3.0) * 0.03;
      rig.torso.rotation.y = sweep * 0.35;
      rig.head.rotation.set(0.32, sweep * 0.6, 0);
      rig.rightArm.shoulder.rotation.set(-0.88 + Math.sin(t * 4.4) * 0.08, sweep, 0.12);
      rig.rightArm.elbow.rotation.set(-0.18, 0, 0);
      rig.leftArm.shoulder.rotation.set(-0.22, 0, -0.32);
      rig.leftArm.elbow.rotation.set(-0.85, 0, 0);
      setHandPose(rig.rightArm, 'point');
      setHandPose(rig.leftArm, 'fist');
      applyFaceExpression(rig, t, phase > 0.66 ? 'callout' : 'focused', audio, sweep, -0.75);
      break;
    }

    case 'cross-check': {
      // Shisa Kanko 06: Pause at zebra crossing, look LEFT -> RIGHT -> LEFT intently, then point ahead!
      if (phase < 0.5) {
        const p = phase / 0.5;
        const headPan = Math.sin(p * Math.PI * 2.5) * 0.68;
        rig.torso.rotation.y = headPan * 0.24;
        rig.head.rotation.set(0.04, headPan, 0);
        rig.rightArm.shoulder.rotation.set(-0.4, 0, 0.24);
        rig.rightArm.elbow.rotation.set(-0.9, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.4, 0, -0.24);
        rig.leftArm.elbow.rotation.set(-0.9, 0, 0);
        setHandPose(rig.rightArm, 'stop');
        setHandPose(rig.leftArm, 'stop');
        applyFaceExpression(rig, t, 'focused', audio, headPan * 1.1, 0);
      } else {
        const pump = Math.sin(t * 7.5) * 0.08;
        rig.torso.rotation.x = 0.08;
        rig.head.rotation.set(Math.abs(pump) * 0.8, 0, 0);
        rig.rightArm.shoulder.rotation.set(-1.55 + pump, 0, 0.05);
        rig.rightArm.elbow.rotation.set(-0.08, 0, 0);
        rig.leftArm.shoulder.rotation.set(-0.35, 0, -0.35);
        rig.leftArm.elbow.rotation.set(-0.9, 0, 0);
        setHandPose(rig.rightArm, 'point');
        setHandPose(rig.leftArm, 'fist');
        applyFaceExpression(rig, t, 'callout', audio, 0, 0);
      }
      break;
    }

    case 'caution-hold': {
      // Safe stand-back pose with stop palm + tracking moving vehicle
      const trackY = state.lookTargetY ?? Math.sin(t * 1.2) * 0.4;
      rig.torso.rotation.y = trackY * 0.3;
      rig.head.rotation.y = trackY * 0.72;
      rig.rightArm.shoulder.rotation.set(-1.45 + Math.sin(t * 3.8) * 0.08, trackY * 0.3, 0.14);
      rig.rightArm.elbow.rotation.set(-0.22, 0, 0);
      rig.leftArm.shoulder.rotation.set(-1.12, 0, -0.22);
      rig.leftArm.elbow.rotation.set(-0.55, 0, 0);
      setHandPose(rig.rightArm, phase > 0.55 ? 'point' : 'stop');
      setHandPose(rig.leftArm, 'stop');
      applyFaceExpression(rig, t, phase > 0.66 ? 'callout' : 'focused', audio, trackY, 0);
      break;
    }

    case 'signal-wands': {
      // Shisa Kanko 08 crane signalman waving twin glowing orange marshaling batons rhythmically
      const wave = Math.sin(t * 4.8);
      rig.pelvis.position.y = 0.84 + Math.abs(wave) * 0.025;
      rig.torso.rotation.x = -0.05;
      rig.head.rotation.set(-0.24, Math.sin(t * 2.2) * 0.2, 0);
      rig.rightArm.shoulder.rotation.set(-0.35, 0, 2.38 + wave * 0.38);
      rig.rightArm.elbow.rotation.set(-0.2, 0, -0.18 + wave * 0.16);
      rig.leftArm.shoulder.rotation.set(-0.35, 0, -2.38 - wave * 0.38);
      rig.leftArm.elbow.rotation.set(-0.2, 0, 0.18 - wave * 0.16);
      setHandPose(rig.rightArm, 'fist');
      setHandPose(rig.leftArm, 'fist');
      applyFaceExpression(rig, t, 'callout', audio, 0, 0.55);
      break;
    }

    case 'thumbs-up': {
      // Enthusiastic Shisa Kanko closing thumbs-up celebration!
      const bounce = Math.abs(Math.sin(t * 3.4));
      rig.pelvis.position.y = 0.84 + bounce * 0.024;
      rig.torso.rotation.y = Math.sin(t * 1.4) * 0.1;
      rig.head.rotation.set(Math.sin(t * 4.2) * 0.06, Math.sin(t * 1.4) * 0.14, Math.sin(t * 2.1) * 0.04);

      rig.rightArm.shoulder.rotation.set(-1.38 + Math.sin(t * 4.2) * 0.12, -0.12, 0.16);
      rig.rightArm.elbow.rotation.set(-0.85 + Math.sin(t * 4.2) * 0.1, 0, -0.2);
      rig.rightArm.wrist.rotation.set(0, Math.PI * 0.5, 0);
      setHandPose(rig.rightArm, 'thumbsUp');

      rig.leftArm.shoulder.rotation.set(-0.25, 0, -0.26 - Math.sin(t * 2.8) * 0.08);
      rig.leftArm.elbow.rotation.set(-0.45, 0, 0);
      setHandPose(rig.leftArm, 'open');

      applyFaceExpression(rig, t, 'grin', audio, 0, 0);
      break;
    }

    case 'wobble-danger': {
      // Unsafe worker balancing awkwardly on cargo
      const sway = Math.sin(t * 4.8);
      rig.pelvis.rotation.z = sway * 0.14;
      rig.torso.rotation.z = -sway * 0.18;
      rig.head.rotation.y = Math.sin(t * 6.5) * 0.28;
      rig.leftArm.shoulder.rotation.set(0, 0, -1.45 + sway * 0.4);
      rig.rightArm.shoulder.rotation.set(0, 0, 1.45 - sway * 0.4);
      setHandPose(rig.leftArm, 'open');
      setHandPose(rig.rightArm, 'open');
      applyFaceExpression(rig, t, 'alert', audio, sway, -0.2);
      break;
    }

    case 'warn-stop': {
      // Firm safety warning gesture (10 Larangan rules)
      const pulse = Math.sin(t * 4.2) * 0.1;
      rig.torso.rotation.x = 0.05;
      rig.head.rotation.y = Math.sin(t * 2.2) * 0.18;
      rig.rightArm.shoulder.rotation.set(-1.5 + pulse, 0, 0.1);
      rig.rightArm.elbow.rotation.set(-0.3, 0, 0);
      rig.leftArm.shoulder.rotation.set(-0.35, 0, -0.32);
      rig.leftArm.elbow.rotation.set(-0.75, 0, 0);
      setHandPose(rig.rightArm, 'stop');
      setHandPose(rig.leftArm, 'fist');
      applyFaceExpression(rig, t, 'alert', audio, 0, 0);
      break;
    }

    case 'grinder-work': {
      // Technician operating handheld angle grinder leaning over workbench
      rig.pelvis.position.y = 0.78;
      rig.torso.rotation.x = 0.42;
      rig.leftLeg.hip.rotation.x = -0.22;
      rig.rightLeg.hip.rotation.x = -0.22;
      rig.leftLeg.knee.rotation.x = 0.22;
      rig.rightLeg.knee.rotation.x = 0.22;
      rig.head.rotation.x = 0.18;
      const vib = Math.sin(t * 32) * 0.015;
      rig.rightArm.shoulder.rotation.set(-1.12 + vib, 0, 0.15);
      rig.rightArm.elbow.rotation.set(-0.48, 0, 0);
      rig.leftArm.shoulder.rotation.set(-1.05 - vib, 0, -0.25);
      rig.leftArm.elbow.rotation.set(-0.55, 0, 0);
      setHandPose(rig.rightArm, 'fist');
      setHandPose(rig.leftArm, 'fist');
      applyFaceExpression(rig, t, 'focused', 0, 0, -0.5);
      break;
    }

    case 'present-explain':
    default: {
      rig.torso.rotation.y = Math.sin(t * 1.4) * 0.12;
      rig.head.rotation.y = Math.sin(t * 1.6) * 0.16;
      rig.head.rotation.x = Math.sin(t * 3.0) * 0.05;
      rig.rightArm.shoulder.rotation.set(-1.05 + Math.sin(t * 3.2) * 0.18, 0, 0.35);
      rig.rightArm.elbow.rotation.set(-0.58, 0, 0);
      rig.leftArm.shoulder.rotation.set(-0.5 + Math.sin(t * 2.5) * 0.12, 0, -0.28);
      rig.leftArm.elbow.rotation.set(-0.7, 0, 0);
      setHandPose(rig.rightArm, 'open');
      setHandPose(rig.leftArm, 'open');
      applyFaceExpression(rig, t, 'smile', audio, 0, 0);
      break;
    }
  }
}
