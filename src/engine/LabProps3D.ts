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
  dogYaw: number;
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

  // Gimbal camera footprint cone (only while actively tracking iEbo)
  const scanCone = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.86, 4, 1, true), m.holo);
  scanCone.position.y = -0.46;
  scanCone.visible = false;
  drone.add(scanCone);

  // Ground-effect rotor downwash ring under the drone during low-altitude takeoff / landing
  const downwash = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.32, 20), m.emissive);
  downwash.rotation.x = -Math.PI / 2;
  downwash.position.y = 0.058;
  downwash.visible = false;
  root.add(downwash);

  enableShadows(root);
  scanCone.castShadow = false;
  downwash.castShadow = false;
  const setHover = createHoverSetter(root);

  // Realistic 9-mode quadrotor flight controller + 2nd-order PD dynamics with thrust-vector banking
  type FlightMode = 'landed' | 'spoolup' | 'liftoff' | 'tracking' | 'rth_climb' | 'rth_cruise' | 'rth_hover' | 'descend' | 'spooldown';
  const PAD_Y = 0.14;
  const CRUISE_Y = 1.22;
  const G_TILT = 0.14; // rad of body tilt per unit horizontal accel (thrust leans into acceleration, flares to brake)
  let mode: FlightMode = 'landed';
  let modeT = 0;
  const pos = new THREE.Vector3(0, PAD_Y, 0);
  const vel = new THREE.Vector3();
  const acc = new THREE.Vector3();
  const follow = new THREE.Vector3();
  const target = new THREE.Vector3();
  let yaw = 0;
  let pitch = 0;
  let roll = 0;
  let rotor = 0;
  let rotorAngle = 0;
  let lastTime = 0;
  drone.rotation.order = 'YXZ';

  const setMode = (next: FlightMode) => { mode = next; modeT = 0; };
  const wrap = (a: number) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

  return {
    id: 'drone',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const dt = lastTime ? Math.min(0.05, Math.max(0.004, (ctx.time - lastTime) * 0.001)) : 1 / 60;
      lastTime = ctx.time;
      modeT += dt;

      // Operator command transitions
      if (ctx.toggled) {
        if (mode === 'landed' || mode === 'spooldown') setMode('spoolup');
        else if (mode === 'rth_climb' || mode === 'rth_cruise' || mode === 'rth_hover' || mode === 'descend') {
          follow.copy(pos);
          setMode('tracking');
        }
      } else if (mode === 'spoolup') {
        setMode('spooldown');
      } else if (mode === 'liftoff' || mode === 'tracking') {
        setMode('rth_climb');
      }

      // Smooth low-pass-filtered Follow-Me chase point trailing behind & slightly offset from iEbo
      const dogX = (ctx.dogX - ctx.gridX) / 1.06;
      const dogZ = (ctx.dogZ - ctx.gridZ) / 1.06;
      const fwdX = Math.cos(ctx.dogYaw);
      const fwdZ = -Math.sin(ctx.dogYaw);
      const desiredX = dogX - fwdX * 0.92 + fwdZ * 0.28;
      const desiredZ = dogZ - fwdZ * 0.92 - fwdX * 0.28;
      const kFilt = 1 - Math.exp(-dt / 0.85);
      follow.x += (desiredX - follow.x) * kFilt;
      follow.z += (desiredZ - follow.z) * kFilt;
      follow.y = CRUISE_Y;

      let airborne = true;
      let vmaxH = 1.45;
      let vmaxUp = 0.78;
      let vmaxDown = 0.52;
      let rotorTarget = 30;

      switch (mode) {
        case 'landed':
          airborne = false;
          rotorTarget = 0;
          break;
        case 'spoolup':
          // Arm & spool up motors firmly on the H-pad before lifting off!
          airborne = false;
          rotorTarget = 25;
          if (modeT > 0.7) setMode('liftoff');
          break;
        case 'liftoff':
          // Pure vertical liftoff holding x=0, z=0 over the pad!
          target.set(0, 0.96, 0);
          vmaxH = 0.08;
          if (pos.y > 0.88) {
            follow.copy(pos);
            setMode('tracking');
          }
          break;
        case 'tracking':
          target.copy(follow);
          break;
        case 'rth_climb':
          // First brake horizontal velocity & reach safe RTH cruise altitude before turning home!
          target.set(pos.x, CRUISE_Y, pos.z);
          if (Math.hypot(vel.x, vel.z) < 0.14 && pos.y > CRUISE_Y - 0.07) setMode('rth_cruise');
          break;
        case 'rth_cruise':
          // Constant-altitude straight cruise home directly over the H-pad
          target.set(0, CRUISE_Y, 0);
          if (Math.hypot(pos.x, pos.z) < 0.05 && Math.hypot(vel.x, vel.z) < 0.08) setMode('rth_hover');
          break;
        case 'rth_hover':
          // Stabilize cleanly over the H-pad center & align heading before descending
          target.set(0, CRUISE_Y, 0);
          if (modeT > 0.65 && Math.abs(wrap(yaw)) < 0.06) setMode('descend');
          break;
        case 'descend': {
          // Pure vertical descent tapering smoothly into ground-effect soft touchdown
          target.set(0, PAD_Y, 0);
          const agl = pos.y - PAD_Y;
          vmaxDown = clamp(0.11 + agl * 0.45, 0.10, 0.48);
          vmaxH = 0.10;
          if (agl < 0.005) {
            pos.set(0, PAD_Y, 0);
            vel.set(0, 0, 0);
            setMode('spooldown');
          }
          break;
        }
        case 'spooldown':
          // Motors smoothly coast down to full stop on the H-pad!
          airborne = false;
          rotorTarget = 0;
          if (modeT > 1.15) setMode('landed');
          break;
      }

      if (airborne) {
        // 2nd-order PD position controller -> saturated acceleration (natural accel + flare braking!)
        const kp = 2.2;
        const kd = 2.65;
        acc.set(
          kp * (target.x - pos.x) - kd * vel.x,
          kp * (target.y - pos.y) - kd * vel.y,
          kp * (target.z - pos.z) - kd * vel.z,
        );
        const ah = Math.hypot(acc.x, acc.z);
        const AMAX_H = 1.65;
        if (ah > AMAX_H) { acc.x *= AMAX_H / ah; acc.z *= AMAX_H / ah; }
        acc.y = clamp(acc.y, -1.1, 1.3);

        vel.addScaledVector(acc, dt);
        const vh = Math.hypot(vel.x, vel.z);
        if (vh > vmaxH) { vel.x *= vmaxH / vh; vel.z *= vmaxH / vh; }
        vel.y = clamp(vel.y, -vmaxDown, vmaxUp);
        pos.addScaledVector(vel, dt);
        if (pos.y < PAD_Y) { pos.y = PAD_Y; vel.y = Math.max(0, vel.y); }
        rotorTarget = 30 + acc.y * 5;
      } else {
        acc.set(0, 0, 0);
        vel.set(0, 0, 0);
        pos.set(0, PAD_Y, 0);
      }

      // Yaw control: track iEbo during escort, nose into flight vector during RTH cruise, align 0° on landing
      let yawTarget = yaw;
      let yawRate = 1.8;
      if (mode === 'tracking') {
        yawTarget = Math.atan2(-(dogZ - pos.z), dogX - pos.x);
      } else if ((mode === 'rth_cruise' || mode === 'rth_climb') && Math.hypot(vel.x, vel.z) > 0.22) {
        yawTarget = Math.atan2(-vel.z, vel.x);
      } else if (mode === 'rth_hover' || mode === 'descend') {
        yawTarget = 0;
        yawRate = 1.3;
      }
      const dyaw = wrap(yawTarget - yaw);
      yaw = wrap(yaw + clamp(dyaw, -yawRate * dt, yawRate * dt));

      // Body-frame thrust-vector pitch & roll: nose tilts forward on accel, flares up on brake, banks into turns!
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const aFwd = acc.x * cy - acc.z * sy;
      const aRight = acc.x * sy + acc.z * cy;
      const pitchT = airborne ? clamp(-aFwd * G_TILT, -0.30, 0.30) : 0;
      const rollT = airborne ? clamp(aRight * G_TILT, -0.30, 0.30) : 0;
      const kAtt = Math.min(1, dt * 9);
      pitch += (pitchT - pitch) * kAtt;
      roll += (rollT - roll) * kAtt;

      // Subtle micro hover turbulence only when well clear of the ground
      const agl = pos.y - PAD_Y;
      const jitter = airborne && agl > 0.22 ? 1 : 0;
      drone.position.set(
        pos.x + Math.sin(t * 2.3) * 0.008 * jitter,
        pos.y + Math.sin(t * 3.1 + 1.2) * 0.012 * jitter,
        pos.z + Math.cos(t * 2.7) * 0.008 * jitter,
      );
      drone.rotation.set(roll, yaw, pitch);

      scanCone.visible = mode === 'tracking' && agl > 0.55;
      if (scanCone.visible) scanCone.rotation.y = t * 1.4;

      // Realistic rotor spool-up / spool-down inertia (completely stops when landed!)
      rotor += (rotorTarget - rotor) * Math.min(1, dt * (rotorTarget > rotor ? 2.8 : 1.8));
      if (rotor < 0.05) rotor = 0;
      rotorAngle += rotor * dt;
      rotors.forEach((r, i) => { r.rotation.y = rotorAngle * (i % 2 === 0 ? 1 : -1); });

      // Ground-effect downwash ring while low with spinning rotors
      downwash.visible = rotor > 10 && agl < 0.62;
      if (downwash.visible) {
        const strength = 1 - agl / 0.62;
        const p = (t * 2.6) % 1;
        downwash.position.set(pos.x, 0.058, pos.z);
        downwash.scale.setScalar(0.8 + p * (0.7 + strength * 0.8));
      }
    },
  };
}

