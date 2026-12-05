import * as THREE from 'three';
import { clamp, lerp, type LabPropId } from './constants';
import type { PaletteMaterials } from './HardwareModels3D';

export interface PropUpdateContext {
  time: number;
  hovered: boolean;
  activeFrac: number;
  clickCount: number;
  toggled: boolean;
  stage: number;
  progress: number;
  dogX: number;
  dogZ: number;
  dogBattery: number;
  dogCharging: boolean;
  gridX: number;
  gridZ: number;
}

export interface AnimatedLabProp {
  id: LabPropId;
  root: THREE.Group;
  update(ctx: PropUpdateContext): void;
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse(obj => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function cloneMats(base: PaletteMaterials): PaletteMaterials {
  return {
    primary: base.primary.clone(),
    light: base.light.clone(),
    mid: base.mid.clone(),
    dark: base.dark.clone(),
    emissive: base.emissive.clone(),
    holo: base.holo.clone(),
  };
}

function createHoverSetter(root: THREE.Group): (hovered: boolean) => void {
  let prev = false;
  return (hovered: boolean) => {
    if (hovered === prev) return;
    prev = hovered;
    root.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = obj.material;
      if (mat instanceof THREE.MeshPhongMaterial || mat instanceof THREE.MeshLambertMaterial) {
        mat.emissive.setHex(hovered ? 0x000028 : 0x000000);
      }
    });
  };
}

/** 1. Micro Quadrotor Drone on Gold 'H' Pad (Click -> toggles autonomous orbiting aerial patrol!) */
function createDroneProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.68), m.mid);
  pad.position.y = 0.025;
  root.add(pad);

  const hBarGeo = new THREE.BoxGeometry(0.05, 0.02, 0.34);
  const hLeft = new THREE.Mesh(hBarGeo, m.emissive);
  hLeft.position.set(-0.11, 0.052, 0);
  const hRight = new THREE.Mesh(hBarGeo, m.emissive);
  hRight.position.set(0.11, 0.052, 0);
  const hCross = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.02, 0.05), m.emissive);
  hCross.position.set(0, 0.052, 0);
  root.add(hLeft, hRight, hCross);

  const drone = new THREE.Group();
  drone.position.y = 0.14;
  root.add(drone);

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.22), m.light);
  drone.add(core);

  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.04), m.emissive);
  eye.position.set(0.11, 0, 0);
  drone.add(eye);

  const rotors: THREE.Mesh[] = [];
  for (const [ax, az] of [[0.20, 0.20], [0.20, -0.20], [-0.20, 0.20], [-0.20, -0.20]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.035, 0.045), m.primary);
    arm.position.set(ax * 0.5, 0, az * 0.5);
    arm.rotation.y = Math.atan2(az, ax);
    drone.add(arm);

    const motor = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.08, 0.065), m.dark);
    motor.position.set(ax, 0.02, az);
    drone.add(motor);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.035), m.emissive);
    blade.position.set(ax, 0.07, az);
    rotors.push(blade);
    drone.add(blade);
  }

  // Downward scanning cone visible while airborne
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.72, 4, 1, true), m.holo);
  scanCone.position.y = -0.40;
  scanCone.visible = false;
  drone.add(scanCone);

  enableShadows(root);
  scanCone.castShadow = false;
  const setHover = createHoverSetter(root);

  let flyBlend = 0;
  let orbitPhase = 0;

  return {
    id: 'drone',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const targetFly = ctx.toggled ? 1 : 0;
      flyBlend = lerp(flyBlend, targetFly, 0.08);
      if (flyBlend > 0.02) orbitPhase += 0.028 * flyBlend;

      const ox = Math.sin(orbitPhase) * 0.85 * flyBlend;
      const oz = Math.sin(orbitPhase * 2) * 0.52 * flyBlend;
      const alt = flyBlend > 0.02
        ? 0.96 * flyBlend + Math.sin(t * 4.2) * 0.05 * flyBlend
        : ctx.hovered ? 0.08 + Math.sin(t * 4) * 0.02 : 0;

      drone.position.set(ox, 0.14 + alt, oz);
      drone.rotation.y = flyBlend > 0.05 ? Math.atan2(-Math.cos(orbitPhase * 2), Math.cos(orbitPhase)) : 0;
      drone.rotation.z = -Math.cos(orbitPhase) * 0.12 * flyBlend;

      scanCone.visible = flyBlend > 0.35;
      if (scanCone.visible) scanCone.rotation.y = t * 1.6;

      const spinSpeed = flyBlend > 0.1 ? 36 : ctx.hovered ? 16 : 3.5;
      rotors.forEach((r, i) => { r.rotation.y = t * spinSpeed * (i % 2 === 0 ? 1 : -1); });
    },
  };
}

