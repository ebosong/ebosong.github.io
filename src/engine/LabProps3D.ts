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

/** 7. Vicon Motion-Capture Camera Tower (Click -> sweeps IR camera ring!) */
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
  root.add(camHead);

  enableShadows(root);
  const setHover = createHoverSetter(root);
  return {
    id: 'mocap',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      camHead.rotation.y = activeFrac > 0 ? Math.sin(activeFrac * Math.PI * 4) * 0.85 : Math.sin(t * 1.2) * 0.22;
      irRing.visible = activeFrac > 0 ? Math.sin(t * 26) > -0.2 : true;
    },
  };
}

/** 8. Dual-Monitor Teleop Console Desk (Click -> telemetry screens flash!) */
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
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      screens.forEach((s, i) => {
        s.scale.y = activeFrac > 0 ? 0.4 + Math.abs(Math.sin(t * 16 + i)) * 0.6 : hovered ? 0.85 + Math.sin(t * 6 + i) * 0.15 : 1;
      });
    },
  };
}

/** 9. VLA Benchmark Cube Bin (Click -> manipulation cubes juggle in the air!) */
function createCubeBinProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const binBase = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.48), m.mid);
  binBase.position.y = 0.09;
  const binRim = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.04, 0.52), m.primary);
  binRim.position.y = 0.19;
  root.add(binBase, binRim);

  const cubes: THREE.Mesh[] = [];
  const coords: [number, number][] = [[-0.14, -0.10], [0.14, -0.08], [0, 0.12], [0.14, 0.12]];
  for (let i = 0; i < coords.length; i++) {
    const [cx, cz] = coords[i];
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), i % 2 === 0 ? m.light : m.emissive);
    c.position.set(cx, 0.25, cz);
    cubes.push(c);
    root.add(c);
  }

  enableShadows(root);
  const setHover = createHoverSetter(root);
  return {
    id: 'cubebin',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      cubes.forEach((c, i) => {
        if (activeFrac > 0) {
          const p = Math.max(0, Math.min(1, activeFrac * 1.35 - i * 0.12));
          c.position.y = 0.25 + Math.sin(p * Math.PI) * 0.44;
          c.rotation.y = p * Math.PI * 2;
        } else {
          c.position.y = 0.25 + (hovered ? Math.abs(Math.sin(t * 5 + i)) * 0.05 : 0);
          c.rotation.y = i * 0.4;
        }
      });
    },
  };
}

/** 10. Mini Wheeled SLAM Rover (Click -> 360° mapping spin in place!) */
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
  rover.add(lower, upper, dome, scanDot);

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
  const setHover = createHoverSetter(root);
  return {
    id: 'rover',
    root,
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      rover.rotation.y = activeFrac > 0 ? activeFrac * Math.PI * 2 : hovered ? Math.sin(t * 4) * 0.25 : 0.4;
      rover.position.y = activeFrac > 0 ? Math.abs(Math.sin(activeFrac * Math.PI * 4)) * 0.04 : 0;
    },
  };
}

/** 11. Compact OXE Dataset RAID Storage Cube (Click -> disk LED cascade!) */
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
    update(time, hovered, activeFrac) {
      setHover(hovered);
      const t = time * 0.001;
      const speed = activeFrac > 0 ? 16 : hovered ? 8 : 2.5;
      const activeIdx = Math.floor(t * speed) % 4;
      leds.forEach((l, i) => { l.visible = activeFrac > 0 ? i <= activeIdx : i === activeIdx; });
    },
  };
}

/** 12. Cozy Voxel Lab Cactus / Bonsai (Click -> blooms a tiny glowing golden flower!) */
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
  const flower = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.11), m.emissive);
  flower.position.y = 0.65;
  flower.scale.setScalar(0.01);
  root.add(stem, armL, armR, flower);

  enableShadows(root);
  const setHover = createHoverSetter(root);
  return {
    id: 'plant',
    root,
    update(time, hovered, activeFrac, clickCount) {
      setHover(hovered);
      const t = time * 0.001;
      const bloomed = clickCount > 0 || activeFrac > 0;
      const targetScale = activeFrac > 0 ? 1.25 : bloomed ? 1.0 : hovered ? 0.5 : 0.01;
      flower.scale.setScalar(targetScale);
      flower.rotation.y = t * 2.2;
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
  ];
  for (const prop of list) map.set(prop.id, prop);
  return map;
}
