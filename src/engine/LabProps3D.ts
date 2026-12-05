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

/** 1. Micro Quadrotor Drone on Gold 'H' Pad (Click -> flies across the ENTIRE lab to escort & orbit above iEbo!) */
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

  // Downward escort tracking spotlight cone + ground spotlight ring
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.92, 4, 1, true), m.holo);
  scanCone.position.y = -0.50;
  scanCone.visible = false;
  drone.add(scanCone);

  enableShadows(root);
  scanCone.castShadow = false;
  const setHover = createHoverSetter(root);

  let curX = 0;
  let curY = 0.14;
  let curZ = 0;
  let orbitPhase = 0;

  return {
    id: 'drone',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const airborne = ctx.toggled;
      if (airborne) orbitPhase += 0.035;

      // In escort mode, fly smoothly in local prop space (scale 1.06) right over iEbo's live world position!
      const relDogX = (ctx.dogX - ctx.gridX) / 1.06;
      const relDogZ = (ctx.dogZ - ctx.gridZ) / 1.06;
      const targetX = airborne ? relDogX + Math.cos(orbitPhase) * 0.72 : 0;
      const targetZ = airborne ? relDogZ + Math.sin(orbitPhase) * 0.72 : 0;
      const targetY = airborne ? 1.18 + Math.sin(t * 4.5) * 0.07 : ctx.hovered ? 0.22 + Math.sin(t * 4) * 0.02 : 0.14;

      const prevX = curX;
      const prevZ = curZ;
      curX = lerp(curX, targetX, airborne ? 0.055 : 0.08);
      curZ = lerp(curZ, targetZ, airborne ? 0.055 : 0.08);
      curY = lerp(curY, targetY, 0.08);

      const vx = curX - prevX;
      const vz = curZ - prevZ;
      drone.position.set(curX, curY, curZ);
      if (airborne || Math.hypot(vx, vz) > 0.005) {
        drone.rotation.y = Math.atan2(-vz, vx);
        drone.rotation.z = clamp(-Math.hypot(vx, vz) * 2.2, -0.24, 0.24);
      } else {
        drone.rotation.y = lerp(drone.rotation.y, 0, 0.1);
        drone.rotation.z = lerp(drone.rotation.z, 0, 0.1);
      }

      scanCone.visible = curY > 0.45;
      if (scanCone.visible) scanCone.rotation.y = t * 1.8;

      const spinSpeed = curY > 0.24 ? 38 : ctx.hovered ? 16 : 3.5;
      rotors.forEach((r, i) => { r.rotation.y = t * spinSpeed * (i % 2 === 0 ? 1 : -1); });
    },
  };
}

/** 2. Lab Espresso Machine & Mug Table (Click -> slides mug, brews & blasts golden steam + buffs iEbo!) */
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

  const drip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.10, 0.035), m.emissive);
  drip.position.set(-0.10, 0.48, 0.11);
  drip.visible = false;
  root.add(drip);

  const led = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.032, 0.02), m.emissive);
  led.position.set(-0.02, 0.61, 0.12);
  root.add(led);

  const mug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), m.light);
  mug.position.set(0.17, 0.43, 0.04);
  root.add(mug);

  // Expanding golden aroma ring + rising steam voxel cloud
  const aromaRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.30, 16), m.emissive);
  aromaRing.rotation.x = -Math.PI / 2;
  aromaRing.position.y = 0.40;
  aromaRing.visible = false;
  root.add(aromaRing);

  const steams: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.058, 0.058), m.emissive);
    s.visible = false;
    steams.push(s);
    root.add(s);
  }

  enableShadows(root);
  steams.forEach(s => { s.castShadow = false; });
  drip.castShadow = false;
  aromaRing.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'coffee',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const brewing = ctx.activeFrac > 0;
      const underSpout = brewing ? Math.sin(Math.min(1, ctx.activeFrac / 0.72) * Math.PI) : 0;
      mug.position.set(lerp(0.17, -0.10, underSpout), 0.43, lerp(0.04, 0.12, underSpout));
      drip.visible = brewing && underSpout > 0.6;
      led.visible = brewing ? Math.sin(t * 26) > 0 : true;

      aromaRing.visible = brewing;
      if (brewing) {
        const s = 0.8 + ctx.activeFrac * 1.9;
        aromaRing.scale.setScalar(s);
        aromaRing.position.y = 0.40 + ctx.activeFrac * 0.35;
      }

      const steaming = brewing || ctx.hovered || ctx.clickCount > 0;
      steams.forEach((s, i) => {
        s.visible = steaming;
        if (steaming) {
          const p = (t * (brewing ? 2.1 : 0.85) + i / steams.length) % 1;
          s.position.set(mug.position.x + Math.sin(t * 4.5 + i) * 0.06, 0.52 + p * 0.56, mug.position.z + Math.cos(t * 3 + i) * 0.04);
          const sc = 1 - p * 0.55;
          s.scale.setScalar(sc);
        }
      });
    },
  };
}