/** 2. Lab Espresso Machine & Mug Table (Click -> mug slides under spout, brews & buffs Go2!) */
function createCoffeeProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.44), m.primary);
  desk.position.y = 0.34;
  root.add(desk);
  for (const lx of [-0.26, 0.26]) {
    for (const lz of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.05), m.mid);
      leg.position.set(lx, 0.17, lz);
      root.add(leg);
    }
  }

  const machine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.26), m.light);
  machine.position.set(-0.10, 0.52, -0.02);
  root.add(machine);

  const frontRecess = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.06), m.dark);
  frontRecess.position.set(-0.10, 0.46, 0.10);
  root.add(frontRecess);

  const drip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.03), m.emissive);
  drip.position.set(-0.10, 0.48, 0.11);
  drip.visible = false;
  root.add(drip);

  const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.02), m.emissive);
  led.position.set(-0.02, 0.61, 0.12);
  root.add(led);

  const mug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), m.light);
  mug.position.set(0.17, 0.43, 0.04);
  root.add(mug);

  const steams: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), m.emissive);
    s.visible = false;
    steams.push(s);
    root.add(s);
  }

  enableShadows(root);
  steams.forEach(s => { s.castShadow = false; });
  drip.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'coffee',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const brewing = ctx.activeFrac > 0;
      // Slide mug under the spout during the first 65% of brew, then back out steaming hot!
      const underSpout = brewing ? Math.sin(Math.min(1, ctx.activeFrac / 0.72) * Math.PI) : 0;
      mug.position.set(lerp(0.17, -0.10, underSpout), 0.43, lerp(0.04, 0.12, underSpout));
      drip.visible = brewing && underSpout > 0.65;
      led.visible = brewing ? Math.sin(t * 24) > 0 : true;

      const steaming = brewing || ctx.hovered || ctx.clickCount > 0;
      steams.forEach((s, i) => {
        s.visible = steaming;
        if (steaming) {
          const p = (t * (brewing ? 1.8 : 0.75) + i * 0.25) % 1;
          s.position.set(mug.position.x + Math.sin(t * 4 + i) * 0.04, 0.52 + p * 0.44, mug.position.z);
          const sc = 1 - p * 0.5;
          s.scale.set(sc, sc, sc);
        }
      });
    },
  };
}

/** 3. Navigation Obstacle Cones & Crate (Click -> cones hop & rearrange into 3 course formations!) */
function createConesProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), m.primary);
  crate.position.set(-0.20, 0.14, -0.18);
  root.add(crate);
  const crateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), m.light);
  crateTrim.position.set(-0.20, 0.28, -0.18);
  root.add(crateTrim);

  const formations: [number, number][][] = [
    [[0.22, -0.14], [0.22, 0.22], [-0.14, 0.24]],     // Triangle
    [[0.24, -0.22], [0.24, 0.04], [0.24, 0.28]],      // Corridor line
    [[0.26, -0.20], [-0.02, 0.04], [0.26, 0.26]],     // Slalom zig-zag
  ];

  const cones: THREE.Group[] = [];
  for (let i = 0; i < 3; i++) {
    const c = new THREE.Group();
    c.position.set(formations[0][i][0], 0, formations[0][i][1]);
    const baseSq = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.04, 0.20), m.dark);
    baseSq.position.y = 0.02;
    const tier1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.14), m.light);
    tier1.position.y = 0.09;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.11), m.emissive);
    stripe.position.y = 0.17;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.07), m.primary);
    tip.position.y = 0.24;
    c.add(baseSq, tier1, stripe, tip);
    root.add(c);
    cones.push(c);
  }

  enableShadows(root);
  const setHover = createHoverSetter(root);

  return {
    id: 'cones',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const targetForm = formations[ctx.stage % formations.length];
      cones.forEach((c, i) => {
        c.position.x = lerp(c.position.x, targetForm[i][0], 0.14);
        c.position.z = lerp(c.position.z, targetForm[i][1], 0.14);
        if (ctx.activeFrac > 0) {
          const phase = clamp(ctx.activeFrac * 1.4 - i * 0.16);
          c.position.y = Math.sin(phase * Math.PI) * 0.28;
        } else {
          c.position.y = ctx.hovered ? Math.abs(Math.sin(t * 5 + i)) * 0.05 : 0;
        }
      });
    },
  };
}

