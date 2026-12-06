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

/** 1. Ducted Cinewhoop Quadrotor Drone on Gold 'H' Pad (No black cone! 9-mode 2nd-order PD flight controller!) */
function createDroneProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Crisp helipad slab + glowing 'H' inlay + corner markers
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.74), m.dark);
  pad.position.y = 0.025;
  const padBorder = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.035, 0.78), m.mid);
  padBorder.position.y = 0.018;
  root.add(padBorder, pad);

  const hBarGeo = new THREE.BoxGeometry(0.055, 0.02, 0.36);
  const hLeft = new THREE.Mesh(hBarGeo, m.emissive);
  hLeft.position.set(-0.115, 0.052, 0);
  const hRight = new THREE.Mesh(hBarGeo, m.emissive);
  hRight.position.set(0.115, 0.052, 0);
  const hCross = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 0.055), m.emissive);
  hCross.position.set(0, 0.052, 0);
  root.add(hLeft, hRight, hCross);

  // Unmistakable quadrotor body: sleek top shell, landing skids, gimbal camera, front headlights & 4 ducted prop guards!
  const drone = new THREE.Group();
  drone.position.y = 0.14;
  root.add(drone);

  const core = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.095, 0.18), m.light);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.14), m.primary);
  canopy.position.y = 0.065;
  drone.add(core, canopy);

  // Underslung optical gimbal camera + front dual navigation headlights (+X nose)
  const gimbal = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.08), m.dark);
  gimbal.position.set(0.12, -0.055, 0);
  const gimbalLens = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.045), m.emissive);
  gimbalLens.position.set(0.165, -0.055, 0);
  drone.add(gimbal, gimbalLens);

  for (const lz of [-0.06, 0.06]) {
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.028, 0.035), m.emissive);
    headlight.position.set(0.145, 0.015, lz);
    drone.add(headlight);
  }

  // Dual twin landing skids underneath so drone stands unmistakably like a real UAV!
  for (const sz of [-0.11, 0.11]) {
    const skid = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.022, 0.024), m.mid);
    skid.position.set(0, -0.085, sz);
    const strutF = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.022), m.dark);
    strutF.position.set(0.08, -0.055, sz);
    const strutR = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.06, 0.022), m.dark);
    strutR.position.set(-0.08, -0.055, sz);
    drone.add(skid, strutF, strutR);
  }

  const rotors: THREE.Mesh[] = [];
  const guardGeo = new THREE.TorusGeometry(0.135, 0.018, 6, 12);
  for (const [ax, az] of [[0.23, 0.22], [0.23, -0.22], [-0.23, 0.22], [-0.23, -0.22]]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.045), m.primary);
    arm.position.set(ax * 0.5, 0, az * 0.5);
    arm.rotation.y = Math.atan2(az, ax);
    drone.add(arm);

    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, 0.075, 8), m.dark);
    motor.position.set(ax, 0.02, az);
    drone.add(motor);

    // Iconic octagonal prop duct ring around each rotor!
    const guard = new THREE.Mesh(guardGeo, m.mid);
    guard.rotation.x = Math.PI / 2;
    guard.position.set(ax, 0.045, az);
    drone.add(guard);

    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.015, 0.035), m.emissive);
    blade.position.set(ax, 0.065, az);
    rotors.push(blade);
    drone.add(blade);
  }

  // Ground-effect rotor downwash ring under the drone during low-altitude takeoff / landing
  const downwash = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.32, 20), m.emissive);
  downwash.rotation.x = -Math.PI / 2;
  downwash.position.y = 0.058;
  downwash.visible = false;
  root.add(downwash);

  enableShadows(root);
  downwash.castShadow = false;
  const setHover = createHoverSetter(root);

  // Realistic 9-mode quadrotor flight controller + 2nd-order PD dynamics with thrust-vector banking
  type FlightMode = 'landed' | 'spoolup' | 'liftoff' | 'tracking' | 'rth_climb' | 'rth_cruise' | 'rth_hover' | 'descend' | 'spooldown';
  const PAD_Y = 0.145;
  const CRUISE_Y = 1.22;
  const G_TILT = 0.14;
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
          airborne = false;
          rotorTarget = 25;
          if (modeT > 0.7) setMode('liftoff');
          break;
        case 'liftoff':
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
          target.set(pos.x, CRUISE_Y, pos.z);
          if (Math.hypot(vel.x, vel.z) < 0.14 && pos.y > CRUISE_Y - 0.07) setMode('rth_cruise');
          break;
        case 'rth_cruise':
          target.set(0, CRUISE_Y, 0);
          if (Math.hypot(pos.x, pos.z) < 0.05 && Math.hypot(vel.x, vel.z) < 0.08) setMode('rth_hover');
          break;
        case 'rth_hover':
          target.set(0, CRUISE_Y, 0);
          if (modeT > 0.65 && Math.abs(wrap(yaw)) < 0.06) setMode('descend');
          break;
        case 'descend': {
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
          airborne = false;
          rotorTarget = 0;
          if (modeT > 1.15) setMode('landed');
          break;
      }

      if (airborne) {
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

      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const aFwd = acc.x * cy - acc.z * sy;
      const aRight = acc.x * sy + acc.z * cy;
      const pitchT = airborne ? clamp(-aFwd * G_TILT, -0.30, 0.30) : 0;
      const rollT = airborne ? clamp(aRight * G_TILT, -0.30, 0.30) : 0;
      const kAtt = Math.min(1, dt * 9);
      pitch += (pitchT - pitch) * kAtt;
      roll += (rollT - roll) * kAtt;

      const agl = pos.y - PAD_Y;
      const jitter = airborne && agl > 0.22 ? 1 : 0;
      drone.position.set(
        pos.x + Math.sin(t * 2.3) * 0.008 * jitter,
        pos.y + Math.sin(t * 3.1 + 1.2) * 0.012 * jitter,
        pos.z + Math.cos(t * 2.7) * 0.008 * jitter,
      );
      drone.rotation.set(roll, yaw, pitch);

      rotor += (rotorTarget - rotor) * Math.min(1, dt * (rotorTarget > rotor ? 2.8 : 1.8));
      if (rotor < 0.05) rotor = 0;
      rotorAngle += rotor * dt;
      rotors.forEach((r, i) => { r.rotation.y = rotorAngle * (i % 2 === 0 ? 1 : -1); });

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

/** 2. Sculptural 5-Finger Articulated Dexterous Robotic Hand on Exhibition Pedestal (Faces viewer directly for RPS!) */
function createShelfProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Rotate cleanly toward isometric camera (+Math.PI / 4) so ALL 5 fingers & palm read instantly!
  const display = new THREE.Group();
  display.rotation.y = Math.PI / 4;
  root.add(display);

  // Clean machined museum pedestal + servo forearm cuff
  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 8), m.mid);
  pedBase.position.y = 0.07;
  const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.30, 0.05, 8), m.light);
  pedTop.position.y = 0.16;
  const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.24, 8), m.primary);
  forearm.position.y = 0.29;
  const servoBand = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 8), m.dark);
  servoBand.position.y = 0.35;
  display.add(pedBase, pedTop, forearm, servoBand);

  // Bold 1.55x larger 5-finger Shadow/Optimus Dexterous Hand!
  const handPivot = new THREE.Group();
  handPivot.position.set(0, 0.42, 0);
  display.add(handPivot);

  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.12), m.dark);
  wrist.position.y = 0.04;
  const palm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.11), m.light);
  palm.position.y = 0.21;
  const palmCore = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.14, 0.125), m.primary);
  palmCore.position.y = 0.21;
  handPivot.add(wrist, palm, palmCore);

  // 4 TRUE 3-joint articulated fingers (MCP -> PIP -> DIP) so closed fingers physically curl tightly into the palm!
  interface ArticulatedFinger {
    mcp: THREE.Group;
    pip: THREE.Group;
    dip: THREE.Group;
    curl: number;
    curlV: number;
    abduct: number;
  }
  // Thumb is on +X (right side), so left-to-right order is anatomically: Pinky (0), Ring (1), Middle (2), Index (3)!
  const fingers: ArticulatedFinger[] = [];
  const fingerLens = [0.19, 0.24, 0.27, 0.24];
  for (let f = 0; f < 4; f++) {
    const len = fingerLens[f];
    const l1 = len * 0.44;
    const l2 = len * 0.32;
    const l3 = len * 0.24;

    const mcp = new THREE.Group();
    mcp.position.set(-0.125 + f * 0.083, 0.34, 0);
    mcp.rotation.order = 'ZXY';
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.066), m.dark);
    const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.052, l1, 0.056), m.primary);
    seg1.position.y = l1 * 0.5;
    mcp.add(knuckle, seg1);

    const pip = new THREE.Group();
    pip.position.y = l1;
    const pipJoint = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.036, 0.060), m.dark);
    const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.048, l2, 0.052), m.light);
    seg2.position.y = l2 * 0.5;
    pip.add(pipJoint, seg2);

    const dip = new THREE.Group();
    dip.position.y = l2;
    const dipJoint = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.028, 0.052), m.dark);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.046, l3 + 0.015, 0.050), m.emissive);
    tip.position.y = l3 * 0.5;
    dip.add(dipJoint, tip);

    pip.add(dip);
    mcp.add(pip);
    handPivot.add(mcp);
    fingers.push({ mcp, pip, dip, curl: 0, curlV: 0, abduct: 0 });
  }

  // True 2-DoF opposable thumb (CMC abduction/opposition + MCP flexion wrapping snugly across the curled fingers!)
  const thumbCMC = new THREE.Group();
  thumbCMC.position.set(0.165, 0.165, 0.028);
  thumbCMC.rotation.order = 'YXZ';
  const thumbBaseJoint = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.068), m.dark);
  const thumbProx = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.058, 0.058), m.primary);
  thumbProx.position.set(0.062, 0.015, 0);
  thumbCMC.add(thumbBaseJoint, thumbProx);

  const thumbMCP = new THREE.Group();
  thumbMCP.position.set(0.12, 0.015, 0);
  const thumbMidJoint = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, 0.056), m.dark);
  const thumbDist = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.052, 0.052), m.emissive);
  thumbDist.position.set(0.048, 0.005, 0);
  thumbMCP.add(thumbMidJoint, thumbDist);
  thumbCMC.add(thumbMCP);
  handPivot.add(thumbCMC);

  const halo = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 16), m.emissive);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.20;
  halo.visible = false;
  root.add(halo);

  enableShadows(root);
  halo.castShadow = false;
  const setHover = createHoverSetter(root);

  // Anatomical tendon curl factor (0 = straight open, 1 = tightly curled into palm across MCP+PIP+DIP!)
  // Finger indices: 0 = Pinky (-X), 1 = Ring, 2 = Middle, 3 = Index (+X, right beside thumb!)
  // Positive Z rotation tilts finger LEFT (-X); negative Z rotation tilts finger RIGHT (+X).
  const poseTargets = [
    { curls: [1.0, 1.0, 1.0, 1.0], abd: [0, 0, 0, 0], thumbOpp: 1.0 },                  // Rock ✊ (all 4 curled + thumb locked over)
    { curls: [0.06, 0.05, 0.05, 0.06], abd: [0.16, 0.05, -0.05, -0.16], thumbOpp: 0.0 }, // Paper ✋ (natural open fan)
    { curls: [1.0, 1.0, 0.03, 0.03], abd: [0, 0, 0.18, -0.22], thumbOpp: 0.86 },         // Scissors ✌ (Middle + Index V-spread; Pinky + Ring curled!)
  ];

  let thumbOpp = 0;
  let thumbOppV = 0;
  let wristPitch = 0;
  let wristPitchV = 0;
  let lastTime = 0;

  return {
    id: 'shelf',
    root,
    update(ctx) {
      setHover(ctx.hovered);
      const t = ctx.time * 0.001;
      const dt = lastTime ? Math.min(0.045, Math.max(0.004, (ctx.time - lastTime) * 0.001)) : 1 / 60;
      lastTime = ctx.time;

      const shaking = ctx.activeFrac > 0 && ctx.activeFrac < 0.48;
      // Default idle shows Open Hand (Paper = 1) with gentle staggered servo breathing!
      const poseIdx = shaking ? 0 : ctx.clickCount === 0 ? 1 : ctx.stage % 3;
      const targetPose = poseTargets[poseIdx];

      // 2nd-order tendon servo actuation per finger (natural proximal-to-distal anatomical curl!)
      fingers.forEach((fg, i) => {
        const idleBreath = poseIdx === 1 ? Math.sin(t * 2.1 + i * 0.55) * 0.055 : 0;
        const cTarget = clamp(targetPose.curls[i] + idleBreath, 0, 1.05);
        const a = 210 * (cTarget - fg.curl) - 22 * fg.curlV;
        fg.curlV += a * dt;
        fg.curl += fg.curlV * dt;
        fg.abduct = lerp(fg.abduct, targetPose.abd[i], Math.min(1, dt * 12));

        const c = clamp(fg.curl, 0, 1.08);
        // Anatomical MCP / PIP / DIP tendon coupling (wraps cleanly into the palm!)
        fg.mcp.rotation.x = c * 1.28;
        fg.mcp.rotation.z = fg.abduct;
        fg.pip.rotation.x = c * 1.58;
        fg.dip.rotation.x = c * 1.02;
      });

      // 2-DoF opposable thumb folds forward (+Z) and inward across curled fingers during Rock / Scissors!
      const tA = 190 * (targetPose.thumbOpp - thumbOpp) - 21 * thumbOppV;
      thumbOppV += tA * dt;
      thumbOpp += thumbOppV * dt;
      const to = clamp(thumbOpp, 0, 1.05);
      thumbCMC.rotation.y = lerp(-0.18, -1.28, to);  // Swing thumb forward (+Z) & across the front of the palm!
      thumbCMC.rotation.z = lerp(0.46, -0.18, to);   // Lower thumb onto curled fingers
      thumbMCP.rotation.y = lerp(-0.08, -0.88, to);  // Flex distal thumb phalanx inward!

      // Anchored realistic wrist-flexion RPS pump ("1-2-3-SHOOT!") — wrist stays physically attached to forearm cuff!
      const wristTarget = shaking
        ? Math.sin(ctx.activeFrac * Math.PI * 6.2) * 0.42
        : ctx.hovered
          ? Math.sin(t * 4.5) * 0.10
          : Math.sin(t * 1.6) * 0.03;
      const wA = 220 * (wristTarget - wristPitch) - 22 * wristPitchV;
      wristPitchV += wA * dt;
      wristPitch += wristPitchV * dt;
      handPivot.position.y = 0.42;
      handPivot.rotation.x = wristPitch;
      handPivot.rotation.z = shaking ? 0 : Math.sin(t * 1.3) * 0.04;

      halo.visible = ctx.activeFrac >= 0.48 && ctx.activeFrac < 0.92;
      if (halo.visible) halo.scale.setScalar(1 + (ctx.activeFrac - 0.48) * 1.5);
    },
  };
}