/** 3. Laser Slalom Obstacle Cones (Click -> hop into 3 formations + ignite glowing laser tripwire gates!) */
function createConesProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), m.primary);
  crate.position.set(-0.22, 0.14, -0.20);
  root.add(crate);
  const crateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), m.light);
  crateTrim.position.set(-0.22, 0.28, -0.20);
  root.add(crateTrim);

  const formations: [number, number][][] = [
    [[0.22, -0.16], [0.22, 0.22], [-0.14, 0.24]],     // Triangle
    [[0.26, -0.24], [0.26, 0.02], [0.26, 0.28]],      // Laser Corridor
    [[0.28, -0.22], [-0.04, 0.04], [0.28, 0.28]],     // Racing Slalom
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

  // Glowing horizontal laser tripwire beams connecting cone 0->1 and 1->2 when activated!
  const beams: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.026, 1), m.emissive);
    b.visible = false;
    beams.push(b);
    root.add(b);
  }

  enableShadows(root);
  beams.forEach(b => { b.castShadow = false; });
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
          c.position.y = Math.sin(phase * Math.PI) * 0.30;
        } else {
          c.position.y = ctx.hovered ? Math.abs(Math.sin(t * 5 + i)) * 0.05 : 0;
        }
      });

      const showLasers = ctx.clickCount > 0 || ctx.hovered;
      for (let i = 0; i < 2; i++) {
        const a = cones[i].position;
        const b = cones[i + 1].position;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        beams[i].visible = showLasers && len > 0.05 && Math.sin(t * 16 + i) > -0.7;
        if (beams[i].visible) {
          beams[i].position.set((a.x + b.x) / 2, 0.18 + (a.y + b.y) / 2, (a.z + b.z) / 2);
          beams[i].scale.z = len;
          beams[i].rotation.y = Math.atan2(dx, dz);
        }
      }
    },
  };
}