/** 4. Spare Parts Rack & Articulated 5-Finger Dexterous Hand (Click -> Wave / Peace / Fist / Point!) */
function createShelfProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  for (const px of [-0.30, 0.30]) {
    for (const pz of [-0.18, 0.18]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.68, 0.045), m.mid);
      post.position.set(px, 0.34, pz);
      root.add(post);
    }
  }
  const lowShelf = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.40), m.primary);
  lowShelf.position.y = 0.24;
  const topShelf = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.40), m.primary);
  topShelf.position.y = 0.64;
  root.add(lowShelf, topShelf);

  for (const bx of [-0.14, 0.14]) {
    const bat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.20), m.light);
    bat.position.set(bx, 0.32, 0);
    root.add(bat);
  }

  const handPivot = new THREE.Group();
  handPivot.position.set(0, 0.68, 0);
  root.add(handPivot);

  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.09), m.dark);
  wrist.position.y = 0.04;
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.08), m.light);
  palm.position.y = 0.16;
  handPivot.add(wrist, palm);

  // 4 individually articulated finger pivots (index, middle, ring, pinky)
  const fingers: THREE.Group[] = [];
  for (let f = 0; f < 4; f++) {
    const fp = new THREE.Group();
    fp.position.set(-0.075 + f * 0.05, 0.24, 0);
    const len = 0.14 + (f === 1 || f === 2 ? 0.03 : 0);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.036, len, 0.04), m.primary);
    seg.position.y = len / 2;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.04), m.emissive);
    tip.position.y = len + 0.015;
    fp.add(seg, tip);
    handPivot.add(fp);
    fingers.push(fp);
  }

  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(0.10, 0.15, 0.02);
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), m.primary);
  thumb.position.set(0.04, 0.01, 0);
  thumbPivot.add(thumb);
  handPivot.add(thumbPivot);

  enableShadows(root);
  const setHover = createHoverSetter(root);

  // Poses: 0 = Open Wave, 1 = Peace (V), 2 = Fist, 3 = Point
  const curlMap = [
    [0.0, 0.0, 0.0, 0.0],     // Open
    [0.0, 0.0, 1.5, 1.5],     // Peace
    [1.55, 1.55, 1.55, 1.55], // Fist
    [0.0, 1.55, 1.55, 1.55],  // Point
  ];

  return {
    id: 'shelf',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const poseIdx = ctx.stage % 4;
      const curls = curlMap[poseIdx];
      fingers.forEach((fp, i) => {
        fp.rotation.x = lerp(fp.rotation.x, curls[i], 0.18);
        fp.rotation.z = poseIdx === 1 ? (i === 0 ? 0.18 : i === 1 ? -0.18 : 0) : 0;
      });
      thumbPivot.rotation.z = lerp(thumbPivot.rotation.z, poseIdx === 2 ? -0.55 : 0.35, 0.18);

      if (ctx.activeFrac > 0) {
        handPivot.rotation.z = Math.sin(ctx.activeFrac * Math.PI * 6) * 0.32;
      } else {
        handPivot.rotation.z = ctx.hovered ? Math.sin(t * 6) * 0.14 : Math.sin(t * 1.4) * 0.04;
      }
    },
  };
}

