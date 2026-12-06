import * as THREE from 'three';
import type { Pose } from './entityActions';
import { clamp, lerp } from './constants';

export interface PaletteMaterials {
  primary: THREE.MeshPhongMaterial;
  light: THREE.MeshPhongMaterial;
  mid: THREE.MeshLambertMaterial;
  dark: THREE.MeshLambertMaterial;
  emissive: THREE.MeshBasicMaterial;
  holo: THREE.MeshBasicMaterial;
}

export function createPaletteMaterials(): PaletteMaterials {
  return {
    // Flat-shaded voxel materials so each block face reads as one crisp uniform Black & Gold tone (Minecraft style!)
    primary: new THREE.MeshPhongMaterial({ color: 0xdc0000, specular: 0x380000, shininess: 22, flatShading: true }),
    light: new THREE.MeshPhongMaterial({ color: 0xff0000, specular: 0x550000, shininess: 32, flatShading: true }),
    mid: new THREE.MeshLambertMaterial({ color: 0x8a0000, flatShading: true }),
    dark: new THREE.MeshLambertMaterial({ color: 0x340000, flatShading: true }),
    // Blue channel encodes glowing champagne accents (LEDs, optics, LiDAR rings, A* path)
    emissive: new THREE.MeshBasicMaterial({ color: 0x0000ff }),
    holo: new THREE.MeshBasicMaterial({ color: 0x00005a, side: THREE.DoubleSide, transparent: true, opacity: 1, depthWrite: false }),
  };
}

function enableShadows(root: THREE.Object3D, cast = true, receive = true): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = cast;
      obj.receiveShadow = receive;
    }
  });
}

export interface AnimatedHardware {
  root: THREE.Group;
  update(pose: Pose, hovered: boolean): void;
  setHoverHighlight(hovered: boolean): void;
}

function createHoverHelper(root: THREE.Group): (hovered: boolean) => void {
  let last = false;
  return (hovered: boolean) => {
    if (hovered === last) return;
    last = hovered;
    root.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      if (mat instanceof THREE.MeshPhongMaterial || mat instanceof THREE.MeshLambertMaterial) {
        // Subtle blue emissive tag signals the post-shader to render a crisp bright-gold rim highlight.
        mat.emissive.setHex(hovered ? 0x000028 : 0x000000);
      }
    });
  };
}

function cloneMaterials(base: PaletteMaterials): PaletteMaterials {
  return {
    primary: base.primary.clone(),
    light: base.light.clone(),
    mid: base.mid.clone(),
    dark: base.dark.clone(),
    emissive: base.emissive.clone(),
    holo: base.holo.clone(),
  };
}

/**
 * 1. ABOUT ME — Articulated Full-Body Humanoid Robot (Unitree G1 / Figure 02 style)
 *    Features exact 2-link foot-planted leg IK, CoM weight-shift balance, and 2nd-order damped arm dynamics!
 */