/** 3. Unmistakable EV / Robot Wireless Charging Station (Inductive bolt mat + LED kiosk + brass contact prongs!) */
function createChargerProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Wide chamfered inductive charging floor mat with glowing inlaid lightning bolt emblem!
  const padFrame = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 0.78), m.primary);
  padFrame.position.set(0, 0.02, 0.16);
  const padInner = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.048, 0.68), m.dark);
  padInner.position.set(0, 0.025, 0.16);
  root.add(padFrame, padInner);

  // Inlaid glowing lightning emblem right on the floor pad
  const padBoltA = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.18), m.emissive);
  padBoltA.position.set(0.03, 0.052, 0.10);
  padBoltA.rotation.y = 0.35;
  const padBoltB = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.015, 0.18), m.emissive);
  padBoltB.position.set(-0.03, 0.052, 0.22);
  padBoltB.rotation.y = 0.35;
  root.add(padBoltA, padBoltB);

  // Sleek EV-style charging kiosk tower at back edge (-Z) with hooded crown & recessed dark LED screen!
  const pylonBase = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.26), m.mid);
  pylonBase.position.set(0, 0.08, -0.22);
  const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.66, 0.20), m.primary);
  pylon.position.set(0, 0.44, -0.23);
  const screenRecess = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.04), m.dark);
  screenRecess.position.set(0, 0.46, -0.125);
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.28), m.light);
  hood.position.set(0, 0.78, -0.20);
  const topBeacon = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.08), m.emissive);
  topBeacon.position.set(0, 0.83, -0.16);
  root.add(pylonBase, pylon, screenRecess, hood, topBeacon);

  // Twin brass docking contact prongs protruding at lower front of kiosk (classic robot-dock silhouette!)
  for (const px of [-0.11, 0.11]) {
    const prong = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.10), m.light);
    prong.position.set(px, 0.15, -0.09);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.03), m.emissive);
    tip.position.set(px, 0.15, -0.03);
    root.add(prong, tip);
  }

  // 4-bar glowing LED battery charge meter inside the dark front screen
  const bars: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.055, 0.025), m.emissive);
    bar.position.set(0, 0.31 + i * 0.092, -0.105);
    bars.push(bar);
    root.add(bar);
  }

  // Floating rotating golden lightning bolt hologram above the kiosk while charging
  const boltGroup = new THREE.Group();
  boltGroup.position.set(0, 1.02, -0.20);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.15, 0.04), m.emissive);
  b1.position.set(0.03, 0.06, 0);
  b1.rotation.z = -0.35;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.15, 0.04), m.emissive);
  b2.position.set(-0.03, -0.05, 0);
  b2.rotation.z = -0.35;
  boltGroup.add(b1, b2);
  boltGroup.visible = false;
  root.add(boltGroup);

  const ring = new THREE.Mesh(new THREE.RingGeometry(0.26, 0.32, 16), m.emissive);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(0, 0.058, 0.18);
  ring.visible = false;
  root.add(ring);

  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.20, 0.25, 16), m.emissive);
  ring2.rotation.x = -Math.PI / 2;
  ring2.position.set(0, 0.06, 0.18);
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
        boltGroup.position.y = 1.02 + Math.sin(t * 4.5) * 0.06;
        boltGroup.rotation.y = t * 2.4;
      }

      const pulsing = ctx.dogCharging || ctx.activeFrac > 0 || ctx.hovered;
      ring.visible = pulsing;
      ring2.visible = ctx.dogCharging || ctx.activeFrac > 0;
      if (ring.visible) {
        const p1 = (t * (ctx.dogCharging ? 1.4 : 1.8)) % 1;
        ring.scale.setScalar(1 + p1 * (ctx.dogCharging || ctx.activeFrac > 0 ? 1.5 : 0.45));
      }
      if (ring2.visible) {
        const p2 = (t * 1.4 + 0.5) % 1;
        ring2.scale.setScalar(1 + p2 * 1.5);
      }
    },
  };
}