/** 4. Spare Parts Rack & Rock-Paper-Scissors 5-Finger Dexterous Hand (Click -> 3-count shake & throws RPS!) */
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
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, 0.08), m.light);
  palm.position.y = 0.16;
  handPivot.add(wrist, palm);

  const fingers: THREE.Group[] = [];
  for (let f = 0; f < 4; f++) {
    const fp = new THREE.Group();
    fp.position.set(-0.075 + f * 0.05, 0.24, 0);
    const len = 0.15 + (f === 1 || f === 2 ? 0.03 : 0);
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.038, len, 0.042), m.primary);
    seg.position.y = len / 2;
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.032, 0.042), m.emissive);
    tip.position.y = len + 0.016;
    fp.add(seg, tip);
    handPivot.add(fp);
    fingers.push(fp);
  }

  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(0.11, 0.15, 0.02);
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.042, 0.042), m.primary);
  thumb.position.set(0.045, 0.01, 0);
  thumbPivot.add(thumb);
  handPivot.add(thumbPivot);

  const halo = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.27, 16), m.emissive);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.67;
  halo.visible = false;
  root.add(halo);

  enableShadows(root);
  halo.castShadow = false;
  const setHover = createHoverSetter(root);

  // RPS Poses: 0 = Rock (Fist), 1 = Paper (Open), 2 = Scissors (Peace V)
  const curlMap = [
    [1.6, 1.6, 1.6, 1.6], // Rock ✊
    [0.0, 0.0, 0.0, 0.0], // Paper ✋
    [0.0, 0.0, 1.6, 1.6], // Scissors ✌
  ];

  return {
    id: 'shelf',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      // During first 45% of activeFrac: rapid "1-2-3" RPS fist shake! Then reveal the thrown pose with flash halo!
      const shaking = ctx.activeFrac > 0 && ctx.activeFrac < 0.45;
      const poseIdx = shaking ? 0 : ctx.stage % 3;
      const curls = curlMap[poseIdx];
      fingers.forEach((fp, i) => {
        fp.rotation.x = lerp(fp.rotation.x, curls[i], 0.25);
        fp.rotation.z = poseIdx === 2 ? (i === 0 ? 0.22 : i === 1 ? -0.22 : 0) : poseIdx === 1 ? (1.5 - i) * 0.07 : 0;
      });
      thumbPivot.rotation.z = lerp(thumbPivot.rotation.z, poseIdx === 0 ? -0.58 : 0.35, 0.25);

      if (shaking) {
        handPivot.position.y = 0.68 + Math.abs(Math.sin(ctx.activeFrac * Math.PI * 6.5)) * 0.14;
        handPivot.rotation.z = Math.sin(ctx.activeFrac * Math.PI * 6.5) * 0.22;
      } else {
        handPivot.position.y = lerp(handPivot.position.y, 0.68, 0.2);
        handPivot.rotation.z = ctx.hovered ? Math.sin(t * 6) * 0.14 : Math.sin(t * 1.4) * 0.04;
      }
      halo.visible = ctx.activeFrac >= 0.45 && ctx.activeFrac < 0.92;
      if (halo.visible) halo.scale.setScalar(1 + (ctx.activeFrac - 0.45) * 1.6);
    },
  };
}

/** 5. iEbo Wireless Charging Dock (Synced LED bars + floating golden lightning hologram while charging!) */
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

  // Floating rotating golden voxel lightning bolt above the pylon while charging!
  const boltGroup = new THREE.Group();
  boltGroup.position.set(0, 0.88, -0.22);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.04), m.emissive);
  b1.position.set(0.03, 0.06, 0);
  b1.rotation.z = -0.35;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.04), m.emissive);
  b2.position.set(-0.03, -0.05, 0);
  b2.rotation.z = -0.35;
  boltGroup.add(b1, b2);
  boltGroup.visible = false;
  root.add(boltGroup);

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
  boltGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
  const setHover = createHoverSetter(root);

  return {
    id: 'charger',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      if (ctx.dogCharging) {
        const filled = Math.max(1, Math.min(4, Math.ceil((ctx.dogBattery / 100) * 4)));
        const blinkTop = Math.sin(t * 8) > 0;
        bars.forEach((b, i) => {
          b.visible = i < filled - 1 || (i === filled - 1 && (ctx.dogBattery >= 99 || blinkTop));
        });
      } else {
        const litCount = ctx.activeFrac > 0 ? 4 : Math.floor((t * (ctx.hovered ? 4.5 : 1.4)) % 4) + 1;
        bars.forEach((b, i) => { b.visible = i < litCount; });
      }

      boltGroup.visible = ctx.dogCharging || ctx.activeFrac > 0;
      if (boltGroup.visible) {
        boltGroup.position.y = 0.88 + Math.sin(t * 4.5) * 0.06;
        boltGroup.rotation.y = t * 2.4;
      }

      const pulsing = ctx.dogCharging || ctx.activeFrac > 0 || ctx.hovered;
      ring.visible = pulsing;
      ring2.visible = ctx.dogCharging || ctx.activeFrac > 0;
      if (ring.visible) {
        const p1 = (t * (ctx.dogCharging ? 1.4 : 1.8)) % 1;
        ring.scale.setScalar(1 + p1 * (ctx.dogCharging || ctx.activeFrac > 0 ? 1.55 : 0.45));
      }
      if (ring2.visible) {
        const p2 = (t * 1.4 + 0.5) % 1;
        ring2.scale.setScalar(1 + p2 * 1.55);
      }
    },
  };
}