export function createSensorRig(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  const bodyRoot = new THREE.Group();
  bodyRoot.rotation.y = Math.PI / 4; // Face cleanly toward the isometric viewer
  root.add(bodyRoot);

  const L_THIGH = 0.30;
  const L_SHIN = 0.28;
  const FOOT_H = 0.05;
  const HIP_X = 0.115;

  // Pelvis / Center-of-Mass root (moves smoothly in Y & X while feet stay 100% planted flat on y = 0!)
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.y = 0.58;
  bodyRoot.add(pelvisGroup);

  const pelvisBlock = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.11, 0.18), m.mid);
  const pelvisTrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.20), m.dark);
  pelvisTrim.position.y = -0.02;
  pelvisGroup.add(pelvisBlock, pelvisTrim);

  // Articulated Left & Right Legs (hip -> thigh -> knee -> shin -> ankle -> flat foot)
  interface HumanoidLeg { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group; side: number }
  const legs: HumanoidLeg[] = [];
  for (const side of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(side * HIP_X, -0.02, 0);

    const hipMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8), m.dark);
    hipMotor.rotation.z = Math.PI / 2;
    hip.add(hipMotor);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.105, L_THIGH, 0.115), m.light);
    thigh.position.y = -L_THIGH * 0.5;
    const thighArmor = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.16, 0.065), m.primary);
    thighArmor.position.set(0, -L_THIGH * 0.45, 0.032);
    hip.add(thigh, thighArmor);

    const knee = new THREE.Group();
    knee.position.y = -L_THIGH;
    const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.095, 8), m.dark);
    kneeJoint.rotation.z = Math.PI / 2;
    knee.add(kneeJoint);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.088, L_SHIN, 0.095), m.primary);
    shin.position.y = -L_SHIN * 0.5;
    const shinGuard = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.18, 0.04), m.light);
    shinGuard.position.set(0, -L_SHIN * 0.48, 0.042);
    knee.add(shin, shinGuard);

    const ankle = new THREE.Group();
    ankle.position.y = -L_SHIN;
    const ankleJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.08, 8), m.dark);
    ankleJoint.rotation.z = Math.PI / 2;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, FOOT_H, 0.21), m.dark);
    foot.position.set(0, -FOOT_H * 0.5, 0.035);
    const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.025, 0.065), m.light);
    toeCap.position.set(0, -FOOT_H * 0.5 + 0.015, 0.11);
    ankle.add(ankleJoint, foot, toeCap);

    knee.add(ankle);
    hip.add(knee);
    pelvisGroup.add(hip);
    legs.push({ hip, knee, ankle, side });
  }

  // Articulated Waist -> Athletic V-tapered Humanoid Torso + Rear Battery Backpack
  const waistGroup = new THREE.Group();
  waistGroup.position.y = 0.06;
  pelvisGroup.add(waistGroup);

  const abdomen = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.14, 0.15), m.dark);
  abdomen.position.y = 0.07;
  waistGroup.add(abdomen);

  const chestGroup = new THREE.Group();
  chestGroup.position.y = 0.14;
  waistGroup.add(chestGroup);

  const chestCore = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.20), m.primary);
  chestCore.position.y = 0.14;
  const chestArmorL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.045), m.light);
  chestArmorL.position.set(-0.095, 0.17, 0.105);
  const chestArmorR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.18, 0.045), m.light);
  chestArmorR.position.set(0.095, 0.17, 0.105);
  const collarPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.045, 0.21), m.light);
  collarPlate.position.y = 0.285;
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.11), m.mid);
  backpack.position.set(0, 0.15, -0.145);
  const chestArc = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.042, 0.025), m.emissive);
  chestArc.position.set(0, 0.18, 0.13);
  chestGroup.add(chestCore, chestArmorL, chestArmorR, collarPlate, backpack, chestArc);

  // 2-DoF Articulated Humanoid Neck & Sleek Visor Helmet Head
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.31;
  chestGroup.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.08, 8), m.dark);
  neck.position.y = 0.03;
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.21, 0.21), m.light);
  skull.position.y = 0.16;
  const visorMask = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.105, 0.04), m.dark);
  visorMask.position.set(0, 0.165, 0.098);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.026, 0.02), m.emissive);
  eyeL.position.set(-0.042, 0.17, 0.118);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.026, 0.02), m.emissive);
  eyeR.position.set(0.042, 0.17, 0.118);
  const headCrest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.15), m.primary);
  headCrest.position.set(0, 0.275, -0.01);
  headGroup.add(neck, skull, visorMask, eyeL, eyeR, headCrest);

  // Articulated Left (+X) & Right (-X) 3-DoF Humanoid Arms (shoulder -> upperArm -> elbow -> forearm -> wrist -> hand)
  interface HumanoidArm { shoulder: THREE.Group; elbow: THREE.Group; wrist: THREE.Group; side: number }
  const buildArm = (side: number): HumanoidArm => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.245, 0.25, 0);
    shoulder.rotation.order = 'XYZ';

    const shCap = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), m.light);
    shoulder.add(shCap);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.24, 0.082), m.primary);
    upperArm.position.y = -0.125;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.25;
    const elJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.085, 8), m.dark);
    elJoint.rotation.z = Math.PI / 2;
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.22, 0.072), m.light);
    forearm.position.y = -0.115;
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.035, 0.078), m.emissive);
    cuff.position.y = -0.20;
    elbow.add(elJoint, forearm, cuff);

    const wrist = new THREE.Group();
    wrist.position.y = -0.23;
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.095, 0.042), m.dark);
    hand.position.y = -0.048;
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.035), m.light);
    thumb.position.set(-side * 0.045, -0.035, 0.015);
    wrist.add(hand, thumb);

    elbow.add(wrist);
    shoulder.add(elbow);
    chestGroup.add(shoulder);
    return { shoulder, elbow, wrist, side };
  };

  // In Three.js (+Z toward viewer): side = -1 is Humanoid's RIGHT arm (viewer's left); side = +1 is Humanoid's LEFT arm
  const rightArm = buildArm(-1);
  const leftArm = buildArm(1);

  // Subtle floor power-sync calibration ring under planted feet during hold/activation
  const syncRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 24), m.emissive);
  syncRing.rotation.x = -Math.PI / 2;
  syncRing.position.y = 0.02;
  syncRing.visible = false;
  root.add(syncRing);

  enableShadows(root, true, true);
  syncRing.castShadow = false;

  // 2nd-order spring-damper joint states for smooth physical inertia & distal lag
  const dyn = {
    wake: 0, wakeV: 0,
    shPitch: 0, shPitchV: 0,
    shRoll: -0.12, shRollV: 0,
    elbow: -0.24, elbowV: 0,
    wave: 0, waveV: 0,
    headY: 0, headYV: 0,
    lastTime: 0,
  };
  const stepSpring = (q: number, v: number, target: number, wn: number, zeta: number, dt: number): [number, number] => {
    const a = wn * wn * (target - q) - 2 * zeta * wn * v;
    const nv = v + a * dt;
    return [q + nv * dt, nv];
  };

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const dt = dyn.lastTime ? Math.min(0.045, Math.max(0.004, (pose.time - dyn.lastTime) * 0.001)) : 1 / 60;
      dyn.lastTime = pose.time;

      const active = clamp(pose.scan); // 0 in idle, 0->1 while holding, 1 when activated
      [dyn.wake, dyn.wakeV] = stepSpring(dyn.wake, dyn.wakeV, active, 11, 0.85, dt);
      const w = clamp(dyn.wake, 0, 1.05);

      // 1. Exact 2-link foot-planted leg IK + CoM weight shift onto left support foot (+X) when waving right arm!
      const breath = Math.sin(t * 2.2) * 0.009 * (1 - w * 0.5);
      const hipY = lerp(0.555, 0.605, w) + breath;
      const comShiftX = w * 0.032 + Math.sin(t * 1.1) * 0.006 * (1 - w);
      pelvisGroup.position.set(comShiftX, hipY, 0);

      const h = clamp(hipY - FOOT_H, 0.36, L_THIGH + L_SHIN - 0.004);
      const cosA = clamp((L_THIGH * L_THIGH + h * h - L_SHIN * L_SHIN) / (2 * L_THIGH * h), -1, 1);
      const alpha = Math.acos(cosA);
      const cosB = clamp((L_THIGH * L_THIGH + L_SHIN * L_SHIN - h * h) / (2 * L_THIGH * L_SHIN), -1, 1);
      const beta = Math.PI - Math.acos(cosB);
      const hipRoll = -comShiftX * 0.65;

      legs.forEach(leg => {
        leg.hip.rotation.x = -alpha;
        leg.knee.rotation.x = beta;
        leg.ankle.rotation.x = -(beta - alpha);
        leg.hip.rotation.z = hipRoll;
        leg.ankle.rotation.z = -hipRoll;
      });

      // 2. Torso counter-twist & dynamic balance pitch
      // During 'activate' (right after hold completes!), perform an energetic joyful 2-cycle greeting wave before About Me opens!
      const isActivating = pose.mode === 'activate';
      const waveAmp = isActivating ? clamp((w - 0.35) / 0.35) : w > 0.65 ? clamp((w - 0.65) / 0.35) * 0.65 : 0;
      const waveFreq = isActivating ? 9.5 : 5.2;
      const waveCycle = Math.sin(t * waveFreq) * waveAmp;
      waistGroup.rotation.y = w * 0.12 - waveCycle * 0.035;
      waistGroup.rotation.z = -comShiftX * 0.55 - waveCycle * 0.02;
      waistGroup.rotation.x = lerp(0.06, -0.02, w);

      // 3. Right Arm (-1): WIDE SIDE-OPEN hello wave (arm abducts cleanly outward to -X, forearm vertical — NEVER blocks face!)
      const shPitchT = lerp(-0.10, -0.24, w);                      // Slight friendly forward angle toward viewer
      const shRollT = lerp(-0.10, -2.14, w) + waveCycle * 0.08;    // Abduct upper arm wide outward & up (-123°)
      const elbowT = lerp(-0.08, -0.68, w) + waveCycle * 0.32;     // Forearm vertical beside head, waving cleanly side-to-side!
      const waveT = waveCycle * 0.36;

      [dyn.shPitch, dyn.shPitchV] = stepSpring(dyn.shPitch, dyn.shPitchV, shPitchT, 11.0, 0.80, dt);
      [dyn.shRoll, dyn.shRollV] = stepSpring(dyn.shRoll, dyn.shRollV, shRollT, 10.5, 0.80, dt);
      [dyn.elbow, dyn.elbowV] = stepSpring(dyn.elbow, dyn.elbowV, elbowT, 13.0, 0.76, dt);
      [dyn.wave, dyn.waveV] = stepSpring(dyn.wave, dyn.waveV, waveT, 16.0, 0.70, dt);

      rightArm.shoulder.rotation.x = dyn.shPitch;
      rightArm.shoulder.rotation.z = dyn.shRoll;
      rightArm.elbow.rotation.x = lerp(-0.22, -0.14, w);
      rightArm.elbow.rotation.z = dyn.elbow;
      rightArm.wrist.rotation.z = dyn.wave;

      // 4. Left Arm (+1): angular-momentum counter-balance posture!
      leftArm.shoulder.rotation.x = lerp(-0.08, 0.18, w) - Math.sin(t * 2.2) * 0.03;
      leftArm.shoulder.rotation.z = lerp(0.10, 0.26, w) - waveCycle * 0.05;
      leftArm.elbow.rotation.x = lerp(-0.24, -0.45, w);
      leftArm.wrist.rotation.z = 0;

      // 5. Head: natural curious lab gaze on idle, friendly direct eye contact + slight tilt on hover/wake!
      const headYawTarget = w > 0.1 ? -0.06 + waveCycle * 0.06 : hovered ? 0 : Math.sin(t * 0.75) * 0.28;
      [dyn.headY, dyn.headYV] = stepSpring(dyn.headY, dyn.headYV, headYawTarget, 9.0, 0.85, dt);
      headGroup.rotation.y = dyn.headY;
      headGroup.rotation.x = lerp(0.04, -0.06, w);
      headGroup.rotation.z = w * 0.08 + (hovered && w < 0.1 ? 0.06 : 0);

      // Chest core & calibration floor ring feedback
      chestArc.scale.x = 0.55 + Math.max(w, hovered ? 0.45 : 0.2 + Math.sin(t * 3) * 0.1) * 0.55;
      const showRing = active > 0.04 || hovered;
      syncRing.visible = showRing;
      if (showRing) {
        const wave = active > 0.04 ? (t * 0.85) % 1 : 0.3 + Math.sin(t * 2.2) * 0.08;
        syncRing.scale.setScalar(lerp(0.85, active > 0.04 ? 1.42 : 1.18, wave));
      }
    },
  };
}