/** 4. Enclosed CoreXY 3D Printer (Bambu/Voron style with visible right-side Filament Spool, touchscreen & mini iEbo print!) */
function createPrinterProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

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

  // Enclosed rear wall & recessed side walls so the printer reads as an unmistakable CoreXY cabinet!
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

  // Solid top lid housing with chamfered bright-gold crown + inner chamber LED strip
  const topHousing = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.11, 0.64), m.primary);
  topHousing.position.y = 0.88;
  const topCrown = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.58), m.light);
  topCrown.position.y = 0.95;
  const chamberLight = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.05), m.emissive);
  chamberLight.position.set(0, 0.815, 0.18);
  root.add(topHousing, topCrown, chamberLight);

  // Iconic rotating Filament Spool mounted prominently on the VISIBLE right (+X) side + arching PTFE guide tube!
  const spoolMount = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.06), m.dark);
  spoolMount.position.set(0.38, 0.62, -0.06);
  const spoolGroup = new THREE.Group();
  spoolGroup.position.set(0.45, 0.62, -0.06);
  const flangeA = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.028, 12), m.dark);
  flangeA.rotation.z = Math.PI / 2;
  flangeA.position.x = -0.055;
  const flangeB = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.028, 12), m.dark);
  flangeB.rotation.z = Math.PI / 2;
  flangeB.position.x = 0.055;
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.09, 12), m.emissive);
  coil.rotation.z = Math.PI / 2;
  spoolGroup.add(flangeA, flangeB, coil);

  const ptfeTube = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 6, 12, Math.PI * 0.72), m.light);
  ptfeTube.position.set(0.28, 0.88, -0.06);
  root.add(spoolMount, spoolGroup, ptfeTube);

  // Heated magnetic PEI build plate
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.42), m.dark);
  bed.position.set(0.02, 0.26, 0.02);
  const bedGrid = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.38), m.mid);
  bedGrid.position.set(0.02, 0.285, 0.02);
  root.add(bed, bedGrid);

  // Moving CoreXY gantry rail & chunky toolhead + glowing nozzle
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

  // Miniature golden voxel iEbo figurine growing layer-by-layer on the bed!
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