/** 2. Spare Parts Rack & Rock-Paper-Scissors 5-Finger Dexterous Hand (Click -> 3-count shake & throws RPS!) */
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

/** 3. iEbo Wireless Charging Dock (Synced LED bars + floating golden lightning hologram while charging!) */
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

/** 4. Enclosed CoreXY 3D Printer (Bambu/Voron style with touchscreen, top spool, chamber light & mini iEbo print!) */
function createPrinterProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Solid lower electronics housing + rubber feet
  const feetGeo = new THREE.BoxGeometry(0.10, 0.04, 0.10);
  for (const fx of [-0.26, 0.26]) {
    for (const fz of [-0.24, 0.24]) {
      const f = new THREE.Mesh(feetGeo, m.dark);
      f.position.set(fx, 0.02, fz);
      root.add(f);
    }
  }

  const lowerChassis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.20, 0.62), m.primary);
  lowerChassis.position.y = 0.14;
  root.add(lowerChassis);

  // Front angled touchscreen bezel + glowing live progress bar
  const screenBezel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.05), m.dark);
  screenBezel.position.set(0.12, 0.15, 0.31);
  const screenGlow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.065, 0.02), m.emissive);
  screenGlow.position.set(0.12, 0.15, 0.335);
  const statusDot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), m.emissive);
  statusDot.position.set(-0.20, 0.15, 0.315);
  root.add(screenBezel, screenGlow, statusDot);

  // Enclosed rear wall & recessed side walls so the printer reads as a chunky industrial CoreXY cabinet!
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.07), m.mid);
  backWall.position.set(0, 0.55, -0.275);
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.56), m.primary);
  leftWall.position.set(-0.305, 0.55, -0.02);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), m.primary);
  rightPost.position.set(0.30, 0.55, 0.27);
  const rightBackPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.16), m.mid);
  rightBackPost.position.set(0.30, 0.55, -0.20);
  const leftFrontTrim = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.08), m.light);
  leftFrontTrim.position.set(-0.30, 0.55, 0.27);
  root.add(backWall, leftWall, rightPost, rightBackPost, leftFrontTrim);

  // Solid top lid housing with chamfered bright-gold crown + inner glowing chamber light strip!
  const topHousing = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.11, 0.64), m.primary);
  topHousing.position.y = 0.88;
  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.58), m.light);
  topCrown.position.y = 0.95;
  const chamberLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.05), m.emissive);
  chamberLight.position.set(0, 0.815, 0.18);
  root.add(topHousing, topCrown, chamberLight);

  // Iconic side-mounted rotating Filament Spool!
  const spoolMount = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.07, 0.07), m.dark);
  spoolMount.position.set(-0.38, 0.64, -0.06);
  const spoolGroup = new THREE.Group();
  spoolGroup.position.set(-0.44, 0.64, -0.06);
  const flangeA = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 10), m.dark);
  flangeA.rotation.z = Math.PI / 2;
  flangeA.position.x = -0.05;
  const flangeB = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 10), m.dark);
  flangeB.rotation.z = Math.PI / 2;
  flangeB.position.x = 0.05;
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 10), m.emissive);
  coil.rotation.z = Math.PI / 2;
  spoolGroup.add(flangeA, flangeB, coil);
  root.add(spoolMount, spoolGroup);

  // Heated magnetic PEI build plate inside the open viewing chamber
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.42), m.dark);
  bed.position.set(0.02, 0.26, 0.02);
  const bedGrid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.38), m.mid);
  bedGrid.position.set(0.02, 0.285, 0.02);
  root.add(bed, bedGrid);

  // Moving CoreXY X-gantry rail & chunky toolhead + glowing nozzle spark
  const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.045, 0.06), m.light);
  gantry.position.set(0.02, 0.66, 0);
  const toolhead = new THREE.Group();
  toolhead.position.set(0.02, 0.58, 0);
  const headBox = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.13), m.light);
  const fanGrill = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.02), m.dark);
  fanGrill.position.z = 0.065;
  const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.045), m.emissive);
  nozzle.position.y = -0.085;
  toolhead.add(headBox, fanGrill, nozzle);
  root.add(gantry, toolhead);

  // Miniature golden voxel iEbo figurine growing layer-by-layer on the heated bed!
  const miniDog = new THREE.Group();
  miniDog.position.set(0.02, 0.295, 0.02);
  const mdBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.13), m.emissive);
  mdBody.position.y = 0.13;
  const mdHead = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.11), m.light);
  mdHead.position.set(0.14, 0.15, 0);
  miniDog.add(mdBody, mdHead);
  for (const [lx, lz] of [[-0.08, -0.045], [-0.08, 0.045], [0.08, -0.045], [0.08, 0.045]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.04), m.light);
    leg.position.set(lx, 0.055, lz);
    miniDog.add(leg);
  }
  miniDog.scale.y = 0.05;
  root.add(miniDog);

  // Celebratory showcase ring on top roof when 100% done!
  const doneRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.28, 16), m.emissive);
  doneRing.rotation.x = -Math.PI / 2;
  doneRing.position.y = 0.99;
  doneRing.visible = false;
  root.add(doneRing);

  enableShadows(root);
  doneRing.castShadow = false;
  chamberLight.castShadow = false;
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

      statusDot.visible = printing ? Math.sin(t * 14) > 0 : true;
      screenGlow.scale.x = printing ? Math.max(0.15, prog) : done ? 1 : 0.45;
      if (printing) spoolGroup.rotation.x = t * 2.6;

      if (printing) {
        const gz = Math.sin(t * 6.8) * 0.09;
        const gx = 0.02 + Math.cos(t * 10.2) * 0.11;
        const layerY = 0.40 + prog * 0.22;
        gantry.position.set(0.02, layerY + 0.08, gz);
        toolhead.position.set(gx, layerY, gz);
        nozzle.visible = true;
      } else {
        gantry.position.set(0.02, 0.72, -0.14);
        toolhead.position.set(-0.12, 0.64, -0.14);
        nozzle.visible = ctx.hovered || done;
      }

      const hScale = Math.max(0.05, prog);
      miniDog.scale.set(1, hScale, 1);
      miniDog.position.y = lerp(miniDog.position.y, done ? 1.00 + Math.sin(t * 3) * 0.04 : 0.295, 0.1);
      miniDog.rotation.y = done ? t * 2.2 : 0;
      doneRing.visible = done;
      if (done) doneRing.rotation.z = -t * 2;
    },
  };
}

