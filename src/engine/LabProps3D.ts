import * as THREE from 'three';
import type { LabPropId } from './constants';
import type { PaletteMaterials } from './HardwareModels3D';

export interface AnimatedLabProp {
  id: LabPropId;
  root: THREE.Group;
  update(time: number, hovered: boolean, activeFrac: number, clickCount: number): void;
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

/** 1. Micro Quadrotor Drone on Gold 'H' Pad (Click -> vertical takeoff + 360 hover spin!) */
function createDroneProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Landing pad + glowing 'H' inlay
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

  // Quadrotor body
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

  enableShadows(root);
  const setHover = createHoverSetter(root);

  return {
    id: 'drone',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      const lift = activeFrac > 0 ? Math.sin(activeFrac * Math.PI) * 0.88 : hovered ? 0.07 + Math.sin(t * 4) * 0.02 : 0;
      drone.position.y = 0.14 + lift;
      drone.rotation.y = activeFrac > 0 ? activeFrac * Math.PI * 2 : 0;
      const spinSpeed = activeFrac > 0 ? 34 : hovered ? 16 : 3.5;
      rotors.forEach((r, i) => { r.rotation.y = t * spinSpeed * (i % 2 === 0 ? 1 : -1); });
    },
  };
}

/** 2. Lab Espresso Machine & Mug Table (Click -> golden voxel steam cubes rise!) */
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

  // Chunky espresso machine
  const machine = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.30, 0.26), m.light);
  machine.position.set(-0.10, 0.52, -0.02);
  root.add(machine);

  const frontRecess = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.06), m.dark);
  frontRecess.position.set(-0.10, 0.46, 0.10);
  root.add(frontRecess);

  const led = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.02), m.emissive);
  led.position.set(-0.02, 0.61, 0.12);
  root.add(led);

  // Ceramic mug
  const mug = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.11), m.light);
  mug.position.set(0.17, 0.43, 0.04);
  root.add(mug);

  // Rising voxel steam cubes
  const steams: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), m.emissive);
    s.visible = false;
    steams.push(s);
    root.add(s);
  }

  enableShadows(root);
  steams.forEach(s => { s.castShadow = false; });
  const setHover = createHoverSetter(root);

  return {
    id: 'coffee',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      const steaming = activeFrac > 0 || hovered;
      led.visible = activeFrac > 0 ? Math.sin(t * 22) > 0 : true;
      steams.forEach((s, i) => {
        s.visible = steaming;
        if (steaming) {
          const p = (t * (activeFrac > 0 ? 1.5 : 0.7) + i * 0.25) % 1;
          s.position.set(0.17 + Math.sin(t * 4 + i) * 0.04, 0.52 + p * 0.42, 0.04);
          const sc = 1 - p * 0.5;
          s.scale.set(sc, sc, sc);
        }
      });
    },
  };
}

/** 3. Navigation Obstacle Cones & Calibration Crate (Click -> cones hop in wave!) */
function createConesProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), m.primary);
  crate.position.set(-0.18, 0.14, -0.14);
  root.add(crate);
  const crateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.34), m.light);
  crateTrim.position.set(-0.18, 0.28, -0.14);
  root.add(crateTrim);

  const cones: THREE.Group[] = [];
  const coords: [number, number][] = [[0.20, -0.14], [0.22, 0.22], [-0.14, 0.24]];
  for (const [cx, cz] of coords) {
    const c = new THREE.Group();
    c.position.set(cx, 0, cz);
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
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      cones.forEach((c, i) => {
        if (activeFrac > 0) {
          const phase = Math.max(0, Math.min(1, activeFrac * 1.4 - i * 0.18));
          c.position.y = Math.sin(phase * Math.PI) * 0.24;
        } else {
          c.position.y = hovered ? Math.abs(Math.sin(t * 5 + i)) * 0.05 : 0;
        }
      });
    },
  };
}