/** 5. Go2 Wireless Charging Dock (Syncs live with Go2 battery + inductive rings while Go2 crouches to charge!) */
function createChargerProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.66), m.mid);
  pad.position.set(0, 0.025, 0.14);
  root.add(pad);

  const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.60, 0.18), m.primary);
  pylon.position.set(0, 0.30, -0.22);
  root.add(pylon);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.20), m.light);
  cap.position.set(0, 0.62, -0.22);
  root.add(cap);

  const bars: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.03), m.emissive);
    bar.position.set(0, 0.16 + i * 0.105, -0.12);
    bars.push(bar);
    root.add(bar);
  }

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.30, 16), m.emissive);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.06, 0.18);
  ring.visible = false;
  root.add(ring);

  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.23, 16), m.emissive);
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.set(0, 0.062, 0.18);
  ring2.visible = false;
  root.add(ring2);

  enableShadows(root);
  ring.castShadow = false;
  ring2.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'charger',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      if (ctx.dogCharging) {
        const filled = Math.max(1, Math.min(4, Math.ceil((ctx.dogBattery / 100) * 4)));
        const blinkTop = Math.sin(t * 9) > 0;
        bars.forEach((b, i) => {
          b.visible = i < filled - 1 || (i === filled - 1 && (ctx.dogBattery >= 99 || blinkTop));
        });
      } else {
        const litCount = ctx.activeFrac > 0 ? 4 : Math.floor((t * (ctx.hovered ? 4.5 : 1.4)) % 4) + 1;
        bars.forEach((b, i) => { b.visible = i < litCount; });
      }

      const pulsing = ctx.dogCharging || ctx.activeFrac > 0 || ctx.hovered;
      ring.visible = pulsing;
      ring2.visible = ctx.dogCharging || ctx.activeFrac > 0;
      if (ring.visible) {
        const p1 = (t * (ctx.dogCharging ? 1.5 : 1.8)) % 1;
        ring.scale.setScalar(1 + p1 * (ctx.dogCharging || ctx.activeFrac > 0 ? 1.5 : 0.45));
      }
      if (ring2.visible) {
        const p2 = (t * 1.5 + 0.5) % 1;
        ring2.scale.setScalar(1 + p2 * 1.5);
      }
    },
  };
}

/** 6. Wheeled Policy Whiteboard (Click -> 3D flip + cycles 4 Embodied AI pixel diagrams!) */
function createWhiteboardProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  for (const fx of [-0.34, 0.34]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.88, 0.05), m.mid);
    leg.position.set(fx, 0.44, 0);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.34), m.dark);
    foot.position.set(fx, 0.025, 0);
    root.add(leg, foot);
  }

  const boardGroup = new THREE.Group();
  boardGroup.position.set(0, 0.56, 0);
  root.add(boardGroup);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.52, 0.06), m.primary);
  const surface = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.44, 0.07), m.dark);
  boardGroup.add(frame, surface);

  const bars: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.02), m.emissive);
    b.position.set(-0.04, 0.12 - i * 0.085, 0.042);
    bars.push(b);
    boardGroup.add(b);
  }

  enableShadows(root);
  const setHover = createHoverSetter(root);

  const patterns = [
    [0.92, 0.62, 1.0, 0.42],
    [0.45, 1.0, 0.55, 0.88],
    [1.0, 0.38, 0.84, 0.72],
    [0.65, 0.90, 0.42, 1.0],
  ];

  return {
    id: 'whiteboard',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      boardGroup.rotation.x = ctx.activeFrac > 0 ? Math.sin(ctx.activeFrac * Math.PI) * Math.PI : 0;
      const widths = patterns[ctx.stage % patterns.length];
      bars.forEach((b, i) => { b.scale.x = widths[i]; });
    },
  };
}