/** 6. Holographic Policy Whiteboard (Click -> 360° flip + projects floating 3D neural-network hologram!) */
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

  // Floating 3D Neural-Net / Scene-Graph Hologram projected above the board once activated!
  const holoGroup = new THREE.Group();
  holoGroup.position.set(0, 1.06, 0.14);
  const holoCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), m.emissive);
  holoGroup.add(holoCore);
  const holoNodes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const node = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), m.emissive);
    holoNodes.push(node);
    holoGroup.add(node);
  }
  holoGroup.visible = false;
  root.add(holoGroup);

  enableShadows(root);
  holoGroup.traverse(o => { if (o instanceof THREE.Mesh) o.castShadow = false; });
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
      const t = ctx.time * 0.001;
      boardGroup.rotation.x = ctx.activeFrac > 0 ? Math.sin(ctx.activeFrac * Math.PI) * Math.PI : 0;
      const widths = patterns[ctx.stage % patterns.length];
      bars.forEach((b, i) => { b.scale.x = widths[i]; });

      holoGroup.visible = ctx.clickCount > 0 || ctx.hovered;
      if (holoGroup.visible) {
        holoCore.rotation.y = t * 2.2;
        holoCore.rotation.x = t * 1.1;
        holoNodes.forEach((n, i) => {
          const ang = t * 1.8 + i * ((Math.PI * 2) / 6);
          const r = 0.24 + (ctx.stage % 2) * 0.06;
          n.position.set(Math.cos(ang) * r, Math.sin(t * 2.5 + i) * 0.09, Math.sin(ang) * r);
        });
      }
    },
  };
}

/** 7. Vicon Motion-Capture Laser Tower (Click -> shoots a REAL 3D golden laser beam locked directly onto iEbo!) */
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
  camHead.add(body, irRing);

  // Dynamically stretched 3D laser beam + target ground lock ring right under iEbo!
  const laserPivot = new THREE.Group();
  laserPivot.position.set(0, 0, 0.11);
  const laserMesh = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 1), m.emissive);
  laserMesh.position.z = 0.5;
  laserPivot.add(laserMesh);
  laserPivot.visible = false;
  camHead.add(laserPivot);
  root.add(camHead);

  const lockRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.43, 16), m.emissive);
  lockRing.rotation.x = -Math.PI / 2;
  lockRing.visible = false;
  root.add(lockRing);

  enableShadows(root);
  laserMesh.castShadow = false;
  lockRing.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'mocap',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      if (ctx.toggled) {
        const dx = (ctx.dogX - ctx.gridX) / 1.06;
        const dz = (ctx.dogZ - ctx.gridZ) / 1.06;
        const horizDist = Math.hypot(dx, dz);
        const dy = 0.45 - 1.02;
        const totalLen = Math.hypot(horizDist, dy);

        camHead.rotation.y = Math.atan2(dx, dz);
        irRing.visible = Math.sin(t * 20) > -0.4;
        laserPivot.visible = true;
        laserPivot.rotation.x = Math.atan2(-dy, Math.max(0.05, horizDist));
        laserPivot.scale.z = Math.max(0.2, totalLen - 0.12);

        lockRing.visible = true;
        lockRing.position.set(dx, 0.04, dz);
        lockRing.rotation.z = t * 2.5;
        lockRing.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
      } else {
        camHead.rotation.y = Math.sin(t * 1.1) * 0.28;
        irRing.visible = true;
        laserPivot.visible = false;
        lockRing.visible = false;
      }
    },
  };
}

/** 8. Dual-Monitor Teleop Console Desk (Click -> live remote-control tricks for iEbo + floating REC hologram!) */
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

  // Floating radio telemetry rings above console when sending commands / recording!
  const waveRing = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.21, 16), m.emissive);
  waveRing.rotation.x = -Math.PI / 2;
  waveRing.position.set(0, 0.82, -0.04);
  waveRing.visible = false;
  root.add(waveRing);

  enableShadows(root);
  waveRing.castShadow = false;
  const setHover = createHoverSetter(root);
  return {
    id: 'console',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const busy = ctx.activeFrac > 0 || ctx.toggled;
      screens.forEach((s, i) => {
        s.scale.y = busy ? 0.3 + Math.abs(Math.sin(t * (ctx.activeFrac > 0 ? 20 : 8) + i * 1.4)) * 0.7 : ctx.hovered ? 0.88 : 1;
      });
      waveRing.visible = busy;
      if (busy) {
        const p = (t * 1.8) % 1;
        waveRing.position.y = 0.76 + p * 0.36;
        waveRing.scale.setScalar(0.7 + p * 1.4);
      }
    },
  };
}

