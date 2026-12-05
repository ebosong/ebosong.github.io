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
 * 1. ABOUT ME — Stereo RGB-D Camera + Livox Mid-360 LiDAR Tripod
 */
export function createSensorRig(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  // Three sturdy splayed tripod legs connected solidly to central machined hub
  const hubY = 0.56;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.12, 8), m.mid);
  hub.position.y = hubY;
  root.add(hub);

  const legGeo = new THREE.CylinderGeometry(0.032, 0.026, 0.72, 6);
  const footGeo = new THREE.CylinderGeometry(0.045, 0.052, 0.04, 6);
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const fx = Math.cos(angle) * 0.34;
    const fz = Math.sin(angle) * 0.34;

    const leg = new THREE.Mesh(legGeo, m.primary);
    leg.position.set(fx * 0.52, hubY * 0.5, fz * 0.52);
    leg.lookAt(fx, 0, fz);
    leg.rotateX(Math.PI / 2);
    root.add(leg);

    const foot = new THREE.Mesh(footGeo, m.dark);
    foot.position.set(fx, 0.02, fz);
    root.add(foot);

    // Mid-height spreader strut
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.22), m.mid);
    strut.position.set(fx * 0.35, 0.24, fz * 0.35);
    strut.lookAt(0, 0.24, 0);
    root.add(strut);
  }

  // Solid center elevation column (no disconnected floating head!)
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.34, 8), m.light);
  column.position.y = hubY + 0.16;
  root.add(column);

  // Pan-tilt sensor head assembly
  const headGroup = new THREE.Group();
  headGroup.position.y = hubY + 0.34;
  headGroup.rotation.y = Math.PI / 4; // Face isometric viewer cleanly
  root.add(headGroup);

  // Gimbal mount base
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.18), m.mid);
  mount.position.y = 0.02;
  headGroup.add(mount);

  // RealSense-style wide stereo RGB-D bar
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.18), m.primary);
  bar.position.y = 0.13;
  headGroup.add(bar);

  const barTrim = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.03, 0.19), m.light);
  barTrim.position.y = 0.21;
  headGroup.add(barTrim);

  // Dual recessed optical lenses + center IR emitter
  const lensBezelGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12);
  const lensCoreGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.04, 12);
  for (const lx of [-0.16, 0.16]) {
    const bezel = new THREE.Mesh(lensBezelGeo, m.dark);
    bezel.rotation.x = Math.PI / 2;
    bezel.position.set(lx, 0.13, 0.09);
    headGroup.add(bezel);

    const core = new THREE.Mesh(lensCoreGeo, m.emissive);
    core.rotation.x = Math.PI / 2;
    core.position.set(lx, 0.13, 0.095);
    headGroup.add(core);
  }
  const irDot = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.03), m.emissive);
  irDot.position.set(0, 0.13, 0.095);
  headGroup.add(irDot);

  // Livox Mid-360 cylindrical LiDAR dome mounted solidly on top of stereo bar
  const lidarNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.06, 10), m.mid);
  lidarNeck.position.y = 0.24;
  headGroup.add(lidarNeck);

  const lidarBody = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.135, 0.14, 14), m.dark);
  lidarBody.position.y = 0.34;
  headGroup.add(lidarBody);

  const lidarRing = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 14), m.emissive);
  lidarRing.position.y = 0.35;
  headGroup.add(lidarRing);

  const lidarCap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.128, 0.05, 14), m.light);
  lidarCap.position.y = 0.43;
  headGroup.add(lidarCap);

  // Active scan effects: expanding floor scan ring + orbiting 3D point cloud
  const scanRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.39, 24), m.emissive);
  scanRing.rotation.x = -Math.PI / 2;
  scanRing.position.y = 0.025;
  scanRing.visible = false;
  root.add(scanRing);

  const cloudGroup = new THREE.Group();
  const cloudPts: THREE.Mesh[] = [];
  const ptGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
  for (let i = 0; i < 12; i++) {
    const pt = new THREE.Mesh(ptGeo, m.emissive);
    cloudPts.push(pt);
    cloudGroup.add(pt);
  }
  cloudGroup.visible = false;
  root.add(cloudGroup);

  enableShadows(root, true, true);
  scanRing.castShadow = false;
  cloudGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const active = pose.scan;
      // Smooth yaw sweep on active/hover; calm gentle gaze on idle
      const sweep = active > 0.01 ? Math.sin(t * 2.4) * 0.48 * active : hovered ? Math.sin(t * 2.0) * 0.16 : Math.sin(t * 0.7) * 0.07;
      headGroup.rotation.y = Math.PI / 4 + sweep;

      // Expanding Bayer-crisp LiDAR scan ring + sparse 3D point cloud
      const showFx = active > 0.04 || hovered;
      scanRing.visible = showFx;
      if (showFx) {
        const wave = active > 0.04 ? (t * 0.9) % 1 : 0.35 + Math.sin(t * 2.4) * 0.08;
        const s = lerp(0.85, active > 0.04 ? 2.5 : 1.35, wave);
        scanRing.scale.set(s, s, 1);
      }

      cloudGroup.visible = active > 0.15;
      if (cloudGroup.visible) {
        cloudPts.forEach((pt, i) => {
          const ang = (i / cloudPts.length) * Math.PI * 2 + t * 0.9;
          const r = (0.48 + (i % 3) * 0.18) * active;
          const y = 0.25 + ((i * 0.19) % 0.85) + Math.sin(t * 2.5 + i) * 0.05;
          pt.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        });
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

  // Main outer 4U server rack tower
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.96, 0.62), m.primary);
  body.position.y = 0.53;
  chassisGroup.add(body);

  // Top beveled cap + exhaust vent strips
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.045, 0.64), m.light);
  topCap.position.y = 1.02;
  chassisGroup.add(topCap);

  // Front vertical rack rails (+Z face)
  for (const hx of [-0.30, 0.30]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.92, 0.06), m.light);
    rail.position.set(hx, 0.53, 0.30);
    chassisGroup.add(rail);
  }

  // Side ventilation ribs (+X face visible in 3/4 isometric view)
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.44), m.mid);
    rib.position.set(0.315, 0.18 + i * 0.13, 0);
    chassisGroup.add(rib);
  }

  // Lower 3 stacked GPU blades on front (+Z) with crisp dark slots
  for (let i = 0; i < 3; i++) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.11, 0.05), m.mid);
    bay.position.set(0, 0.18 + i * 0.15, 0.30);
    chassisGroup.add(bay);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.06), m.dark);
    slit.position.set(0, 0.18 + i * 0.15, 0.305);
    chassisGroup.add(slit);
  }

  // Upper sliding 8-GPU compute blade tray (slides forward along +Z)
  const bladeGroup = new THREE.Group();
  bladeGroup.position.set(0, 0.74, 0.04);
  chassisGroup.add(bladeGroup);

  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.32, 0.54), m.mid);
  bladeGroup.add(tray);

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.05), m.light);
  frontPlate.position.z = 0.27;
  bladeGroup.add(frontPlate);

  // 4 visible GPU heatsink fin blocks inside the sliding blade
  for (let i = 0; i < 4; i++) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.22, 0.38), m.primary);
    fin.position.set(-0.18 + i * 0.12, 0.08, -0.02);
    bladeGroup.add(fin);
  }

  // Front pull handle bar
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.03, 0.045), m.dark);
  handle.position.set(0, -0.08, 0.31);
  bladeGroup.add(handle);

  // 8 crisp horizontal GPU load LEDs across the top of the sliding blade faceplate
  const leds: THREE.Mesh[] = [];
  const ledGeo = new THREE.BoxGeometry(0.038, 0.038, 0.03);
  for (let i = 0; i < 8; i++) {
    const led = new THREE.Mesh(ledGeo, m.emissive);
    led.position.set(-0.21 + i * 0.06, 0.07, 0.295);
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

  // Front tapered head + glowing optical visor facing +X
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.15, 0.24), m.light);
  head.position.set(0.38, 0.02, 0);
  torsoGroup.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.18), m.emissive);
  visor.position.set(0.47, 0.025, 0);
  torsoGroup.add(visor);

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
 * 4. BLOGS & NOTES — VR Headset + Dual 6-DoF Teleop Controllers on Display Dock
 */