/**
 * 2. PUBLICATIONS — Multi-GPU Compute Node / Server Rack
 */
export function createGpuNode(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  // Align with isometric tile axes (0 deg) so top, front faceplate, and side chassis read in rich 3D perspective!
  const chassisGroup = new THREE.Group();
  chassisGroup.rotation.y = 0;
  root.add(chassisGroup);

  // Rubber base feet
  const footGeo = new THREE.BoxGeometry(0.11, 0.05, 0.11);
  for (const fx of [-0.24, 0.24]) {
    for (const fz of [-0.24, 0.24]) {
      const foot = new THREE.Mesh(footGeo, m.dark);
      foot.position.set(fx, 0.025, fz);
      chassisGroup.add(foot);
    }
  }

  // Main outer 19-inch Enterprise GPU Server Rack Cabinet (clean layered chassis — zero accidental face!)
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.04, 0.62), m.dark);
  body.position.y = 0.57;
  chassisGroup.add(body);

  // Brushed-gold side chassis panels & top exhaust roof with dual fan grilles
  const leftSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 0.60), m.primary);
  leftSide.position.set(-0.305, 0.57, 0);
  const rightSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 0.60), m.primary);
  rightSide.position.set(0.305, 0.57, 0);
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.05, 0.64), m.light);
  topCap.position.y = 1.11;
  chassisGroup.add(leftSide, rightSide, topCap);

  // Top dual exhaust fan rings (unmistakable server rack roof detail!)
  for (const fx of [-0.14, 0.14]) {
    const fanRim = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 10), m.dark);
    fanRim.position.set(fx, 1.14, -0.02);
    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8), m.primary);
    fanHub.position.set(fx, 1.145, -0.02);
    chassisGroup.add(fanRim, fanHub);
  }

  // Front vertical rack-mount rails (+Z face)
  for (const hx of [-0.30, 0.30]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.02, 0.07), m.light);
    rail.position.set(hx, 0.57, 0.30);
    chassisGroup.add(rail);
  }

  // Side ventilation louver ribs (+X face visible in 3/4 isometric view)
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.045, 0.44), m.mid);
    rib.position.set(0.33, 0.18 + i * 0.145, 0);
    chassisGroup.add(rib);
  }

  // Lower 3 stacked 1U/2U enterprise server blades (crisp horizontal slats, side handles & left power LEDs)
  for (let i = 0; i < 3; i++) {
    const y = 0.18 + i * 0.18;
    const faceplate = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.135, 0.05), m.primary);
    faceplate.position.set(0, y, 0.30);
    chassisGroup.add(faceplate);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.065, 0.058), m.dark);
    vent.position.set(0.05, y, 0.305);
    chassisGroup.add(vent);
    const pwr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), m.emissive);
    pwr.position.set(-0.18, y, 0.32);
    chassisGroup.add(pwr);
    // Twin vertical pull-handles on left & right of each blade
    for (const sx of [-0.24, 0.24]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.055), m.light);
      ear.position.set(sx, y, 0.325);
      chassisGroup.add(ear);
    }
  }

  // Upper sliding 2U NVIDIA DGX 8-GPU compute blade tray (slides cleanly forward along +Z!)
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.84, 0.04);
  chassisGroup.add(bladeGroup);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.30, 0.54), m.mid);
  bladeGroup.add(tray);

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.32, 0.055), m.primary);
  frontPlate.position.z = 0.27;
  bladeGroup.add(frontPlate);

  // Dark horizontal intake mesh grille on lower half of sliding faceplate
  const bladeGrill = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.10, 0.04), m.dark);
  bladeGrill.position.set(0, -0.055, 0.285);
  bladeGroup.add(bladeGrill);

  // Twin vertical side rack pull-handles (left & right — iconic server blade look!)
  for (const sx of [-0.245, 0.245]) {
    const h = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.065), m.light);
    h.position.set(sx, 0, 0.315);
    bladeGroup.add(h);
  }

  // 4 visible vertical GPU heatsink cards + glowing gold GPU bridges inside the sliding blade!
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.22, 0.38), m.light);
    fin.position.set(-0.18 + i * 0.12, 0.08, -0.02);
    const gpuStrip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.30), m.emissive);
    gpuStrip.position.set(-0.18 + i * 0.12, 0.195, -0.02);
    bladeGroup.add(fin, gpuStrip);
  }

  // 8 crisp horizontal GPU load LEDs across the upper bezel of the sliding blade faceplate
  const leds: THREE.Mesh[] = [];
  const ledGeo = new THREE.BoxGeometry(0.036, 0.036, 0.03);
  for (let i = 0; i < 8; i++) {
    const led = new THREE.Mesh(ledGeo, m.emissive);
    led.position.set(-0.19 + i * 0.054, 0.075, 0.305);
    leds.push(led);
    bladeGroup.add(led);
  }

  // Subtle rising heat shimmer voxels above exhaust
  const heatGroup = new THREE.Group();
  const heatVoxels: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const v = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), m.emissive);
    heatVoxels.push(v);
    heatGroup.add(v);
  }
  heatGroup.visible = false;
  chassisGroup.add(heatGroup);

  enableShadows(root, true, true);
  heatGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const slideFrac = clamp(pose.blade / 4);
      bladeGroup.position.z = 0.04 + slideFrac * 0.32 + (hovered && slideFrac < 0.01 ? 0.05 : 0);

      // LED patterns: slow patrol on idle, fast sweep on hover, epoch cascade on activate/hold
      leds.forEach((led, i) => {
        if (pose.amount > 0.05) {
          const lit = i < Math.ceil(pose.leds);
          const pulse = pose.mode === 'hold' ? Math.sin(t * 7 + i * 1.1) > -0.65 : true;
          led.visible = lit && pulse;
        } else if (hovered) {
          const sweep = Math.floor(t * 10) % 8;
          led.visible = i === sweep || i === (sweep + 1) % 8;
        } else {
          const patrol = Math.floor(t * 2.2) % 8;
          led.visible = i === patrol || i === (patrol + 4) % 8;
        }
      });

      heatGroup.visible = pose.amount > 0.35;
      if (heatGroup.visible) {
        heatVoxels.forEach((v, i) => {
          const phase = (t * 0.85 + i * 0.2) % 1;
          v.position.set(-0.2 + i * 0.1, 1.08 + phase * 0.38, -0.05 + Math.sin(t * 3 + i) * 0.05);
        });
      }
    },
  };
}

export interface RoamingDogHandle {
  root: THREE.Group;
  updateRoaming(params: {
    x: number;
    z: number;
    yaw: number;
    trotting: boolean;
    gaitPhase: number;
    resting: boolean;
    charging: boolean;
    battery: number;
    turbo: boolean;
    climbY: number;
    climbPitch: number;
    stairGait: boolean;
    spinning: boolean;
    greetBounce: number;
    diveProgress: number;
    hovered: boolean;
    time: number;
  }): void;
}

/**
 * AUTONOMOUS LAB COMPANION — Roaming Unitree Go2 Quadruped (patrols the open lab floor!)
 */