/** 9. VLA Benchmark Cube Bin (Click -> 2-tier stack -> 3-cube tower -> 4-CUBE ANTI-GRAVITY ORBIT VORTEX!) */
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

  const vortexRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 16), m.emissive);
  vortexRing.rotation.x = -Math.PI / 2;
  vortexRing.position.y = 0.52;
  vortexRing.visible = false;
  root.add(vortexRing);

  enableShadows(root);
  vortexRing.castShadow = false;
  const setHover = createHoverSetter(root);
  return {
    id: 'cubebin',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const mode = ctx.stage % 4;
      vortexRing.visible = mode === 3;
      if (mode === 3) {
        // Stage 3: Anti-gravity helical vortex! All 4 cubes levitate and spin in mid-air!
        vortexRing.rotation.z = t * 2.8;
        vortexRing.position.y = 0.55 + Math.sin(t * 3) * 0.08;
        cubes.forEach((c, i) => {
          const ang = t * 2.6 + i * (Math.PI / 2);
          c.position.x = lerp(c.position.x, Math.cos(ang) * 0.26, 0.18);
          c.position.z = lerp(c.position.z, Math.sin(ang) * 0.26, 0.18);
          c.position.y = lerp(c.position.y, 0.56 + Math.sin(t * 3.8 + i * 1.5) * 0.18, 0.18);
          c.rotation.y = t * 3.2 + i;
          c.rotation.x = t * 1.9 + i;
        });
      } else {
        const targets = stageCoords[mode];
        cubes.forEach((c, i) => {
          const hop = ctx.activeFrac > 0 ? Math.sin(clamp(ctx.activeFrac * 1.3 - i * 0.1) * Math.PI) * 0.24 : 0;
          c.position.x = lerp(c.position.x, targets[i][0], 0.16);
          c.position.z = lerp(c.position.z, targets[i][2], 0.16);
          const hoverBob = ctx.hovered && mode === 0 ? Math.abs(Math.sin(t * 5 + i)) * 0.04 : 0;
          c.position.y = lerp(c.position.y, targets[i][1] + hop + hoverBob, 0.22);
          c.rotation.x = lerp(c.rotation.x, 0, 0.2);
          c.rotation.y = mode === 0 ? i * 0.4 : 0;
        });
      }
    },
  };
}

/** 10. Mini Wheeled SLAM Rover (Click -> drives mapping loop & drops glowing voxel SLAM trail markers!) */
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
  const laserRay = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.85), m.emissive);
  laserRay.position.set(0, 0.36, 0.45);
  laserRay.visible = false;
  const lidarRing = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.34, 16), m.emissive);
  lidarRing.rotation.x = -Math.PI / 2;
  lidarRing.position.y = 0.03;
  lidarRing.visible = false;
  rover.add(lower, upper, dome, scanDot, laserRay, lidarRing);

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

  // 8 persistent glowing voxel breadcrumb landmarks dropped along the SLAM loop!
  const markers: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const mk = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.08), m.emissive);
    mk.visible = false;
    markers.push(mk);
    root.add(mk);
  }

  enableShadows(root);
  lidarRing.castShadow = false;
  laserRay.castShadow = false;
  markers.forEach(mk => { mk.castShadow = false; });
  const setHover = createHoverSetter(root);

  let loopPhase = 0;
  return {
    id: 'rover',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      if (ctx.toggled) {
        loopPhase += 0.026;
        const rx = 0.46 + Math.cos(loopPhase) * 0.46;
        const rz = -0.36 + Math.sin(loopPhase) * 0.40;
        rover.position.x = lerp(rover.position.x, rx, 0.14);
        rover.position.z = lerp(rover.position.z, rz, 0.14);
        rover.rotation.y = Math.atan2(-Math.sin(loopPhase), Math.cos(loopPhase));
        rover.position.y = Math.abs(Math.sin(t * 14)) * 0.015;
        lidarRing.visible = true;
        lidarRing.scale.setScalar(1 + ((t * 1.4) % 1) * 0.85);
        laserRay.visible = true;
        laserRay.rotation.y = t * 7.5;
        markers.forEach((mk, i) => {
          const mp = loopPhase - (i + 1) * 0.45;
          mk.visible = mp > 0;
          if (mk.visible) {
            mk.position.set(0.46 + Math.cos(mp) * 0.46, 0.025, -0.36 + Math.sin(mp) * 0.40);
            mk.scale.setScalar(1 - i * 0.08);
          }
        });
      } else {
        rover.position.x = lerp(rover.position.x, 0, 0.08);
        rover.position.z = lerp(rover.position.z, 0, 0.08);
        rover.position.y = 0;
        rover.rotation.y = ctx.hovered ? Math.sin(t * 4) * 0.25 : 0.4;
        lidarRing.visible = false;
        laserRay.visible = false;
        markers.forEach(mk => { mk.visible = false; });
      }
    },
  };
}