export function createVrRig(baseMats: PaletteMaterials): AnimatedHardware {
  const m = cloneMaterials(baseMats);
  const root = new THREE.Group();

  const dockGroup = new THREE.Group();
  dockGroup.rotation.y = Math.PI / 4;
  root.add(dockGroup);

  // Clean beveled museum dock
  const dockBase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.10, 0.48), m.mid);
  dockBase.position.y = 0.05;
  dockGroup.add(dockBase);

  const dockTop = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.03, 0.44), m.primary);
  dockTop.position.y = 0.115;
  dockGroup.add(dockTop);

  // Center pedestal cradle for VR headset
  const cradle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.14, 8), m.dark);
  cradle.position.set(0, 0.19, -0.02);
  dockGroup.add(cradle);

  // VR Headset assembly (levitates smoothly on activation!)
  const visorGroup = new THREE.Group();
  visorGroup.position.set(0, 0.34, 0.02);
  dockGroup.add(visorGroup);

  // Sleek visor body
  const visorBody = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.21, 0.22), m.primary);
  visorGroup.add(visorBody);

  // Front curved glossy faceplate + glowing optical visor strip
  const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.04), m.dark);
  facePlate.position.z = 0.115;
  visorGroup.add(facePlate);

  const visorGlow = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.045, 0.025), m.emissive);
  visorGlow.position.set(0, 0.01, 0.13);
  visorGroup.add(visorGlow);

  // Rigid headstrap arc extending backward
  const strapArc = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.028, 8, 16, Math.PI), m.light);
  strapArc.rotation.x = Math.PI / 2;
  strapArc.rotation.z = Math.PI;
  strapArc.position.set(0, 0.02, -0.06);
  visorGroup.add(strapArc);

  const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.28), m.mid);
  topStrap.position.set(0, 0.11, -0.11);
  visorGroup.add(topStrap);

  // Translucent Bayer-dithered 3D holographic POV cone projected above/in front on activation
  const holoCone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.62, 4, 1, true), m.holo);
  holoCone.rotation.x = Math.PI;
  holoCone.rotation.y = Math.PI / 4;
  holoCone.position.set(0, 0.44, 0.06);
  holoCone.visible = false;
  visorGroup.add(holoCone);

  const holoBars: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.26 - i * 0.05, 0.025, 0.02), m.emissive);
    bar.position.set(0, 0.34 + i * 0.11, 0.08);
    bar.visible = false;
    holoBars.push(bar);
    visorGroup.add(bar);
  }

  // Twin ergonomic 6-DoF teleop tracking-ring controllers (left & right)
  const controllers: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const ctrl = new THREE.Group();
    ctrl.position.set(side * 0.29, 0.20, 0.08);

    const gripHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.032, 0.18, 8), m.dark);
    gripHandle.rotation.x = 0.35;
    ctrl.add(gripHandle);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 16), m.light);
    ring.position.set(0, 0.09, 0.03);
    ring.rotation.x = 0.65;
    ctrl.add(ring);

    const ledDot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.03), m.emissive);
    ledDot.position.set(0, 0.08, 0.07);
    ctrl.add(ledDot);

    dockGroup.add(ctrl);
    controllers.push(ctrl);
  }

  enableShadows(root, true, true);
  holoCone.castShadow = false;
  holoBars.forEach(b => { b.castShadow = false; });

  const setHover = createHoverHelper(root);
  return {
    root,
    setHoverHighlight: setHover,
    update(pose, hovered) {
      setHover(hovered);
      const t = pose.time * 0.001;
      const active = pose.amount;
      const hoverLift = hovered && active < 0.05 ? 0.05 : 0;

      // Levitate VR visor & tilt teleop controllers into active operator grip
      visorGroup.position.y = 0.34 + active * 0.24 + hoverLift + (active > 0.1 ? Math.sin(t * 2.8) * 0.025 : 0);
      visorGroup.rotation.x = -active * 0.12;

      controllers.forEach((ctrl, idx) => {
        const side = idx === 0 ? -1 : 1;
        ctrl.position.y = 0.20 + active * 0.16 + hoverLift * 0.8 + (active > 0.1 ? Math.sin(t * 3.1 + idx) * 0.02 : 0);
        ctrl.rotation.z = side * (-0.18 + active * 0.34);
        ctrl.rotation.x = -active * 0.32;
      });

      const showHolo = active > 0.2;
      holoCone.visible = showHolo;
      if (showHolo) {
        holoCone.scale.set(active, active, active);
        holoCone.rotation.y = Math.PI / 4 + t * 0.6;
      }
      holoBars.forEach((bar, i) => {
        bar.visible = showHolo;
        if (showHolo) {
          bar.position.y = 0.28 + ((t * 0.28 + i * 0.33) % 1) * 0.38;
        }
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