/** 7. Vicon Motion-Capture Camera Tower (Click -> toggles live real-time tracking of Unitree Go2!) */
function createMocapProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.32), m.mid);
  baseBox.position.y = 0.04;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.96, 0.08), m.primary);
  mast.position.y = 0.52;
  root.add(baseBox, mast);

  const camHead = new THREE.Group();
  camHead.position.y = 1.02;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), m.light);
  const irRing = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, 0.04), m.emissive);
  irRing.position.z = 0.11;
  const laserSight = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.65), m.emissive);
  laserSight.position.z = 0.44;
  laserSight.visible = false;
  camHead.add(body, irRing, laserSight);
  root.add(camHead);

  enableShadows(root);
  laserSight.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'mocap',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      if (ctx.toggled) {
        // Real-time 3D angle lock onto the roaming Unitree Go2!
        const desiredYaw = Math.atan2(ctx.dogX - ctx.gridX, ctx.dogZ - ctx.gridZ);
        camHead.rotation.y = desiredYaw;
        irRing.visible = Math.sin(t * 18) > -0.35;
        laserSight.visible = true;
      } else {
        camHead.rotation.y = Math.sin(t * 1.1) * 0.28;
        irRing.visible = true;
        laserSight.visible = false;
      }
    },
  };
}

/** 8. Dual-Monitor Teleop Console Desk (Click -> sends live commands to Go2 & cycles screen wave!) */
function createConsoleProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const desk = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.44), m.primary);
  desk.position.y = 0.38;
  root.add(desk);
  for (const lx of [-0.33, 0.33]) {
    for (const lz of [-0.17, 0.17]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.05), m.mid);
      leg.position.set(lx, 0.19, lz);
      root.add(leg);
    }
  }

  const screens: THREE.Mesh[] = [];
  for (const sx of [-0.17, 0.17]) {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.24, 0.05), m.dark);
    mon.position.set(sx, 0.56, -0.08);
    mon.rotation.y = sx < 0 ? 0.15 : -0.15;
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.02), m.emissive);
    glow.position.set(sx, 0.56, -0.045);
    glow.rotation.y = mon.rotation.y;
    screens.push(glow);
    root.add(mon, glow);
  }
  const kb = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.14), m.light);
  kb.position.set(0, 0.425, 0.10);
  root.add(kb);

  enableShadows(root);
  const setHover = createHoverSetter(root);
  return {
    id: 'console',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const busy = ctx.activeFrac > 0 || ctx.toggled;
      screens.forEach((s, i) => {
        s.scale.y = busy ? 0.35 + Math.abs(Math.sin(t * (ctx.activeFrac > 0 ? 18 : 7) + i * 1.4)) * 0.65 : ctx.hovered ? 0.88 : 1;
      });
    },
  };
}

/** 9. VLA Benchmark Cube Bin (Click -> 3-stage interactive cube stacking tower!) */
function createCubeBinProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const binBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.48), m.mid);
  binBase.position.y = 0.09;
  const binRim = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.04, 0.52), m.primary);
  binRim.position.y = 0.19;
  root.add(binBase, binRim);

  const cubes: THREE.Mesh[] = [];
  const restCoords: [number, number, number][] = [
    [-0.14, 0.25, -0.10],
    [0.14, 0.25, -0.08],
    [-0.10, 0.25, 0.12],
    [0.14, 0.25, 0.12],
  ];
  // Stage 1: neat 2-tier stack; Stage 2: tall 3-cube VLA tower!
  const stageCoords: [number, number, number][][] = [
    restCoords,
    [[-0.08, 0.25, 0], [0.08, 0.25, 0], [0, 0.39, 0], [0.16, 0.25, 0.13]],
    [[0, 0.25, 0], [0, 0.39, 0], [0, 0.53, 0], [0.16, 0.25, 0.12]],
  ];

  for (let i = 0; i < restCoords.length; i++) {
    const [cx, cy, cz] = restCoords[i];
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), i % 2 === 0 ? m.light : m.emissive);
    c.position.set(cx, cy, cz);
    cubes.push(c);
    root.add(c);
  }

  enableShadows(root);
  const setHover = createHoverSetter(root);
  return {
    id: 'cubebin',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const targets = stageCoords[ctx.stage % stageCoords.length];
      cubes.forEach((c, i) => {
        const hop = ctx.activeFrac > 0 ? Math.sin(clamp(ctx.activeFrac * 1.3 - i * 0.1) * Math.PI) * 0.22 : 0;
        c.position.x = lerp(c.position.x, targets[i][0], 0.16);
        c.position.z = lerp(c.position.z, targets[i][2], 0.16);
        const hoverBob = ctx.hovered && ctx.stage === 0 ? Math.abs(Math.sin(t * 5 + i)) * 0.04 : 0;
        c.position.y = lerp(c.position.y, targets[i][1] + hop + hoverBob, 0.22);
        c.rotation.y = ctx.stage === 0 ? i * 0.4 : 0;
      });
    },
  };
}