/** 11. OXE Dataset RAID Cube (Click -> launches fountain of glowing golden voxel data packets upward!) */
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

  // Streaming data-packet voxels rising from the top of the RAID cube!
  const packets: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const pk = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), m.emissive);
    pk.visible = false;
    packets.push(pk);
    root.add(pk);
  }

  enableShadows(root);
  packets.forEach(p => { p.castShadow = false; });
  const setHover = createHoverSetter(root);
  return {
    id: 'nas',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const syncing = ctx.toggled || ctx.activeFrac > 0;
      const speed = syncing ? 15 : ctx.hovered ? 8 : 2.2;
      const activeIdx = Math.floor(t * speed) % 4;
      leds.forEach((l, i) => { l.visible = syncing ? i <= activeIdx : i === activeIdx; });

      packets.forEach((pk, i) => {
        pk.visible = syncing;
        if (syncing) {
          const p = (t * 1.45 + i / packets.length) % 1;
          const col = (i % 4) - 1.5;
          pk.position.set(col * 0.10 + Math.sin(t * 4 + i) * 0.03, 0.52 + p * 0.72, Math.cos(t * 3 + i) * 0.08);
          pk.rotation.y = t * 3 + i;
          pk.scale.setScalar(Math.sin(p * Math.PI));
        }
      });
    },
  };
}

/** 12. Cozy Voxel Lab Bonsai (Click -> water droplets splash + grows taller + multi-flower bloom + golden butterflies!) */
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

  const plantGroup = new THREE.Group();
  plantGroup.position.y = 0.26;
  root.add(plantGroup);

  const stem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.14), m.mid);
  stem.position.y = 0.18;
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.16, 0.10), m.mid);
  armL.position.set(-0.12, 0.20, 0);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.10), m.mid);
  armR.position.set(0.12, 0.15, 0);
  const flowerTop = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.11, 0.13), m.emissive);
  flowerTop.position.y = 0.40;
  const flowerSideL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.085), m.emissive);
  flowerSideL.position.set(-0.12, 0.31, 0);
  const flowerSideR = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.085), m.emissive);
  flowerSideR.position.set(0.12, 0.26, 0);
  plantGroup.add(stem, armL, armR, flowerTop, flowerSideL, flowerSideR);

  // Orbiting golden butterflies / fireflies + watering droplets on click
  const flies: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 0.07), m.emissive);
    f.visible = false;
    flies.push(f);
    root.add(f);
  }
  const drops: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.06, 0.035), m.emissive);
    d.visible = false;
    drops.push(d);
    root.add(d);
  }

  enableShadows(root);
  flies.forEach(f => { f.castShadow = false; });
  drops.forEach(d => { d.castShadow = false; });
  const setHover = createHoverSetter(root);
  return {
    id: 'plant',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const stage = ctx.stage % 4;
      const growthScale = 1 + stage * 0.14;
      plantGroup.scale.y = lerp(plantGroup.scale.y, growthScale, 0.12);

      const topScale = stage === 0 ? (ctx.hovered ? 0.35 : 0.01) : stage === 1 ? 0.65 : 1.18;
      const sideScale = stage >= 3 ? 1.05 : 0.01;
      flowerTop.scale.setScalar(lerp(flowerTop.scale.x, topScale, 0.16));
      flowerSideL.scale.setScalar(lerp(flowerSideL.scale.x, sideScale, 0.16));
      flowerSideR.scale.setScalar(lerp(flowerSideR.scale.x, sideScale, 0.16));
      flowerTop.rotation.y = t * 2.2;

      drops.forEach((d, i) => {
        d.visible = ctx.activeFrac > 0 && ctx.activeFrac < 0.75;
        if (d.visible) {
          const p = (ctx.activeFrac * 2.4 + i * 0.25) % 1;
          d.position.set(Math.cos(i * 1.6) * 0.12, 0.92 - p * 0.60, Math.sin(i * 1.6) * 0.12);
        }
      });

      flies.forEach((f, i) => {
        f.visible = stage >= 3;
        if (f.visible) {
          const ang = t * 2.0 + i * (Math.PI / 2);
          f.position.set(Math.cos(ang) * 0.36, 0.74 + Math.sin(t * 4.5 + i) * 0.12, Math.sin(ang) * 0.36);
          f.rotation.y = -ang;
          f.scale.x = 0.7 + Math.abs(Math.sin(t * 14 + i)) * 0.6;
        }
      });
    },
  };
}