export function createRoamingQuadruped(baseMats: PaletteMaterials): RoamingDogHandle {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  const bodyRoot = new THREE.Group();
  root.add(bodyRoot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.45;
  bodyRoot.add(torsoGroup);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.17, 0.30), m.light);
  torsoGroup.add(torso);

  const topShell = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.26), m.light);
  topShell.position.y = 0.10;
  torsoGroup.add(topShell);

  // Sleek tapered quadruped head with dark binocular stereo visor & twin glowing camera eyes + cute stubby antenna tail!
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.15, 0.24), m.light);
  head.position.set(0.39, 0.03, 0);
  torsoGroup.add(head);

  const faceMask = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.095, 0.20), m.dark);
  faceMask.position.set(0.49, 0.03, 0);
  torsoGroup.add(faceMask);

  for (const ez of [-0.055, 0.055]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.045), m.emissive);
    eye.position.set(0.505, 0.035, ez);
    torsoGroup.add(eye);
  }

  // Cute stubby rear tail/antenna nub + dark side cooling vents on torso
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.05, 0.06), m.primary);
  tail.position.set(-0.37, 0.08, 0);
  tail.rotation.z = -0.45;
  torsoGroup.add(tail);

  for (const sz of [-0.155, 0.155]) {
    const sidePlate = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.02), m.primary);
    sidePlate.position.set(0, -0.01, sz);
    torsoGroup.add(sidePlate);
  }

  // Top Livox Mid-360 radar puck
  const lidarMount = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.05, 10), m.primary);
  lidarMount.position.set(0.18, 0.145, 0);
  torsoGroup.add(lidarMount);

  const lidarDome = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.09, 12), m.mid);
  lidarDome.position.set(0.18, 0.21, 0);
  torsoGroup.add(lidarDome);

  const lidarGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.028, 12), m.emissive);
  lidarGlow.position.set(0.18, 0.21, 0);
  torsoGroup.add(lidarGlow);

  interface LegRig { hip: THREE.Group; knee: THREE.Group; side: number; front: number }
  const legs: LegRig[] = [];
  const hipMotorGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.09, 10);
  const thighGeo = new THREE.BoxGeometry(0.09, 0.24, 0.08);
  const shinGeo = new THREE.CylinderGeometry(0.045, 0.036, 0.24, 8);
  const pawGeo = new THREE.SphereGeometry(0.048, 8, 8);

  const legCoords: [number, number][] = [
    [0.24, 0.17],
    [0.24, -0.17],
    [-0.24, 0.17],
    [-0.24, -0.17],
  ];
  for (const [lx, lz] of legCoords) {
    const hip = new THREE.Group();
    hip.position.set(lx, -0.02, lz);

    const motor = new THREE.Mesh(hipMotorGeo, m.primary);
    motor.rotation.x = Math.PI / 2;
    hip.add(motor);

    const thigh = new THREE.Mesh(thighGeo, m.light);
    thigh.position.set(-0.02, -0.11, lz > 0 ? 0.02 : -0.02);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(-0.03, -0.21, lz > 0 ? 0.02 : -0.02);
    const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), m.primary);
    kneeJoint.rotation.x = Math.PI / 2;
    knee.add(kneeJoint);

    const shin = new THREE.Mesh(shinGeo, m.light);
    shin.position.set(0.02, -0.11, 0);
    knee.add(shin);

    const paw = new THREE.Mesh(pawGeo, m.mid);
    paw.position.set(0.03, -0.22, 0);
    knee.add(paw);

    hip.add(knee);
    torsoGroup.add(hip);
    legs.push({ hip, knee, side: lz > 0 ? 1 : -1, front: lx > 0 ? 1 : -1 });
  }

  // 3-segment glowing battery indicator strip on Go2's rear back shell
  const batSegs: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.14), m.emissive);
    seg.position.set(-0.18 + i * 0.08, 0.132, 0);
    batSegs.push(seg);
    torsoGroup.add(seg);
  }

  // Rising golden charge sparks around Go2 while docked at the charging station
  const chargeGroup = new THREE.Group();
  const sparks: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), m.emissive);
    sparks.push(sp);
    chargeGroup.add(sp);
  }
  chargeGroup.visible = false;
  bodyRoot.add(chargeGroup);

  // Trailing paw dust puffs while trotting
  const dustGroup = new THREE.Group();
  const dusts: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.045), m.emissive);
    dusts.push(d);
    dustGroup.add(d);
  }
  dustGroup.visible = false;
  bodyRoot.add(dustGroup);

  enableShadows(root, true, true);
  dustGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
  chargeGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    updateRoaming({ x, z, yaw, trotting, gaitPhase, resting, charging, battery, turbo, climbY, climbPitch, stairGait, spinning, greetBounce, diveProgress, hovered, time }) {
      setHover(hovered);
      const dive = clamp(diveProgress);
      // Clean parabolic jump-in / jump-out arc: peaks around dive=0.35 then drops smoothly into shaft
      const diveArcY = dive > 0 ? Math.sin(Math.min(1, dive * 1.9) * Math.PI) * 0.34 - Math.pow(Math.max(0, (dive - 0.35) / 0.65), 1.8) * 1.35 : 0;
      const diveScale = dive > 0.45 ? Math.max(0.05, 1 - (dive - 0.45) / 0.55) : 1;
      root.position.set(x, climbY + diveArcY, z);
      root.scale.setScalar(1.08 * diveScale);
      bodyRoot.rotation.y = yaw;

      const t = time * 0.001;
      const gait = trotting ? Math.sin(gaitPhase) : 0;
      const breath = Math.sin(t * (charging ? 2.2 : 3.0)) * 0.012;
      const trotHop = trotting ? Math.abs(gait) * (stairGait ? 0.052 : turbo ? 0.068 : 0.045) : 0;
      const spinHop = spinning ? Math.abs(Math.sin(t * 12)) * 0.14 : 0;
      // Deep comfortable crouch when sitting in front of the charging dock!
      const crouch = dive <= 0 && !spinning ? (charging ? 0.175 : resting ? 0.055 : 0) : 0;

      torsoGroup.position.y = 0.45 + breath + trotHop + spinHop + greetBounce * 0.16 - crouch;
      torsoGroup.rotation.z =
        dive > 0.25
          ? -(dive - 0.25) * 1.05
          : Math.abs(climbPitch) > 0.01
            ? climbPitch
            : spinning
              ? 0.14
              : greetBounce > 0.05
                ? 0.14 * greetBounce
                : charging
                  ? 0.06
                  : resting
                    ? -0.05
                    : 0;

      legs.forEach(leg => {
        const pairSign = leg.front * leg.side;
        if (charging && dive <= 0) {
          leg.hip.rotation.z = leg.front > 0 ? -0.52 : -0.78;
          leg.knee.rotation.z = leg.front > 0 ? 0.92 : 1.18;
        } else {
          // On stairs: higher foot clearance & counter-rotated hip posture so legs stay vertical under pitched torso!
          const swingAmp = stairGait ? 0.62 : turbo ? 0.64 : 0.54;
          const swing = trotting ? gait * pairSign * swingAmp : spinning ? Math.sin(t * 16) * pairSign * 0.45 : 0;
          const kneeAmp = stairGait ? 0.88 : 0.56;
          const kneeBend = trotting ? Math.max(0, gait * pairSign) * kneeAmp : resting ? 0.26 : 0;
          const pitchComp = Math.abs(climbPitch) > 0.01 ? -climbPitch * 0.55 : 0;
          leg.hip.rotation.z = 0.12 + swing + pitchComp - (resting ? 0.14 : 0) + dive * 0.35;
          leg.knee.rotation.z = -0.26 - kneeBend;
        }
      });

      // Back shell 3-bar battery telemetry strip
      const lit = Math.max(1, Math.ceil((battery / 100) * 3));
      const pulseOn = charging ? Math.sin(t * 7) > -0.2 : battery <= 24 ? Math.sin(t * 10) > 0 : true;
      batSegs.forEach((seg, i) => {
        if (charging && i === lit - 1) seg.visible = pulseOn;
        else if (battery <= 24 && i === 0) seg.visible = pulseOn;
        else seg.visible = i < lit;
      });

      chargeGroup.visible = (charging || spinning || climbY > 0.25) && dive <= 0.05;
      if (chargeGroup.visible) {
        sparks.forEach((sp, i) => {
          const p = (t * (spinning ? 2.4 : 1.4) + i / sparks.length) % 1;
          const ang = i * ((Math.PI * 2) / sparks.length) + t * (spinning ? 4.0 : 1.6);
          sp.position.set(Math.cos(ang) * 0.42, 0.08 + p * 0.58, Math.sin(ang) * 0.30);
          const sc = Math.sin(p * Math.PI);
          sp.scale.setScalar(Math.max(0.05, sc));
        });
      }

      dustGroup.visible = trotting && dive <= 0.05;
      if (trotting) {
        dusts.forEach((d, i) => {
          const p = (t * (turbo ? 6.5 : 4.5) + i * 0.19) % 1;
          d.position.set(-0.34 - p * (turbo ? 0.34 : 0.22), 0.03 + p * 0.16, (i % 2 === 0 ? 0.16 : -0.16));
        });
      }
    },
  };
}