/** 4. Spare Parts Rack & Waving 5-Finger Dexterous Hand (Click -> hand waves hello!) */
function createShelfProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // 4 vertical rack posts + 2 shelves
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

  // Two golden spare battery bricks on lower shelf
  for (const bx of [-0.14, 0.14]) {
    const bat = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.20), m.light);
    bat.position.set(bx, 0.32, 0);
    root.add(bat);
  }

  // Blocky 5-finger dexterous robotic hand mounted on top shelf
  const handPivot = new THREE.Group();
  handPivot.position.set(0, 0.68, 0);
  root.add(handPivot);

  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.09), m.dark);
  wrist.position.y = 0.04;
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.16, 0.08), m.light);
  palm.position.y = 0.16;
  handPivot.add(wrist, palm);

  for (let f = 0; f < 4; f++) {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.14 + (f === 1 || f === 2 ? 0.03 : 0), 0.04), m.primary);
    finger.position.set(-0.075 + f * 0.05, 0.31, 0);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.03, 0.04), m.emissive);
    tip.position.set(-0.075 + f * 0.05, 0.39, 0);
    handPivot.add(finger, tip);
  }
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.04), m.primary);
  thumb.position.set(0.14, 0.16, 0.02);
  thumb.rotation.z = 0.35;
  handPivot.add(thumb);

  enableShadows(root);
  const setHover = createHoverSetter(root);

  return {
    id: 'shelf',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      if (activeFrac > 0) {
        handPivot.rotation.z = Math.sin(activeFrac * Math.PI * 6) * 0.38;
      } else {
        handPivot.rotation.z = hovered ? Math.sin(t * 7) * 0.16 : Math.sin(t * 1.4) * 0.04;
      }
    },
  };
}

/** 5. Go2 Wireless Charging Dock (Click -> summons the roaming Unitree Go2!) */
function createChargerProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.56), m.mid);
  pad.position.set(0, 0.025, 0.06);
  root.add(pad);

  const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.18), m.primary);
  pylon.position.set(0, 0.28, -0.20);
  root.add(pylon);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.20), m.light);
  cap.position.set(0, 0.58, -0.20);
  root.add(cap);

  const bars: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.03), m.emissive);
    bar.position.set(0, 0.16 + i * 0.095, -0.10);
    bars.push(bar);
    root.add(bar);
  }

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.30, 16), m.emissive);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.06, 0.08);
  ring.visible = false;
  root.add(ring);

  enableShadows(root);
  ring.castShadow = false;
  const setHover = createHoverSetter(root);

  return {
    id: 'charger',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      const litCount = activeFrac > 0 ? 4 : hovered ? Math.floor((t * 4) % 4) + 1 : Math.floor((t * 1.4) % 4) + 1;
      bars.forEach((b, i) => { b.visible = i < litCount; });
      ring.visible = activeFrac > 0 || hovered;
      if (ring.visible) {
        const s = 1 + ((t * 1.8) % 1) * (activeFrac > 0 ? 1.6 : 0.4);
        ring.scale.set(s, s, 1);
      }
    },
  };
}

/** 6. Wheeled Policy Whiteboard (Click -> cycles pixel diagram patterns!) */
function createWhiteboardProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Wheeled frame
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

  // Pixel formula / diagram bars on whiteboard face
  const bars: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.02), m.emissive);
    b.position.set(-0.04, 0.12 - i * 0.085, 0.042);
    bars.push(b);
    boardGroup.add(b);
  }

  enableShadows(root);
  const setHover = createHoverSetter(root);

  return {
    id: 'whiteboard',
    root,
    update(_time, hovered, activeFrac, clickCount) {
      setHover(hovered);
      boardGroup.rotation.x = activeFrac > 0 ? Math.sin(activeFrac * Math.PI * 2) * 0.25 : 0;
      const mode = clickCount % 3;
      bars.forEach((b, i) => {
        const widths = mode === 0 ? [0.9, 0.65, 1.0, 0.45] : mode === 1 ? [0.5, 1.0, 0.55, 0.85] : [1.0, 0.4, 0.85, 0.7];
        b.scale.x = widths[i];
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
  ];
  for (const prop of list) map.set(prop.id, prop);
  return map;
}