/** 5. Vicon Optical Motion-Capture Truss Tower (4-rail aluminum truss + 8-LED IR strobe camera + live laser lock!) */
function createMocapProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Heavy 4-corner bolted tripod/truss base plate
  const basePlate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.07, 0.46), m.mid);
  basePlate.position.y = 0.035;
  root.add(basePlate);
  for (const bx of [-0.18, 0.18]) {
    for (const bz of [-0.18, 0.18]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.09, 0.10), m.dark);
      foot.position.set(bx, 0.045, bz);
      root.add(foot);
    }
  }

  // Open 4-rail studio aluminum truss tower with horizontal ladder rungs (unmistakable MoCap truss!)
  for (const tx of [-0.095, 0.095]) {
    for (const tz of [-0.095, 0.095]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.90, 0.032), m.primary);
      rail.position.set(tx, 0.52, tz);
      root.add(rail);
    }
  }
  for (let i = 0; i < 4; i++) {
    const ry = 0.24 + i * 0.22;
    const ringF = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.025), m.mid);
    ringF.position.set(0, ry, 0.095);
    const ringB = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.025, 0.025), m.mid);
    ringB.position.set(0, ry, -0.095);
    const ringL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.21), m.mid);
    ringL.position.set(-0.095, ry, 0);
    const ringR = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.21), m.mid);
    ringR.position.set(0.095, ry, 0);
    root.add(ringF, ringB, ringL, ringR);
  }

  // Pan-tilt yoke bracket at top of truss
  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), m.dark);
  yoke.position.y = 0.99;
  root.add(yoke);

  // Iconic Vicon Vantage / Vero MoCap Camera Head with circular ring of glowing IR strobe LEDs around dark lens!
  const camHead = new THREE.Group();
  camHead.position.y = 1.12;
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.26), m.light);
  const lensHood = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.105, 0.07, 8), m.dark);
  lensHood.rotation.x = Math.PI / 2;
  lensHood.position.z = 0.145;
  const lensCore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 8), m.primary);
  lensCore.rotation.x = Math.PI / 2;
  lensCore.position.z = 0.15;
  const irRing = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.018, 6, 12), m.emissive);
  irRing.position.z = 0.182;
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 6), m.mid);
  antenna.position.set(-0.08, 0.15, -0.08);
  camHead.add(body, lensHood, lensCore, irRing, antenna);

  const laserPivot = new THREE.Group();
  laserPivot.position.set(0, 0, 0.16);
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
        const dy = 0.45 - 1.12;
        const totalLen = Math.hypot(horizDist, dy);

        camHead.rotation.y = Math.atan2(dx, dz);
        irRing.visible = Math.sin(t * 20) > -0.4;
        laserPivot.visible = true;
        laserPivot.rotation.x = Math.atan2(-dy, Math.max(0.05, horizDist));
        laserPivot.scale.z = Math.max(0.2, totalLen - 0.14);

        lockRing.visible = true;
        lockRing.position.set(dx, 0.04, dz);
        lockRing.rotation.z = t * 2.5;
        lockRing.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
      } else {
        camHead.rotation.y = Math.sin(t * 1.1) * 0.30;
        irRing.visible = true;
        laserPivot.visible = false;
        lockRing.visible = false;
      }
    },
  };
}