/** 10. Mini Wheeled SLAM Rover (Click -> toggles autonomous mini-grid mapping loop!) */
function createRoverProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const rover = new THREE.Group();
  root.add(rover);

  const lower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.42), m.primary);
  lower.position.y = 0.11;
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.36), m.light);
  upper.position.y = 0.26;
  const dome = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.10, 0.16), m.dark);
  dome.position.y = 0.35;
  const scanDot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.17), m.emissive);
  scanDot.position.y = 0.36;
  const lidarRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 16), m.emissive);
  lidarRing.rotation.x = -Math.PI / 2;
  lidarRing.position.y = 0.03;
  lidarRing.visible = false;
  rover.add(lower, upper, dome, scanDot, lidarRing);

  for (const wx of [-0.22, 0.22]) {
    const wheel = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.16), m.dark);
    wheel.position.set(wx, 0.07, 0);
    rover.add(wheel);
  }
  for (const [px, pz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.035), m.mid);
    pillar.position.set(px, 0.19, pz);
    rover.add(pillar);
  }

  enableShadows(root);
  lidarRing.castShadow = false;
  const setHover = createHoverSetter(root);

  let loopPhase = 0;
  return {
    id: 'rover',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      if (ctx.toggled) {
        loopPhase += 0.022;
        const rx = 0.42 + Math.cos(loopPhase) * 0.42;
        const rz = -0.35 + Math.sin(loopPhase) * 0.38;
        rover.position.x = lerp(rover.position.x, rx, 0.12);
        rover.position.z = lerp(rover.position.z, rz, 0.12);
        rover.rotation.y = Math.atan2(-Math.sin(loopPhase), Math.cos(loopPhase));
        rover.position.y = Math.abs(Math.sin(t * 14)) * 0.015;
        lidarRing.visible = true;
        lidarRing.scale.setScalar(1 + ((t * 1.4) % 1) * 0.85);
      } else {
        rover.position.x = lerp(rover.position.x, 0, 0.08);
        rover.position.z = lerp(rover.position.z, 0, 0.08);
        rover.position.y = 0;
        rover.rotation.y = ctx.hovered ? Math.sin(t * 4) * 0.25 : 0.4;
        lidarRing.visible = false;
      }
    },
  };
}

/** 11. Compact OXE Dataset RAID Storage Cube (Click -> toggles active high-speed RAID sync!) */
function createNasProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.44), m.primary);
  box.position.y = 0.23;
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.46), m.light);
  top.position.y = 0.47;
  root.add(box, top);

  const leds: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.30, 0.04), m.dark);
    bay.position.set(-0.15 + i * 0.10, 0.22, 0.22);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), m.emissive);
    led.position.set(-0.15 + i * 0.10, 0.34, 0.235);
    leds.push(led);
    root.add(bay, led);
  }

  enableShadows(root);
  const setHover = createHoverSetter(root);
  return {
    id: 'nas',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const syncing = ctx.toggled || ctx.activeFrac > 0;
      const speed = syncing ? 14 : ctx.hovered ? 8 : 2.2;
      const activeIdx = Math.floor(t * speed) % 4;
      leds.forEach((l, i) => { l.visible = syncing ? i <= activeIdx : i === activeIdx; });
    },
  };
}