/** 5. Vicon Motion-Capture Laser Tower (Click -> shoots a REAL 3D golden laser beam locked directly onto iEbo!) */
function createMocapProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  const baseBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.34), m.mid);
  baseBox.position.y = 0.04;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.96, 0.085), m.primary);
  mast.position.y = 0.52;
  root.add(baseBox, mast);

  const camHead = new THREE.Group();
  camHead.position.y = 1.02;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.15, 0.24), m.light);
  const irRing = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.11, 0.04), m.emissive);
  irRing.position.z = 0.12;
  camHead.add(body, irRing);

  const laserPivot = new THREE.Group();
  laserPivot.position.set(0, 0, 0.12);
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

/** 6. Quadruped Locomotion Step-Test Stairs (Substantial 3-step test rig + laser sweep + summons iEbo to climb!) */
function createStairsProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Roomy 3-step robotics locomotion staircase proportioned cleanly for iEbo (width 1.36, depth 0.96, height 0.54)
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.96), m.mid);
  s1.position.y = 0.09;
  const s1Trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.98), m.light);
  s1Trim.position.set(-0.66, 0.175, 0);

  const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.96), m.primary);
  s2.position.set(0.20, 0.27, 0);
  const s2Trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.98), m.light);
  s2Trim.position.set(-0.26, 0.355, 0);

  const s3 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.96), m.light);
  s3.position.set(0.39, 0.45, 0);
  const s3Trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.98), m.emissive);
  s3Trim.position.set(0.11, 0.535, 0);

  // Subtle industrial side curb rails along the upper landing edges
  for (const rz of [-0.46, 0.46]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.05), m.dark);
    rail.position.set(0.39, 0.575, rz);
    root.add(rail);
  }

  root.add(s1, s1Trim, s2, s2Trim, s3, s3Trim);

  const laserBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 1.02), m.emissive);
  laserBar.position.set(-0.60, 0.58, 0);
  laserBar.visible = false;
  root.add(laserBar);

  const goalCrown = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), m.emissive);
  goalCrown.rotation.x = -Math.PI / 2;
  goalCrown.position.set(0.40, 0.555, 0);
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
      // Laser scan sweeps ONLY during the brief click pulse; goal crown shows ONLY while iEbo is actively climbing or hovered!
      laserBar.visible = ctx.activeFrac > 0;
      goalCrown.visible = ctx.toggled || ctx.hovered;
      if (goalCrown.visible) goalCrown.scale.setScalar(1 + Math.sin(t * 5) * 0.14);
      if (laserBar.visible) {
        const sweep = ctx.activeFrac;
        const x = lerp(-0.66, 0.66, sweep);
        const y = x < -0.26 ? 0.20 : x < 0.11 ? 0.38 : 0.56;
        laserBar.position.set(x, y, 0);
      }
    },
  };
}

export function createAllLabProps(base: PaletteMaterials): Map<LabPropId, AnimatedLabProp> {
  const map = new Map<LabPropId, AnimatedLabProp>();
  const list = [
    createDroneProp(base),
    createShelfProp(base),
    createChargerProp(base),
    createPrinterProp(base),
    createMocapProp(base),
    createStairsProp(base),
  ];
  for (const item of list) map.set(item.id, item);
  return map;
}