/**
 * 3A. PROJECTS (LEFT UNIT) — Unitree Go2 Quadruped Robot
 */
export function createQuadruped(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  const bodyRoot = new THREE.Group();
  // Clean 3/4 side-front orientation so sleek torso, visor head, Livox puck & all 4 legs shine in light
  bodyRoot.rotation.y = Math.PI / 6;
  root.add(bodyRoot);

  const torsoGroup = new THREE.Group();
  torsoGroup.position.y = 0.45;
  bodyRoot.add(torsoGroup);

  // Sleek chamfered quadruped body (using light/primary so legs & body stay vivid on pitch-black stage)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.17, 0.30), m.light);
  torsoGroup.add(torso);

  const topShell = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.05, 0.26), m.light);
  topShell.position.y = 0.10;
  torsoGroup.add(topShell);

  // Front tapered head + glowing depth camera visor
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.24), m.light);
  head.position.set(0.38, 0.02, 0);
  torsoGroup.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.18), m.emissive);
  visor.position.set(0.47, 0.025, 0);
  torsoGroup.add(visor);

  // Top-mounted Livox Mid-360 radar puck on front-upper back
  const lidarMount = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.05, 10), m.primary);
  lidarMount.position.set(0.18, 0.145, 0);
  torsoGroup.add(lidarMount);

  const lidarDome = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.095, 0.09, 12), m.mid);
  lidarDome.position.set(0.18, 0.21, 0);
  torsoGroup.add(lidarDome);

  const lidarGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.028, 12), m.emissive);
  lidarGlow.position.set(0.18, 0.21, 0);
  torsoGroup.add(lidarGlow);

  // Sweeping LiDAR fan wedge visible during active scan
  const lidarArc = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.62, 16, 1, -0.45, 0.9), m.holo);
  lidarArc.rotation.x = -Math.PI / 2;
  lidarArc.position.set(0.18, 0.215, 0);
  lidarArc.visible = false;
  torsoGroup.add(lidarArc);

  // 4 true 2-segment articulated legs (sturdy thickness so all 4 legs read crisply at 2x pixel scale!)
  interface LegRig { hip: THREE.Group; knee: THREE.Group; side: number; front: number }
  const legs: LegRig[] = [];
  const hipMotorGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.09, 10);
  const thighGeo = new THREE.BoxGeometry(0.09, 0.24, 0.08);
  const shinGeo = new THREE.CylinderGeometry(0.045, 0.036, 0.24, 8);
  const pawGeo = new THREE.SphereGeometry(0.048, 8, 8);

  const legCoords: [number, number][] = [
    [0.24, 0.17],   // FL
    [0.24, -0.17],  // FR
    [-0.24, 0.17],  // RL
    [-0.24, -0.17], // RR
  ];
  for (const [lx, lz] of legCoords) {
    const hip = new THREE.Group();
    hip.position.set(lx, -0.02, lz);

    const motor = new THREE.Mesh(hipMotorGeo, m.primary);
    motor.rotation.x = Math.PI / 2;
    hip.add(motor);

    const thigh = new THREE.Mesh(thighGeo, m.light);
    thigh.position.set(-0.02, -0.11, lz > 0 ? 0.02 : -0.02);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(-0.03, -0.21, lz > 0 ? 0.02 : -0.02);
    const kneeJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8), m.primary);
    kneeJoint.rotation.x = Math.PI / 2;
    knee.add(kneeJoint);

    const shin = new THREE.Mesh(shinGeo, m.light);
    shin.position.set(0.02, -0.11, 0);
    knee.add(shin);

    const paw = new THREE.Mesh(pawGeo, m.mid);
    paw.position.set(0.03, -0.22, 0);
    knee.add(paw);

    hip.add(knee);
    torsoGroup.add(hip);
    legs.push({ hip, knee, side: lz > 0 ? 1 : -1, front: lx > 0 ? 1 : -1 });
  }

  // Tiny voxel dust puffs popped under paws during trot
  const dustGroup = new THREE.Group();
  const dusts: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), m.emissive);
    dusts.push(d);
    dustGroup.add(d);
  }
  dustGroup.visible = false;
  root.add(dustGroup);

  enableShadows(root, true, true);
  dustGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const stepFrac = clamp(pose.dogX / 8); // 0 -> 1 as dog trots 2 steps forward
      const trotting = (pose.mode === 'activate' || pose.mode === 'return') && stepFrac > 0.01 && stepFrac < 0.99;

      // Advance cleanly along isometric forward axis (+0.28 in world X/Z)
      bodyRoot.position.set(stepFrac * 0.24, 0, stepFrac * 0.16);

      // Alert crouch stance once settled in active hold
      const crouch = pose.mode === 'hold' ? 1 : stepFrac > 0.85 ? (stepFrac - 0.85) / 0.15 : 0;
      const breath = Math.sin(t * 3.0) * 0.012;
      const bounce = trotting ? Math.abs(pose.gait) * 0.045 : 0;
      torsoGroup.position.y = 0.44 + breath + bounce - crouch * 0.065;
      torsoGroup.rotation.z = -crouch * 0.08 + (hovered && !trotting ? 0.05 : 0);

      // Diagonal trot gait: pair A (FL + RR) opposite pair B (FR + RL)
      legs.forEach(leg => {
        const pairSign = leg.front * leg.side; // +1 for FL/RR, -1 for FR/RL
        const swing = trotting ? pose.gait * pairSign * 0.52 : 0;
        const kneeBend = trotting ? Math.max(0, pose.gait * pairSign) * 0.55 : crouch * 0.34;
        leg.hip.rotation.z = 0.14 + swing - crouch * 0.18;
        leg.knee.rotation.z = -0.28 - kneeBend;
      });

      // LiDAR fan sweep when settled or hovered
      lidarArc.visible = crouch > 0.2 || hovered;
      if (lidarArc.visible) {
        lidarArc.rotation.z = Math.sin(t * 2.6) * 0.55;
      }

      // Paw dust puffs while trotting
      dustGroup.visible = trotting;
      if (trotting) {
        dusts.forEach((d, i) => {
          const p = (t * 4 + i * 0.22) % 1;
          d.position.set(
            bodyRoot.position.x - 0.28 + (i % 3) * 0.22 - p * 0.12,
            0.03 + p * 0.14,
            bodyRoot.position.z + (i < 3 ? 0.16 : -0.16),
          );
        });
      }
    },
  };
}