/** 13. Voxel CoreXY 3D Printer (Click -> prints a miniature golden iEbo figurine layer-by-layer with sparks!) */
function createPrinterProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.54), m.mid);
  baseBox.position.y = 0.07;
  root.add(baseBox);

  for (const px of [-0.25, 0.25]) {
    for (const pz of [-0.23, 0.23]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.05), m.primary);
      col.position.set(px, 0.45, pz);
      root.add(col);
    }
  }
  const topFrameF = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), m.light);
  topFrameF.position.set(0, 0.76, 0.23);
  const topFrameB = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 0.05), m.light);
  topFrameB.position.set(0, 0.76, -0.23);
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.36), m.dark);
  bed.position.y = 0.16;
  root.add(topFrameF, topFrameB, bed);

  const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.04, 0.05), m.light);
  gantry.position.set(0, 0.58, 0);
  const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.09), m.emissive);
  nozzle.position.set(0, 0.50, 0);
  root.add(gantry, nozzle);

  // Miniature golden voxel iEbo figurine growing layer-by-layer on the print bed!
  const miniDog = new THREE.Group();
  miniDog.position.set(0, 0.175, 0);
  const mdBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.12), m.emissive);
  mdBody.position.y = 0.12;
  const mdHead = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.10), m.light);
  mdHead.position.set(0.13, 0.14, 0);
  miniDog.add(mdBody, mdHead);
  for (const [lx, lz] of [[-0.08, -0.04], [-0.08, 0.04], [0.08, -0.04], [0.08, 0.04]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.10, 0.035), m.light);
    leg.position.set(lx, 0.05, lz);
    miniDog.add(leg);
  }
  miniDog.scale.y = 0.05;
  root.add(miniDog);

  // Celebratory showcase ring when print hits 100%!
  const doneRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 16), m.emissive);
  doneRing.rotation.x = -Math.PI / 2;
  doneRing.position.y = 0.86;
  doneRing.visible = false;
  root.add(doneRing);

  enableShadows(root);
  doneRing.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'printer',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const prog = ctx.progress;
      const printing = ctx.toggled;
      const done = prog >= 0.99;

      if (printing) {
        const gz = Math.sin(t * 6.5) * 0.09;
        const gx = Math.cos(t * 9.5) * 0.11;
        const layerY = 0.24 + prog * 0.22;
        gantry.position.set(0, layerY + 0.08, gz);
        nozzle.position.set(gx, layerY, gz);
      } else {
        gantry.position.set(0, 0.64, -0.14);
        nozzle.position.set(-0.14, 0.56, -0.14);
      }

      const hScale = Math.max(0.05, prog);
      miniDog.scale.set(1, hScale, 1);
      // When 100% done, elevate the finished mini iEbo onto the top display showcase and spin proudly!
      miniDog.position.y = lerp(miniDog.position.y, done ? 0.84 + Math.sin(t * 3) * 0.04 : 0.175, 0.1);
      miniDog.rotation.y = done ? t * 2.2 : 0;
      doneRing.visible = done;
      if (done) doneRing.rotation.z = -t * 2;
    },
  };
}