/** 12. Cozy Voxel Lab Bonsai / Cactus (Click -> 3-stage water, bloom & orbiting fireflies!) */
function createPlantProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const pot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.32), m.primary);
  pot.position.y = 0.12;
  const potRim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.36), m.light);
  potRim.position.y = 0.25;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.28), m.dark);
  soil.position.y = 0.26;
  root.add(pot, potRim, soil);

  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.14), m.mid);
  stem.position.y = 0.44;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.10), m.mid);
  armL.position.set(-0.12, 0.46, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.10), m.mid);
  armR.position.set(0.12, 0.40, 0);
  const flowerTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.10, 0.12), m.emissive);
  flowerTop.position.y = 0.66;
  const flowerSide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.08), m.emissive);
  flowerSide.position.set(-0.12, 0.56, 0);
  root.add(stem, armL, armR, flowerTop, flowerSide);

  const flies: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.04), m.emissive);
    f.visible = false;
    flies.push(f);
    root.add(f);
  }

  enableShadows(root);
  flies.forEach(f => { f.castShadow = false; });
  const setHover = createHoverSetter(root);
  return {
    id: 'plant',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const stage = ctx.stage % 4;
      const topScale = stage === 0 ? (ctx.hovered ? 0.35 : 0.01) : stage === 1 ? 0.65 : 1.15;
      const sideScale = stage >= 3 ? 1.0 : 0.01;
      flowerTop.scale.setScalar(lerp(flowerTop.scale.x, topScale, 0.16));
      flowerSide.scale.setScalar(lerp(flowerSide.scale.x, sideScale, 0.16));
      flowerTop.rotation.y = t * 2.0;

      flies.forEach((f, i) => {
        f.visible = stage >= 3;
        if (f.visible) {
          const ang = t * 1.8 + i * ((Math.PI * 2) / 3);
          f.position.set(Math.cos(ang) * 0.30, 0.62 + Math.sin(t * 3 + i) * 0.10, Math.sin(ang) * 0.30);
        }
      });
    },
  };
}

/** 13. Voxel CoreXY 3D Printer (Click -> prints a golden robot bracket layer-by-layer!) */
function createPrinterProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.54), m.mid);
  baseBox.position.y = 0.07;
  root.add(baseBox);

  // 4 CoreXY cube frame pillars + top rails
  for (const px of [-0.25, 0.25]) {
    for (const pz of [-0.23, 0.23]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.62, 0.05), m.primary);
      col.position.set(px, 0.44, pz);
      root.add(col);
    }
  }
  const topFrameF = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), m.light);
  topFrameF.position.set(0, 0.74, 0.23);
  const topFrameB = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), m.light);
  topFrameB.position.set(0, 0.74, -0.23);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.36), m.dark);
  bed.position.y = 0.16;
  root.add(topFrameF, topFrameB, bed);

  // Moving X-gantry & hotend nozzle
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.04, 0.05), m.light);
  gantry.position.set(0, 0.56, 0);
  const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.09), m.emissive);
  nozzle.position.set(0, 0.48, 0);
  root.add(gantry, nozzle);

  // Printed voxel bracket growing layer-by-layer on the bed!
  const printedPart = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.16), m.emissive);
  printedPart.position.set(0, 0.18, 0);
  printedPart.scale.y = 0.05;
  root.add(printedPart);

  enableShadows(root);
  const setHover = createHoverSetter(root);

  return {
    id: 'printer',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const prog = ctx.progress; // 0..1 continuous print progress
      const printing = ctx.toggled;
      if (printing) {
        const gz = Math.sin(t * 5.2) * 0.10;
        const gx = Math.cos(t * 7.8) * 0.10;
        const layerY = 0.26 + prog * 0.24;
        gantry.position.set(0, layerY + 0.08, gz);
        nozzle.position.set(gx, layerY, gz);
      } else {
        gantry.position.set(0, 0.62, -0.14);
        nozzle.position.set(-0.14, 0.54, -0.14);
      }
      const hScale = Math.max(0.05, prog);
      printedPart.scale.y = hScale;
      printedPart.position.y = 0.175 + (0.24 * hScale) / 2;
    },
  };
}