/**
 * 3B. PROJECTS (RIGHT UNIT) — ALOHA / Franka Dual-Arm Manipulation Workstation
 */
export function createDualArm(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  const benchGroup = new THREE.Group();
  benchGroup.rotation.y = Math.PI / 4; // Cleanly face isometric viewer
  root.add(benchGroup);

  // Manipulation table (sturdy aluminum extrusion style)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.065, 0.54), m.primary);
  tableTop.position.y = 0.38;
  benchGroup.add(tableTop);

  const tableTrim = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.02, 0.56), m.light);
  tableTrim.position.y = 0.415;
  benchGroup.add(tableTrim);

  // 4 table legs + cross-brace
  const legGeo = new THREE.BoxGeometry(0.055, 0.38, 0.055);
  for (const lx of [-0.38, 0.38]) {
    for (const lz of [-0.22, 0.22]) {
      const leg = new THREE.Mesh(legGeo, m.mid);
      leg.position.set(lx, 0.19, lz);
      benchGroup.add(leg);
    }
  }
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.04), m.dark);
  brace.position.set(0, 0.12, -0.18);
  benchGroup.add(brace);

  // Classic ALOHA rear overhead camera arch well clear behind the dual arms (z = -0.25)
  for (const gx of [-0.40, 0.40]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.04), m.mid);
    post.position.set(gx, 0.70, -0.25);
    benchGroup.add(post);
  }
  const archBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 0.045), m.primary);
  archBar.position.set(0, 0.98, -0.25);
  const topCam = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.09), m.dark);
  topCam.position.set(0, 0.97, -0.21);
  const topCamLens = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.03), m.emissive);
  topCamLens.position.set(0, 0.96, -0.165);
  benchGroup.add(archBar, topCam, topCamLens);

  // Target manipulation cube on the bench center (exact z = 0 plane aligned with both arms!)
  const CUBE_SIZE = 0.16;
  const CUBE_HALF = CUBE_SIZE / 2;
  const CUBE_REST_Y = 0.50;
  const cubeGroup = new THREE.Group();
  cubeGroup.position.set(0, CUBE_REST_Y, 0);
  const cubeMesh = new THREE.Mesh(new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE), m.light);
  const cubeAccent = new THREE.Mesh(new THREE.BoxGeometry(CUBE_SIZE + 0.006, 0.035, CUBE_SIZE + 0.006), m.emissive);
  cubeAccent.position.y = 0.055;
  cubeGroup.add(cubeMesh, cubeAccent);
  benchGroup.add(cubeGroup);

  // Grasp-confirm flash ring
  const graspRing = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.16, 16), m.emissive);
  graspRing.rotation.x = -Math.PI / 2;
  graspRing.visible = false;
  benchGroup.add(graspRing);

  // Twin articulated 6-DoF Franka/ALOHA arms solved with exact 2-link analytic IK so jaws physically clamp the cube!
  const SHOULDER_X = 0.36;
  const SHOULDER_Y = 0.52;
  const L1 = 0.36;
  const L2 = 0.34;
  const PALM_DEPTH = 0.042; // Distance from wrist origin along local +Y to gripper palm inner face

  interface ArmRig { shoulder: THREE.Group; elbow: THREE.Group; wrist: THREE.Group; jawA: THREE.Mesh; jawB: THREE.Mesh; side: number }
  const arms: ArmRig[] = [];

  for (const side of [-1, 1]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.10, 0.10, 8), m.mid);
    base.position.set(side * SHOULDER_X, 0.46, 0);
    benchGroup.add(base);

    const shoulder = new THREE.Group();
    shoulder.position.set(side * SHOULDER_X, SHOULDER_Y, 0);
    const shJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 8), m.dark);
    shJoint.rotation.x = Math.PI / 2;
    shoulder.add(shJoint);

    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.075, L1, 0.07), m.primary);
    upperArm.position.y = L1 / 2;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = L1;
    const elJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.085, 8), m.dark);
    elJoint.rotation.x = Math.PI / 2;
    elbow.add(elJoint);

    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.062, L2, 0.06), m.light);
    forearm.position.y = L2 / 2;
    elbow.add(forearm);

    const wrist = new THREE.Group();
    wrist.position.y = L2;
    const flange = new THREE.Mesh(new THREE.BoxGeometry(0.095, PALM_DEPTH, 0.17), m.mid);
    flange.position.y = PALM_DEPTH / 2;
    wrist.add(flange);

    // Parallel gripper fingers extending straight along wrist +Y to wrap & clamp the front/back faces of the cube!
    const jawGeo = new THREE.BoxGeometry(0.036, 0.095, 0.032);
    const jawA = new THREE.Mesh(jawGeo, m.emissive);
    const jawB = new THREE.Mesh(jawGeo, m.emissive);
    jawA.position.set(0, PALM_DEPTH + 0.038, CUBE_HALF + 0.016);
    jawB.position.set(0, PALM_DEPTH + 0.038, -(CUBE_HALF + 0.016));
    wrist.add(jawA, jawB);

    elbow.add(wrist);
    shoulder.add(elbow);
    benchGroup.add(shoulder);
    arms.push({ shoulder, elbow, wrist, jawA, jawB, side });
  }

  enableShadows(root, true, true);
  graspRing.castShadow = false;

  const solveArmIK = (wristAbsX: number, wristY: number): { a1: number; a2: number } => {
    const u = SHOULDER_X - wristAbsX; // positive = inward toward cube center (x = 0)
    const v = wristY - SHOULDER_Y;    // positive = upward
    const minD = Math.abs(L1 - L2) + 0.01;
    const maxD = L1 + L2 - 0.01;
    const d = clamp(Math.hypot(u, v), minD, maxD);
    const phi = Math.atan2(u, v);
    const cosAlpha = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
    const alpha = Math.acos(cosAlpha);
    const cosBeta = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
    const a1 = phi - alpha;
    const a2 = Math.PI - Math.acos(cosBeta);
    return { a1, a2 };
  };

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const reach = pose.armReach; // 0 -> 1 reach down to flank the cube
      const grip = pose.grip;      // 0 -> 1 clamp jaws directly onto cube faces
      const liftFrac = clamp(pose.lift / 8); // 0 -> 1 lift cube while clamped

      const tremor = pose.mode === 'hold' ? Math.sin(t * 4.2) * 0.008 : 0;

      // Cube height rises ONLY while physically clamped by both arms
      const cubeY = CUBE_REST_Y + liftFrac * 0.25 + (liftFrac > 0.1 ? tremor : 0);
      cubeGroup.position.set(0, cubeY, 0);
      cubeGroup.rotation.y = 0; // Keep cube faces flush with parallel gripper pads!

      // Exact wrist target coordinates:
      // - Idle: parked gracefully above & wide of the cube (wristAbsX = 0.275, y = 0.80)
      // - Reach (grip=0): converged right beside the cube faces with open jaws
      // - Clamped (grip=1): gripper palm sits FLUSH against x = ±CUBE_HALF while jaws pinch z = ±CUBE_HALF!
      const clampedX = CUBE_HALF + PALM_DEPTH;
      const preGraspX = clampedX + 0.065;
      const idleX = 0.275;
      const idleY = hovered ? 0.74 : 0.80;

      const reachX = lerp(idleX, preGraspX, reach);
      const wristAbsX = lerp(reachX, clampedX, grip);
      const wristY = lerp(idleY, cubeY, reach);

      const { a1, a2 } = solveArmIK(wristAbsX, wristY);
      const jawSpread = lerp(hovered ? CUBE_HALF + 0.062 : CUBE_HALF + 0.052, CUBE_HALF + 0.014, grip);

      arms.forEach(arm => {
        arm.shoulder.rotation.z = arm.side * a1;
        arm.elbow.rotation.z = arm.side * a2;
        // Keep parallel gripper strictly horizontal pointing inward onto the cube faces!
        arm.wrist.rotation.z = arm.side * (Math.PI / 2 - (a1 + a2));
        arm.jawA.position.z = jawSpread;
        arm.jawB.position.z = -jawSpread;
      });

      const flash = grip > 0.65 && liftFrac < 0.35;
      graspRing.visible = flash;
      if (flash) {
        graspRing.position.set(0, cubeY, 0);
        const s = 1 + (1 - liftFrac) * 0.35;
        graspRing.scale.set(s, s, 1);
      }
    },
  };
}