/** 14. Camera Calibration Rig (Click -> projects 3D golden camera frustum pyramid + shutter flash!) */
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

  // Projected 3D golden camera frustum pyramid snapping the checkerboard!
  const frustum = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.62, 4, 1, true), m.holo);
  frustum.rotation.x = Math.PI / 2;
  frustum.rotation.z = Math.PI / 4;
  frustum.position.set(0, 0, 0.36);
  frustum.visible = false;
  board.add(frustum);

  enableShadows(root);
  frustum.castShadow = false;
  flashRing.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'calboard',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      board.rotation.y = ctx.activeFrac > 0 ? ctx.activeFrac * Math.PI * 2 : ctx.stage * Math.PI * 0.5;
      flashRing.visible = ctx.activeFrac > 0.08 && ctx.activeFrac < 0.40;
      frustum.visible = ctx.activeFrac > 0.05 || ctx.hovered;
      tiles.forEach((sq, idx) => {
        const mode = ctx.stage % 3;
        sq.visible = mode === 0 ? true : mode === 1 ? idx % 2 === 0 : idx === 5 || idx === 6 || idx === 0 || idx === 11;
      });
    },
  };
}

/** 15. Quadruped Locomotion Step-Test Stairs (Click -> terrain laser sweep + summons iEbo to climb to the top!) */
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

  // Trophy goal beacon pulsing on top step while active!
  const goalCrown = new THREE.Mesh(new THREE.RingGeometry(0.10, 0.15, 12), m.emissive);
  goalCrown.rotation.x = -Math.PI / 2;
  goalCrown.position.set(0.26, 0.44, 0);
  goalCrown.visible = false;
  root.add(goalCrown);

  enableShadows(root);
  laserBar.castShadow = false;
  goalCrown.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'stairs',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const scanning = ctx.toggled || ctx.activeFrac > 0;
      laserBar.visible = scanning;
      goalCrown.visible = scanning || ctx.hovered;
      if (goalCrown.visible) goalCrown.scale.setScalar(1 + Math.sin(t * 6) * 0.18);
      if (scanning) {
        const sweep = (t * 1.5) % 1;
        const x = lerp(-0.34, 0.34, sweep);
        const y = x < -0.10 ? 0.16 : x < 0.14 ? 0.30 : 0.44;
        laserBar.position.set(x, y, 0);
      }
    },
  };
}

/** 16. 360° LiDAR Calibration Turntable (Click -> dual spinning lasers + 16 hovering 3D voxel point-cloud dots!) */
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
  const beam1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.05), m.emissive);
  beam1.position.set(0, 0.13, 0.54);
  beam1.visible = false;
  const beam2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 1.05), m.emissive);
  beam2.position.set(0, 0.13, -0.54);
  beam2.visible = false;
  platter.add(disc, sensor, optics, beam1, beam2);

  // 16 floating 3D voxel point-cloud dots scanned around the turntable!
  const cloudDots: THREE.Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const pt = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), m.emissive);
    pt.visible = false;
    cloudDots.push(pt);
    root.add(pt);
  }

  enableShadows(root);
  beam1.castShadow = false;
  beam2.castShadow = false;
  cloudDots.forEach(pt => { pt.castShadow = false; });
  const setHover = createHoverSetter(root);

  return {
    id: 'turntable',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const active = ctx.toggled || ctx.activeFrac > 0;
      platter.rotation.y = t * (active ? 6.0 : ctx.hovered ? 2.2 : 0.65);
      beam1.visible = active;
      beam2.visible = active;
      cloudDots.forEach((pt, i) => {
        pt.visible = active;
        if (active) {
          const ang = (i / cloudDots.length) * Math.PI * 2 + t * 0.8;
          const r = 0.68 + (i % 3) * 0.18;
          const y = 0.25 + ((i * 0.17) % 0.68) + Math.sin(t * 3 + i) * 0.06;
          pt.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
        }
      });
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