/** 14. Camera Calibration Checkerboard Stand (Click -> flips & cycles Checkerboard / AprilTag!) */
function createCalBoardProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.30), m.mid);
  stand.position.y = 0.03;
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.06), m.primary);
  pole.position.y = 0.26;
  root.add(stand, pole);

  const board = new THREE.Group();
  board.position.set(0, 0.62, 0);
  root.add(board);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.46, 0.05), m.dark);
  board.add(back);

  const tiles: THREE.Mesh[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const sq = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.02), (r + c) % 2 === 0 ? m.light : m.dark);
      sq.position.set(-0.165 + c * 0.11, 0.11 - r * 0.11, 0.03);
      tiles.push(sq);
      board.add(sq);
    }
  }
  const flashRing = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.50, 0.03), m.emissive);
  flashRing.visible = false;
  board.add(flashRing);

  enableShadows(root);
  const setHover = createHoverSetter(root);

  return {
    id: 'calboard',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      board.rotation.y = ctx.activeFrac > 0 ? ctx.activeFrac * Math.PI * 2 : ctx.stage * Math.PI * 0.5;
      flashRing.visible = ctx.activeFrac > 0.1 && ctx.activeFrac < 0.45;
      tiles.forEach((sq, idx) => {
        const mode = ctx.stage % 3;
        sq.visible = mode === 0 ? true : mode === 1 ? idx % 2 === 0 : idx === 5 || idx === 6 || idx === 0 || idx === 11;
      });
    },
  };
}

/** 15. Quadruped Locomotion Step-Test Stairs (Click -> golden elevation terrain laser sweep!) */
function createStairsProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.64), m.mid);
  s1.position.y = 0.07;
  const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.14, 0.64), m.primary);
  s2.position.set(0.13, 0.21, 0);
  const s3 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.64), m.light);
  s3.position.set(0.26, 0.35, 0);
  root.add(s1, s2, s3);

  const laserBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.68), m.emissive);
  laserBar.position.set(-0.32, 0.45, 0);
  laserBar.visible = false;
  root.add(laserBar);

  enableShadows(root);
  laserBar.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'stairs',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const scanning = ctx.toggled || ctx.activeFrac > 0;
      laserBar.visible = scanning;
      if (scanning) {
        const sweep = (t * 1.4) % 1;
        const x = lerp(-0.34, 0.34, sweep);
        const y = x < -0.10 ? 0.16 : x < 0.14 ? 0.30 : 0.44;
        laserBar.position.set(x, y, 0);
      }
    },
  };
}

/** 16. 360° LiDAR Calibration Turntable (Click -> toggles high-speed laser sweep!) */
function createTurntableProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.28, 8), m.mid);
  ped.position.y = 0.14;
  root.add(ped);

  const platter = new THREE.Group();
  platter.position.y = 0.30;
  root.add(platter);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 8), m.light);
  const sensor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), m.primary);
  sensor.position.y = 0.12;
  const optics = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.05, 0.19), m.emissive);
  optics.position.y = 0.13;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.92), m.emissive);
  beam.position.set(0, 0.13, 0.50);
  beam.visible = false;
  platter.add(disc, sensor, optics, beam);

  enableShadows(root);
  beam.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'turntable',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const active = ctx.toggled || ctx.activeFrac > 0;
      platter.rotation.y = t * (active ? 5.2 : ctx.hovered ? 2.2 : 0.65);
      beam.visible = active;
    },
  };
}

export function createAllLabProps(base: PaletteMaterials): Map<LabPropId, AnimatedLabProp> {
  const map = new Map<LabPropId, AnimatedLabProp>();
  const list = [
    createDroneProp(base),
    createCoffeeProp(base),
    createConesProp(base),
    createShelfProp(base),
    createChargerProp(base),
    createWhiteboardProp(base),
    createMocapProp(base),
    createConsoleProp(base),
    createCubeBinProp(base),
    createRoverProp(base),
    createNasProp(base),
    createPlantProp(base),
    createPrinterProp(base),
    createCalBoardProp(base),
    createStairsProp(base),
    createTurntableProp(base),
  ];
  for (const item of list) map.set(item.id, item);
  return map;
}