/**
 * 4. BLOGS & NOTES — Illuminated Lab Research Desk: Open Codex Notebook + Articulated Architect Lamp + Retro Terminal
 */
export function createVrRig(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  const deskGroup = new THREE.Group();
  deskGroup.rotation.y = Math.PI / 4; // Clean isometric studio desk orientation
  root.add(deskGroup);

  // Sturdy black-and-gold studio research desk
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.58), m.primary);
  tableTop.position.y = 0.40;
  const tableTrim = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.022, 0.60), m.light);
  tableTrim.position.y = 0.435;
  const deskMat = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.012, 0.44), m.dark);
  deskMat.position.set(0.02, 0.45, 0.02);
  deskGroup.add(tableTop, tableTrim, deskMat);

  for (const lx of [-0.40, 0.40]) {
    for (const lz of [-0.23, 0.23]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.40, 0.055), m.mid);
      leg.position.set(lx, 0.20, lz);
      deskGroup.add(leg);
    }
  }
  const modestyBar = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.04, 0.04), m.dark);
  modestyBar.position.set(0, 0.16, -0.22);
  deskGroup.add(modestyBar);

  // Compact Retro-Futuristic Lab Terminal Monitor on back-left of desk
  const monGroup = new THREE.Group();
  monGroup.position.set(-0.25, 0.46, -0.11);
  monGroup.rotation.y = 0.20;
  deskGroup.add(monGroup);

  const monStand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.12), m.mid);
  monStand.position.y = 0.035;
  const monBody = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.23, 0.20), m.light);
  monBody.position.y = 0.185;
  const monScreen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.03), m.dark);
  monScreen.position.set(0, 0.19, 0.095);
  monGroup.add(monStand, monBody, monScreen);

  const termLines: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ln = new THREE.Mesh(new THREE.BoxGeometry(0.15 - i * 0.025, 0.022, 0.018), m.emissive);
    ln.position.set(-0.02, 0.23 - i * 0.042, 0.112);
    termLines.push(ln);
    monGroup.add(ln);
  }

  // Mini mechanical keyboard in front of monitor
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.10), m.mid);
  kb.position.set(-0.23, 0.465, 0.14);
  kb.rotation.y = 0.14;
  deskGroup.add(kb);

  // Sculptural Articulated Architect Desk Lamp placed cleanly on the FAR BACK-RIGHT corner (zero overlap with book!)
  const lampGroup = new THREE.Group();
  lampGroup.position.set(0.39, 0.455, -0.21);
  deskGroup.add(lampGroup);

  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.045, 8), m.dark);
  lampBase.position.y = 0.022;
  const armLow = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.34, 0.030), m.light);
  armLow.position.set(0.03, 0.19, -0.02);
  armLow.rotation.z = -0.18;
  const lampElbow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), m.dark);
  lampElbow.position.set(0.06, 0.36, -0.02);
  const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.26, 0.028), m.light);
  armTop.position.set(-0.03, 0.44, 0.04);
  armTop.rotation.z = 0.78;
  armTop.rotation.x = 0.34;

  const shadeGroup = new THREE.Group();
  shadeGroup.position.set(-0.11, 0.50, 0.11);
  shadeGroup.rotation.z = 0.42;
  shadeGroup.rotation.x = 0.24;
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.115, 8), m.primary);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 8), m.emissive);
  bulb.position.y = -0.048;
  bulb.visible = false;
  const shadeGlowRim = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.014, 6, 12), m.emissive);
  shadeGlowRim.rotation.x = Math.PI / 2;
  shadeGlowRim.position.y = -0.056;
  shadeGlowRim.visible = false;
  // Crisp warm golden light rays emanating from the lamp shade when switched ON!
  const lampRays: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.16, 0.018), m.emissive);
    const offset = (i - 1) * 0.065;
    ray.position.set(offset, -0.15, (i === 1 ? 0.03 : -0.02));
    ray.rotation.z = -offset * 2.8;
    ray.visible = false;
    lampRays.push(ray);
    shadeGroup.add(ray);
  }
  shadeGroup.add(shade, bulb, shadeGlowRim);
  lampGroup.add(lampBase, armLow, lampElbow, armTop, shadeGroup);

  // Subtle warm light-pool ring on the desk mat beneath the lamp when illuminated!
  const lampPool = new THREE.Mesh(new THREE.RingGeometry(0.20, 0.24, 24), m.emissive);
  lampPool.rotation.x = -Math.PI / 2;
  lampPool.position.set(0.15, 0.458, 0.09);
  lampPool.visible = false;
  deskGroup.add(lampPool);

  // Centerpiece Open Lab Research Notebook resting SOLIDLY on the desk mat (BOTH left & right pages always bright!)
  const bookGroup = new THREE.Group();
  bookGroup.position.set(0.15, 0.465, 0.09);
  bookGroup.rotation.y = -0.10;
  deskGroup.add(bookGroup);

  // Unshadowed crisp paper & warm gold-ink materials so shadows NEVER black out either open page!
  const paperMat = new THREE.MeshBasicMaterial({ color: 0xf40000 }); // Renders as crisp sunlit HW_BRIGHT (#fbe6a2)
  const inkMat = new THREE.MeshBasicMaterial({ color: 0x7c0000 });   // Renders as subtle warm gold text lines (HW_MID)

  const coverL = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.020, 0.275), m.primary);
  coverL.position.set(-0.108, 0, 0);
  const coverR = new THREE.Mesh(new THREE.BoxGeometry(0.205, 0.020, 0.275), m.primary);
  coverR.position.set(0.108, 0, 0);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.026, 0.285), m.mid);
  bookGroup.add(coverL, coverR, spine);

  const pageL = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.024, 0.242), paperMat);
  pageL.position.set(-0.102, 0.017, 0);
  const pageR = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.024, 0.242), paperMat);
  pageR.position.set(0.102, 0.017, 0);
  bookGroup.add(pageL, pageR);

  // Delicate readable ink lines on BOTH left and right pages (never blackening the page!)
  for (let i = 0; i < 3; i++) {
    const inkL = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.004, 0.014), inkMat);
    inkL.position.set(-0.102, 0.031, -0.068 + i * 0.064);
    const inkR = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.004, 0.014), inkMat);
    inkR.position.set(0.102, 0.031, -0.068 + i * 0.064);
    bookGroup.add(inkL, inkR);
  }

  // Physically hinged golden turning page at the spine: swipes 1:1 from right (0 rad) -> left (PI rad) on Swipe Left ←!
  const flipPagePivot = new THREE.Group();
  flipPagePivot.position.set(0, 0.033, 0);
  const flipSheet = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.008, 0.236), m.emissive);
  flipSheet.position.set(0.092, 0, 0);
  flipPagePivot.add(flipSheet);
  bookGroup.add(flipPagePivot);

  enableShadows(root, true, true);
  // Keep pages & lamp light elements shadow-free so BOTH open pages always stay crisp bright cream-gold!
  pageL.castShadow = pageL.receiveShadow = false;
  pageR.castShadow = pageR.receiveShadow = false;
  flipSheet.castShadow = flipSheet.receiveShadow = false;
  lampPool.castShadow = false;
  bulb.castShadow = false;
  shadeGlowRim.castShadow = false;
  lampRays.forEach(r => { r.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const active = clamp(pose.amount);

      // Physical 1:1 page turn from right (0.04 rad) -> left (PI - 0.04 rad) as user swipes left or scrolls!
      let flipAngle: number;
      if (pose.mode === 'hold') {
        flipAngle = Math.PI - 0.04;
      } else if (active > 0.01) {
        flipAngle = lerp(0.04, Math.PI - 0.04, active);
      } else if (hovered) {
        // Subtle inviting corner lift on hover hinting "swipe left to turn page"!
        flipAngle = 0.28 + Math.sin(t * 3.8) * 0.12;
      } else {
        flipAngle = 0.04;
      }
      flipPagePivot.rotation.z = flipAngle;
      // Show the bright turning sheet prominently whenever hovering/turning; once resting flat, both bright pages shine equally!
      flipSheet.visible = hovered || (flipAngle > 0.08 && flipAngle < Math.PI - 0.08);

      // Desk lamp is OFF when idle; clicks visibly ON (glowing bulb, glowing shade rim, warm rays & desk light pool) when entering Blogs & Notes!
      const lampOn = pose.mode === 'hold' || (pose.mode === 'activate' && active > 0.25) || active > 0.55;
      bulb.visible = lampOn || hovered;
      bulb.scale.setScalar(lampOn ? 1.25 : 0.72);
      shadeGlowRim.visible = lampOn;
      lampPool.visible = lampOn;
      lampRays.forEach((ray, i) => {
        ray.visible = lampOn;
        if (lampOn) ray.scale.y = 0.85 + Math.sin(t * 3.2 + i) * 0.15;
      });
      if (lampPool.visible) {
        const s = 0.98 + Math.sin(t * 2.4) * 0.04;
        lampPool.scale.setScalar(s);
      }

      // Retro terminal log lines animate cleanly while reading
      termLines.forEach((ln, i) => {
        ln.scale.x = lampOn || hovered ? 0.55 + Math.abs(Math.sin(t * 4.5 + i * 1.3)) * 0.55 : 0.85;
      });
    },
  };
}