/** 6. Quadruped Locomotion Step-Test Stairs (Substantial 3-step benchmark rig with tread strips, ruler & handrails!) */
function createStairsProp(base: PaletteMaterials): AnimatedLabProp {
  const m = cloneMats(base);
  const root = new THREE.Group();

  // Roomy 3-step robotics locomotion staircase proportioned cleanly for iEbo (width 1.36, depth 0.96, height 0.54)
  const s1 = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.18, 0.96), m.mid);
  s1.position.y = 0.09;
  const s1Grip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.86), m.dark);
  s1Grip.position.set(-0.46, 0.185, 0);
  const s1Trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.98), m.light);
  s1Trim.position.set(-0.66, 0.175, 0);

  const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.18, 0.96), m.primary);
  s2.position.set(0.20, 0.27, 0);
  const s2Grip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.86), m.dark);
  s2Grip.position.set(-0.08, 0.365, 0);
  const s2Trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.98), m.light);
  s2Trim.position.set(-0.26, 0.355, 0);

  const s3 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.96), m.light);
  s3.position.set(0.39, 0.45, 0);
  const s3Grip = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.015, 0.84), m.dark);
  s3Grip.position.set(0.41, 0.545, 0);
  const s3Trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.98), m.emissive);
  s3Trim.position.set(0.11, 0.535, 0);

  root.add(s1, s1Grip, s1Trim, s2, s2Grip, s2Trim, s3, s3Grip, s3Trim);

  // Classic robotics test-rig tubular side handrails with stanchion posts along both edges (z = ±0.46)
  for (const rz of [-0.46, 0.46]) {
    const postLow = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), m.dark);
    postLow.position.set(-0.56, 0.30, rz);
    const postMid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), m.dark);
    postMid.position.set(-0.14, 0.48, rz);
    const postTopA = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.04), m.dark);
    postTopA.position.set(0.16, 0.65, rz);
    const postTopB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.26, 0.04), m.dark);
    postTopB.position.set(0.64, 0.65, rz);
    const slopeRail = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.038, 0.042), m.light);
    slopeRail.position.set(-0.20, 0.59, rz);
    slopeRail.rotation.z = 0.42;
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.038, 0.042), m.light);
    topRail.position.set(0.40, 0.77, rz);
    root.add(postLow, postMid, postTopA, postTopB, slopeRail, topRail);
  }

  // Elevation calibration ruler notches on the visible front (+Z) cheek wall!
  for (let i = 0; i < 3; i++) {
    const tick = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.025), m.emissive);
    tick.position.set(0.40, 0.14 + i * 0.18, 0.485);
    root.add(tick);
  }

  const laserBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, 1.02), m.emissive);
  laserBar.position.set(-0.60, 0.58, 0);
  laserBar.visible = false;
  root.add(laserBar);

  const goalCrown = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 16), m.emissive);
  goalCrown.rotation.x = -Math.PI / 2;
  goalCrown.position.set(0.40, 0.56, 0);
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