/**
 * 5. CONTACT — Navigation Waypoint Beacon & Sculptural Goal Flag
 */
export function createWaypointFlag(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  // Solid octagonal survey pedestal
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.14, 8), m.primary);
  ped.position.y = 0.07;
  root.add(ped);

  const pedCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.10, 8), m.mid);
  pedCollar.position.y = 0.18;
  root.add(pedCollar);

  // Ground GOAL target ring
  const goalRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.40, 20), m.emissive);
  goalRing.rotation.x = -Math.PI / 2;
  goalRing.position.y = 0.02;
  root.add(goalRing);

  // Lower fixed mast sleeve
  const lowerMast = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.56, 8), m.mid);
  lowerMast.position.y = 0.48;
  root.add(lowerMast);

  // Telescopic upper mast + waving 3D pennant flag
  const upperGroup = new THREE.Group();
  upperGroup.position.y = 0.72;
  root.add(upperGroup);

  const upperPole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.52, 8), m.light);
  upperPole.position.y = 0.20;
  upperGroup.add(upperPole);

  // Top telemetry beacon orb
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), m.emissive);
  orb.position.y = 0.50;
  upperGroup.add(orb);

  // Bold subdivided 3D waving flag banner (oriented cleanly across isometric viewer!)
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, 0.30, 0);
  flagPivot.rotation.y = Math.PI / 4;
  upperGroup.add(flagPivot);

  const flagGeo = new THREE.PlaneGeometry(0.56, 0.28, 8, 2);
  flagGeo.translate(0.28, 0, 0);
  const flagMat = m.light.clone();
  flagMat.side = THREE.DoubleSide;
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagPivot.add(flagMesh);

  // Store base vertices for smooth sine cloth ripple
  const basePos = flagGeo.attributes.position.array.slice();

  // Expanding GOAL REACHED pulse rings
  const pulseRings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.37, 24), m.emissive);
    r.rotation.x = -Math.PI / 2;
    r.position.y = 0.025;
    r.visible = false;
    pulseRings.push(r);
    root.add(r);
  }

  enableShadows(root, true, true);
  goalRing.castShadow = false;
  pulseRings.forEach(r => { r.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const active = pose.amount;

      // Telescope mast upward in clear steps (1/3 -> 2/3 -> 3/3) & unfurl flag
      upperGroup.position.y = 0.56 + active * 0.42 + (hovered && active < 0.05 ? 0.04 : 0);
      flagPivot.scale.set(lerp(0.62, 1.08, active), 1, 1);
      orb.rotation.y = t * (1.2 + active * 3.0);

      // Real 3D cloth wave across flag mesh
      const pos = flagGeo.attributes.position;
      const amp = 0.025 + active * 0.055;
      const speed = 3.2 + active * 4.5;
      for (let i = 0; i < pos.count; i++) {
        const bx = basePos[i * 3];
        const wave = Math.sin(bx * 10 - t * speed) * amp * (bx / 0.56);
        pos.setZ(i, wave);
      }
      pos.needsUpdate = true;
      flagGeo.computeVertexNormals();

      // Goal ring scale + active pulse rings
      const baseScale = hovered ? 1.15 : 1.0;
      goalRing.scale.set(baseScale, baseScale, 1);

      pulseRings.forEach((ring, i) => {
        ring.visible = active > 0.15;
        if (ring.visible) {
          const p = (t * 0.75 + i * 0.5) % 1;
          const s = lerp(1.0, 2.7, p);
          ring.scale.set(s, s, 1);
        }
      });
    },
  };
}

/**
 * 6. HIDDEN EASTER EGG — Sim2Real Floor Hatch
 */
export interface AnimatedHatch {
  root: THREE.Group;
  update(open: number, hovered: boolean, time: number): void;
}

export function createSimHatch(baseMats: PaletteMaterials): AnimatedHatch {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  // Flush dark metallic floor frame
  const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.03, 0.84), m.mid);
  frameOuter.position.y = 0.015;
  root.add(frameOuter);

  // Dark shaft hole interior
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), new THREE.MeshBasicMaterial({ color: 0x000000 }));
  shaft.rotation.x = -Math.PI / 2;
  shaft.position.y = 0.032;
  root.add(shaft);

  // Subtle glowing ladder rungs inside the shaft (visible when hatch opens)
  const rungsGroup = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const rung = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.015, 0.035), m.emissive);
    rung.position.set(0, 0.035, -0.22 + i * 0.18);
    rungsGroup.add(rung);
  }
  rungsGroup.visible = false;
  root.add(rungsGroup);

  // Hinged lid pivoting around its back edge (-Z)
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.035, -0.35);
  root.add(lidPivot);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.04, 0.70), m.primary);
  lid.position.set(0, 0.02, 0.35);
  lidPivot.add(lid);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.045), m.dark);
  handle.position.set(0, 0.045, 0.56);
  lidPivot.add(handle);

  enableShadows(root, true, true);
  const setHover = createHoverHelper(root);

  return {
    root,
    update(open, hovered, time) {
      setHover(hovered);
      lidPivot.rotation.x = -open * (Math.PI * 0.62);
      rungsGroup.visible = open > 0.15;
      if (rungsGroup.visible) {
        const pulse = Math.sin(time * 0.005) > -0.3;
        rungsGroup.children.forEach((c, idx) => { c.visible = pulse || idx === 0; });
      }
    },
  };
}
