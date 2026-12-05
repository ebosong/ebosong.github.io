import type { EnginePhase, EntityId, GridPoint, HardwareId, Locale, Point } from '../types/schema';
import { gestureHints, labels } from '../content/i18n';
import { ACTIVATE_MS, RETURN_MS, samplePose } from './entityActions';
import type { ActionMode, Pose } from './entityActions';
import {
  CAMERA_DAMPING,
  CAMERA_LIMIT,
  CENTERS,
  clamp,
  COLORS as C,
  DEFAULT_CAMERA,
  DRAG_THRESHOLD,
  easeOutCubic,
  HARDWARE,
  HATCH,
  LAB_PROPS,
  lerp,
  TILE_H,
  TILE_W,
  type LabPropId,
} from './constants';
import { gridToScreen, hitDiamond, hitHardware } from './isoMath';
import { clearTextCache, pixelText } from './pixelText';
import { findPath } from './pathfinder';
import { line, rect } from './pixels';
import type { SynthAudio } from './audio';
import { Scene3DRenderer, type PropRenderState, type RoamingDogState } from './Scene3DRenderer';

export interface EngineCallbacks {
  entityHovered?: (id: EntityId | null) => void;
  entityActivated: (id: EntityId) => void;
  entityReady: (id: EntityId) => void;
  entityReturning: () => void;
  entityReturned: () => void;
  firstPanCompleted: () => void;
  hatchEntered: (entered: boolean) => void;
}

interface CameraTween {
  from: Point;
  to: Point;
  start: number;
  duration: number;
}

interface LabelBox {
  id: EntityId;
  x: number;
  y: number;
  w: number;
  h: number;
}

type ActiveGesture =
  | { type: 'hold_scan'; entity: 'about'; start: number; progress: number; lastTickStep: number }
  | { type: 'pull_blade'; entity: 'publications'; startX: number; startY: number; progress: number; lastTickStep: number }
  | { type: 'lift_arm'; entity: 'projects'; startX: number; startY: number; progress: number; lastTickStep: number };

const ENTITY_TO_HW: Record<EntityId, Exclude<HardwareId, 'dog'>> = {
  about: 'sensor',
  publications: 'gpu',
  projects: 'arms',
  notes: 'vr',
  contact: 'flag',
};

type HitTarget = EntityId | LabPropId | 'hatch' | 'dog' | null;

const PROP_IDS = new Set<string>(LAB_PROPS.map(p => p.id));
function isLabProp(t: HitTarget): t is LabPropId {
  return t !== null && PROP_IDS.has(t);
}
function isEntity(t: HitTarget): t is EntityId {
  return t === 'about' || t === 'publications' || t === 'projects' || t === 'notes' || t === 'contact';
}

const HOLD_MS = 500;
const PULL_BLADE_PX = 42;
const LIFT_ARM_PX = 40;
const DOUBLE_CLICK_MS = 380;
const PROP_ANIM_MS = 1450;

export class LabBoardEngine {
  phase: EnginePhase = 'BOARD_IDLE';
  activeEntity: EntityId | null = null;
  private scene3d: Scene3DRenderer;
  private hud: CanvasRenderingContext2D;
  private locale: Locale;
  private camera: Point = { ...DEFAULT_CAMERA };
  private savedCamera: Point = { ...DEFAULT_CAMERA };
  private velocity: Point = { x: 0, y: 0 };
  private tween: CameraTween | null = null;
  private pointer: Point = { x: 0, y: 0 };
  private down: { x: number; y: number; lastX: number; lastY: number; id: number; lastTime: number; target: HitTarget } | null = null;
  private hover: HitTarget = null;
  private path: GridPoint[] = [];
  private previousGoal: GridPoint = { gx: 0, gy: 0 };
  private labelBoxes: LabelBox[] = [];
  private phaseStart = 0;
  private pending: EntityId | null = null;
  private hatchOpen = 0;
  private hatchWasOpen = false;
  private frame = 0;
  private lastFrame = 0;
  private disposed = false;
  private motion = matchMedia('(prefers-reduced-motion: reduce)');
  private reduced = this.motion.matches;
  private hasPanned = false;

  // Distinct per-hardware interactive gesture state
  private gesture: ActiveGesture | null = null;
  private vrZoom = 0;
  private vrLastWheelTime = 0;
  private vrLastClickTime = 0;
  private nudge: { entity: EntityId; until: number } | null = null;

  // Interactive lab Easter-egg prop states
  private propAnim = new Map<LabPropId, { start: number; bubbleUntil: number; clicks: number }>();

  // Autonomous roaming Unitree Go2 lab companion state
  private dog = {
    x: 1.35,
    z: -0.35,
    yaw: Math.PI * 0.72,
    targetX: 1.6,
    targetZ: 1.5,
    mode: 'patrol' as 'patrol' | 'scan',
    scanUntil: 0,
    gaitPhase: 0,
    greetUntil: 0,
    bubbleUntil: 0,
  };

  constructor(
    private board: HTMLCanvasElement,
    private hudCanvas: HTMLCanvasElement,
    locale: Locale,
    private audio: SynthAudio,
    private callbacks: EngineCallbacks,
  ) {
    const hud = hudCanvas.getContext('2d');
    if (!hud) throw new Error('HUD 2D Canvas is unavailable');
    this.hud = hud;
    this.locale = locale;

    const w = Math.max(160, Math.floor(window.innerWidth / 2));
    const h = Math.max(160, Math.floor(window.innerHeight / 2));
    this.board.width = this.hudCanvas.width = w;
    this.board.height = this.hudCanvas.height = h;
    this.hud.imageSmoothingEnabled = false;

    this.scene3d = new Scene3DRenderer(board, w, h);
    this.pointer = { x: w / 2, y: h / 2 };

    board.addEventListener('pointerdown', this.pointerDown);
    board.addEventListener('pointermove', this.pointerMove);
    board.addEventListener('pointerup', this.pointerUp);
    board.addEventListener('pointercancel', this.pointerCancel);
    board.addEventListener('pointerleave', this.pointerLeave);
    board.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.visibilityChange);
    this.motion.addEventListener('change', this.motionChange);
    void document.fonts.ready.then(() => {
      if (!this.disposed) clearTextCache();
    });

    this.setPhase('BOARD_IDLE');
    this.frame = requestAnimationFrame(this.tick);
  }

  private setPhase(phase: EnginePhase): void {
    this.phase = phase;
    this.phaseStart = performance.now();
    this.board.dataset.phase = phase;
    this.board.dataset.entity = this.activeEntity ?? '';
  }

  setLocale(locale: Locale): void {
    this.locale = locale;
    clearTextCache();
    this.labelBoxes = [];
  }

  setReading(reading: boolean): void {
    if (reading && this.phase === 'ENTITY_ACTIVE') this.setPhase('ARTICLE_READING');
    else if (!reading && this.phase === 'ARTICLE_READING') this.setPhase('ENTITY_ACTIVE');
  }

  activateEntity(id: EntityId): void {
    if (this.phase.startsWith('ABYSS')) this.exitAbyss();
    if (this.activeEntity === id && this.phase !== 'ENTITY_RETURNING') return;
    if (this.activeEntity) {
      this.pending = id;
      if (this.phase !== 'ENTITY_RETURNING') this.returnEntity(false, true);
      return;
    }
    this.pending = null;
    this.gesture = null;
    this.vrZoom = 0;
    this.nudge = null;
    this.activeEntity = id;
    this.savedCamera = { ...this.camera };
    this.velocity = { x: 0, y: 0 };
    this.hover = null;
    this.path = [];
    this.down = null;
    this.setPhase('ENTITY_ACTIVATING');
    this.focusCamera(id);
    this.audio.playActivate(id);
    this.callbacks.entityActivated(id);
    if (this.reduced) this.finishActivation();
  }

  private focusCamera(id: EntityId): void {
    const center = CENTERS[id];
    const fraction = window.innerWidth <= 700 ? 0.25 : 0.27;
    const to = {
      x: (center.gx - center.gy) * (TILE_W / 2),
      y: (center.gx + center.gy) * (TILE_H / 2) + this.board.height * (0.5 - fraction),
    };
    this.tween = { from: { ...this.camera }, to, start: performance.now(), duration: this.reduced ? 0 : 400 };
    if (this.reduced) {
      this.camera = to;
      this.tween = null;
    }
  }

  private finishActivation(): void {
    this.setPhase('ENTITY_ACTIVE');
    if (this.activeEntity) this.callbacks.entityReady(this.activeEntity);
  }

  returnEntity(notify = true, preservePending = false): void {
    if (!this.activeEntity) return;
    if (!preservePending) this.pending = null;
    if (notify) this.callbacks.entityReturning();
    if (this.phase === 'ENTITY_RETURNING') return;
    this.setPhase('ENTITY_RETURNING');
    this.tween = {
      from: { ...this.camera },
      to: { ...this.savedCamera },
      start: performance.now(),
      duration: this.reduced ? 0 : RETURN_MS[this.activeEntity],
    };
    this.audio.playReturn(this.activeEntity);
    if (this.reduced) {
      this.camera = { ...this.savedCamera };
      this.tween = null;
      this.finishReturn();
    }
  }

  private finishReturn(): void {
    if (this.activeEntity) this.previousGoal = CENTERS[this.activeEntity];
    this.activeEntity = null;
    this.setPhase('BOARD_IDLE');
    this.callbacks.entityReturned();
    if (this.pending) {
      const next = this.pending;
      this.pending = null;
      this.activateEntity(next);
    }
  }

  resetCam(): void {
    if (this.activeEntity || this.phase.startsWith('ABYSS')) return;
    this.velocity = { x: 0, y: 0 };
    this.tween = { from: { ...this.camera }, to: { ...DEFAULT_CAMERA }, start: performance.now(), duration: this.reduced ? 0 : 380 };
  }

  panBy(x: number, y: number): void {
    if (this.phase !== 'BOARD_IDLE') return;
    this.camera.x = clamp(this.camera.x + x, -CAMERA_LIMIT.x, CAMERA_LIMIT.x);
    this.camera.y = clamp(this.camera.y + y, -CAMERA_LIMIT.y, CAMERA_LIMIT.y);
    this.recordPan();
  }

  exitAbyss(): void {
    if (!this.phase.startsWith('ABYSS')) return;
    this.setPhase('BOARD_IDLE');
    this.callbacks.hatchEntered(false);
    this.audio.playStandbyReturn();
  }

  private recordPan(): void {
    if (!this.hasPanned) {
      this.hasPanned = true;
      this.callbacks.firstPanCompleted();
    }
  }

  private project(p: GridPoint): Point {
    return gridToScreen(p.gx, p.gy, this.camera.x, this.camera.y, this.board.width, this.board.height);
  }

  private pointerPoint(event: PointerEvent | WheelEvent): Point {
    const bounds = this.board.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) * this.board.width) / bounds.width,
      y: ((event.clientY - bounds.top) * this.board.height) / bounds.height,
    };
  }

  private hit(point: Point): HitTarget {
    const padding = window.innerWidth <= 700 ? 10 : 4;
    for (const hardware of [...HARDWARE].reverse()) {
      if (this.activeEntity && hardware.entity !== this.activeEntity) continue;
      const base = this.project(hardware.grid);
      if (hitHardware(point, base, padding)) return hardware.entity;
    }
    if (!this.activeEntity) {
      const dogBase = this.project({ gx: this.dog.x, gy: this.dog.z });
      if (hitHardware(point, dogBase, padding)) return 'dog';
      for (const prop of [...LAB_PROPS].reverse()) {
        const base = this.project(prop.grid);
        if (hitHardware(point, base, padding - 4)) return prop.id;
      }
      if (hitDiamond(point, this.project(HATCH), 52 + padding, 26 + padding)) return 'hatch';
    }
    for (const label of this.labelBoxes) {
      if (point.x >= label.x && point.x <= label.x + label.w && point.y >= label.y && point.y <= label.y + label.h) {
        return label.id;
      }
    }
    return null;
  }

  private triggerNudge(entity: EntityId): void {
    this.nudge = { entity, until: performance.now() + 1500 };
    this.audio.playHover();
  }

  private onWheel = (event: WheelEvent): void => {
    if (this.phase !== 'BOARD_IDLE' || this.activeEntity) return;
    this.pointer = this.pointerPoint(event);
    const target = this.hit(this.pointer);
    if (target === 'notes') {
      event.preventDefault();
      void this.audio.unlock();
      this.vrZoom = clamp(this.vrZoom + 0.34, 0, 1);
      this.vrLastWheelTime = performance.now();
      this.audio.playHover();
      if (this.vrZoom >= 0.99) {
        this.activateEntity('notes');
      }
    }
  };

  private pointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    void this.audio.unlock();
    this.pointer = this.pointerPoint(event);
    const target = this.hit(this.pointer);
    const now = performance.now();

    this.down = {
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      id: event.pointerId,
      lastTime: now,
      target,
    };
    this.velocity = { x: 0, y: 0 };
    this.board.setPointerCapture(event.pointerId);

    // Start hardware-specific tactile gestures on BOARD_IDLE!
    if (this.phase === 'BOARD_IDLE' && !this.activeEntity) {
      if (target === 'about') {
        if (this.reduced) { this.activateEntity('about'); return; }
        this.gesture = { type: 'hold_scan', entity: 'about', start: now, progress: 0, lastTickStep: 0 };
        this.audio.playHover();
      } else if (target === 'publications') {
        if (this.reduced) { this.activateEntity('publications'); return; }
        this.gesture = { type: 'pull_blade', entity: 'publications', startX: event.clientX, startY: event.clientY, progress: 0, lastTickStep: 0 };
      } else if (target === 'projects') {
        if (this.reduced) { this.activateEntity('projects'); return; }
        this.gesture = { type: 'lift_arm', entity: 'projects', startX: event.clientX, startY: event.clientY, progress: 0, lastTickStep: 0 };
      }
    }
  };

  private pointerMove = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    this.pointer = this.pointerPoint(event);

    // Handle active physical hardware drag/hold gestures (instead of panning the board!)
    if (this.down && this.gesture && this.phase === 'BOARD_IDLE') {
      const dx = event.clientX - this.down.x;
      const dy = event.clientY - this.down.y;

      if (this.gesture.type === 'hold_scan') {
        // Cancel hold if pointer wanders too far away
        if (Math.hypot(dx, dy) > 28) {
          this.gesture = null;
        }
      } else if (this.gesture.type === 'pull_blade') {
        // Pull GPU compute blade outward along down-right rail (generously accepts right/down pull)
        const railPull = Math.max(0, dx * 0.65 + dy * 0.75, Math.hypot(dx, dy) * 0.55);
        this.gesture.progress = clamp(railPull / PULL_BLADE_PX);
        const step = Math.floor(this.gesture.progress * 4);
        if (step > this.gesture.lastTickStep) {
          this.gesture.lastTickStep = step;
          this.audio.playHover();
        }
        if (this.gesture.progress >= 1) {
          this.releaseCapture(event.pointerId);
          this.activateEntity('publications');
          return;
        }
      } else if (this.gesture.type === 'lift_arm') {
        // Pull upward to grasp and lift the golden target cube with ALOHA dual arms
        const upPull = Math.max(0, -dy, Math.hypot(dx, dy) * 0.45 * (dy < 4 ? 1 : 0));
        this.gesture.progress = clamp(upPull / LIFT_ARM_PX);
        const step = Math.floor(this.gesture.progress * 4);
        if (step > this.gesture.lastTickStep) {
          this.gesture.lastTickStep = step;
          this.audio.playHover();
        }
        if (this.gesture.progress >= 1) {
          this.releaseCapture(event.pointerId);
          this.activateEntity('projects');
          return;
        }
      }
      this.board.style.cursor = 'grabbing';
      return;
    }

    // Standard open-lab camera panning when dragging on empty floor / non-drag hardware
    if (this.down && !this.activeEntity && (this.phase === 'BOARD_IDLE' || this.phase === 'BOARD_PANNING')) {
      const distance = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
      if (distance > DRAG_THRESHOLD && this.phase !== 'BOARD_PANNING') {
        this.setPhase('BOARD_PANNING');
        this.tween = null;
        this.hover = null;
        this.path = [];
        this.recordPan();
      }
      if (this.phase === 'BOARD_PANNING') {
        const bounds = this.board.getBoundingClientRect();
        const dx = (-(event.clientX - this.down.lastX) * this.board.width) / bounds.width;
        const dy = (-(event.clientY - this.down.lastY) * this.board.height) / bounds.height;
        const resistanceX = Math.abs(this.camera.x + dx) > CAMERA_LIMIT.x ? 0.35 : 1;
        const resistanceY = Math.abs(this.camera.y + dy) > CAMERA_LIMIT.y ? 0.35 : 1;
        this.camera.x += dx * resistanceX;
        this.camera.y += dy * resistanceY;
        const dt = Math.max(8, performance.now() - this.down.lastTime);
        this.velocity = { x: (dx * resistanceX * 16.67) / dt, y: (dy * resistanceY * 16.67) / dt };
        this.down.lastX = event.clientX;
        this.down.lastY = event.clientY;
        this.down.lastTime = performance.now();
      }
    } else if (!this.down && (this.phase === 'BOARD_IDLE' || this.phase === 'ENTITY_ACTIVE')) {
      const hovered = this.hit(this.pointer);
      if (this.hover !== hovered) {
        this.hover = hovered;
        this.callbacks.entityHovered?.(isEntity(hovered) ? hovered : null);
        this.path = isEntity(hovered) ? findPath(this.previousGoal, CENTERS[hovered]) : [];
        if (hovered) this.audio.playHover();
      }
    }

    this.board.style.cursor = this.phase === 'BOARD_PANNING' ? 'grabbing' : this.hover ? 'pointer' : 'grab';
  };

  private releaseCapture(pointerId: number): void {
    this.down = null;
    if (this.board.hasPointerCapture(pointerId)) this.board.releasePointerCapture(pointerId);
  }

  private pointerUp = (event: PointerEvent): void => {
    if (!this.down || this.down.id !== event.pointerId) return;
    const wasDragging = this.phase === 'BOARD_PANNING';
    const distance = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
    const activeGesture = this.gesture;
    this.gesture = null;

    if (performance.now() - this.down.lastTime > 90) this.velocity = { x: 0, y: 0 };
    this.releaseCapture(event.pointerId);

    // Finalize partial pull/hold gestures
    if (activeGesture) {
      if ((activeGesture.type === 'pull_blade' || activeGesture.type === 'lift_arm') && activeGesture.progress >= 0.70) {
        this.activateEntity(activeGesture.entity);
        return;
      }
      // Released too early / quick tap -> gently teach the hardware-specific gesture!
      this.triggerNudge(activeGesture.entity);
      return;
    }

    if (wasDragging) {
      this.setPhase('BOARD_IDLE');
      return;
    }
    if (distance > DRAG_THRESHOLD) return;

    const hit = this.hit(this.pointerPoint(event));

    // Clicking active hardware returns to the lab
    if (this.activeEntity && hit === this.activeEntity) {
      this.returnEntity();
      return;
    }

    if (this.phase !== 'BOARD_IDLE') return;

    if (hit === 'dog') {
      const now = performance.now();
      this.dog.greetUntil = now + 520;
      this.dog.bubbleUntil = now + 1700;
      this.dog.mode = 'patrol';
      this.pickNextDogWaypoint();
      this.audio.playQuadrupedTrot();
      return;
    }

    if (isLabProp(hit)) {
      const now = performance.now();
      const prev = this.propAnim.get(hit);
      this.propAnim.set(hit, { start: now, bubbleUntil: now + 1850, clicks: (prev?.clicks ?? 0) + 1 });
      if (hit === 'charger') {
        // Clicking the charging dock actually summons the roaming Unitree Go2 over to charge!
        const def = LAB_PROPS.find(p => p.id === 'charger')!;
        this.dog.mode = 'patrol';
        this.dog.targetX = def.grid.gx;
        this.dog.targetZ = def.grid.gy - 0.85;
        this.dog.bubbleUntil = now + 1900;
        this.audio.playWaypointReach();
      } else if (hit === 'drone') {
        this.audio.playSensorScan();
      } else if (hit === 'coffee') {
        this.audio.playVrBoot();
      } else {
        this.audio.playHover();
      }
      return;
    }

    if (hit === 'hatch') {
      if (!this.hatchWasOpen) {
        this.setPhase('HATCH_OPENING');
        this.audio.playHatchOpen();
        if (this.reduced) {
          this.hatchOpen = 1;
          this.hatchWasOpen = true;
          this.setPhase('BOARD_IDLE');
        }
      } else {
        this.setPhase(this.reduced ? 'ABYSS_ACTIVE' : 'ABYSS_DESCENDING');
        this.callbacks.hatchEntered(true);
        this.audio.playAbyssEnter();
      }
      return;
    }

    if (hit === 'contact') {
      // Contact Waypoint Flag: crisp immediate single-click to hoist & ping!
      this.activateEntity('contact');
      return;
    }

    if (hit === 'notes') {
      // VR Headset: Double-Click / Double-Tap (or wheel zoom) to enter VR POV!
      const now = performance.now();
      if (this.reduced || now - this.vrLastClickTime <= DOUBLE_CLICK_MS) {
        this.vrLastClickTime = 0;
        this.activateEntity('notes');
      } else {
        this.vrLastClickTime = now;
        this.vrZoom = Math.max(this.vrZoom, 0.32);
        this.vrLastWheelTime = now;
        this.triggerNudge('notes');
      }
    }
  };

  private pointerCancel = (): void => {
    this.down = null;
    this.gesture = null;
    this.velocity = { x: 0, y: 0 };
    if (this.phase === 'BOARD_PANNING') this.setPhase('BOARD_IDLE');
  };

  private pointerLeave = (): void => {
    if (!this.down) {
      this.hover = null;
      this.path = [];
      this.board.style.cursor = 'grab';
    }
  };

  private resize = (): void => {
    const w = Math.max(160, Math.floor(window.innerWidth / 2));
    const h = Math.max(160, Math.floor(window.innerHeight / 2));
    this.board.width = this.hudCanvas.width = w;
    this.board.height = this.hudCanvas.height = h;
    this.hud.imageSmoothingEnabled = false;
    this.scene3d.resize(w, h);
    if (this.activeEntity && this.phase !== 'ENTITY_RETURNING') this.focusCamera(this.activeEntity);
  };

  private motionChange = (): void => {
    this.reduced = this.motion.matches;
    if (this.reduced && this.phase === 'ENTITY_ACTIVATING') {
      if (this.tween) this.camera = { ...this.tween.to };
      this.tween = null;
      this.finishActivation();
    }
    if (this.reduced && this.phase === 'ENTITY_RETURNING') {
      this.camera = { ...this.savedCamera };
      this.tween = null;
      this.finishReturn();
    }
  };

  private visibilityChange = (): void => {
    if (document.hidden) cancelAnimationFrame(this.frame);
    else if (!this.disposed) {
      this.lastFrame = 0;
      this.frame = requestAnimationFrame(this.tick);
    }
  };

  private pickNextDogWaypoint(): void {
    // Choose a clear open-arena waypoint across the wider lab floor well away from all 5 stations & hatch
    for (let attempt = 0; attempt < 18; attempt++) {
      const tx = (Math.random() * 2 - 1) * 4.0;
      const tz = (Math.random() * 2 - 1) * 4.0;
      if (Math.hypot(tx - this.dog.x, tz - this.dog.z) < 1.5) continue;
      let clear = true;
      for (const h of HARDWARE) {
        if (Math.hypot(tx - h.grid.gx, tz - h.grid.gy) < 1.25) { clear = false; break; }
      }
      for (const p of LAB_PROPS) {
        if (Math.hypot(tx - p.grid.gx, tz - p.grid.gy) < 1.05) { clear = false; break; }
      }
      if (Math.hypot(tx - HATCH.gx, tz - HATCH.gy) < 1.0) clear = false;
      if (clear) {
        this.dog.targetX = tx;
        this.dog.targetZ = tz;
        return;
      }
    }
    this.dog.targetX = 1.4;
    this.dog.targetZ = 0.8;
  }

  private updateRoamingDog(time: number, dtSec: number): void {
    if (this.reduced) return;
    if (this.dog.mode === 'scan') {
      if (time >= this.dog.scanUntil) {
        this.dog.mode = 'patrol';
        this.pickNextDogWaypoint();
      }
      return;
    }

    const dx = this.dog.targetX - this.dog.x;
    const dz = this.dog.targetZ - this.dog.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.12) {
      this.dog.mode = 'scan';
      this.dog.scanUntil = time + 1900 + Math.random() * 1400;
      return;
    }

    // Smooth yaw turn toward heading (Three.js +X forward means yaw = atan2(-dz, dx))
    const desiredYaw = Math.atan2(-dz, dx);
    let diff = desiredYaw - this.dog.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.dog.yaw += diff * Math.min(1, dtSec * 5.2);

    const speed = 0.82;
    const step = Math.min(dist, speed * dtSec);
    this.dog.x += (dx / dist) * step;
    this.dog.z += (dz / dist) * step;
    this.dog.gaitPhase += dtSec * 12.5;
  }

  private update(time: number): void {
    const dtFrames = this.lastFrame ? Math.min(3, (time - this.lastFrame) / 16.667) : 1;
    const dtSec = dtFrames * (1 / 60);
    this.lastFrame = time;

    // Update autonomous Unitree Go2 patrol
    this.updateRoamingDog(time, dtSec);

    // Update active hold-to-scan gesture on About Me sensor tripod
    if (this.gesture?.type === 'hold_scan' && this.phase === 'BOARD_IDLE') {
      this.gesture.progress = clamp((time - this.gesture.start) / HOLD_MS);
      const step = Math.floor(this.gesture.progress * 4);
      if (step > this.gesture.lastTickStep) {
        this.gesture.lastTickStep = step;
        this.audio.playHover();
      }
      if (this.gesture.progress >= 1) {
        if (this.down) this.releaseCapture(this.down.id);
        this.activateEntity('about');
      }
    }

    // Gentle decay for partial VR wheel zoom if user stops scrolling
    if (this.vrZoom > 0 && time - this.vrLastWheelTime > 1200) {
      this.vrZoom = Math.max(0, this.vrZoom - dtSec * 0.9);
    }

    if (this.tween) {
      const p = this.tween.duration ? clamp((time - this.tween.start) / this.tween.duration) : 1;
      const t = easeOutCubic(p);
      this.camera = { x: lerp(this.tween.from.x, this.tween.to.x, t), y: lerp(this.tween.from.y, this.tween.to.y, t) };
      if (p >= 1) this.tween = null;
    } else if (this.phase === 'BOARD_IDLE' && !this.down) {
      if (!this.reduced) {
        this.camera.x += this.velocity.x * dtFrames;
        this.camera.y += this.velocity.y * dtFrames;
      }
      const damping = Math.pow(CAMERA_DAMPING, dtFrames);
      this.velocity.x *= damping;
      this.velocity.y *= damping;
      if (Math.hypot(this.velocity.x, this.velocity.y) < 0.08) this.velocity = { x: 0, y: 0 };
      this.camera.x = lerp(this.camera.x, clamp(this.camera.x, -CAMERA_LIMIT.x, CAMERA_LIMIT.x), 1 - Math.pow(0.78, dtFrames));
      this.camera.y = lerp(this.camera.y, clamp(this.camera.y, -CAMERA_LIMIT.y, CAMERA_LIMIT.y), 1 - Math.pow(0.78, dtFrames));
    }

    const elapsed = time - this.phaseStart;
    if (this.activeEntity && this.phase === 'ENTITY_ACTIVATING' && elapsed >= ACTIVATE_MS[this.activeEntity]) {
      this.finishActivation();
    }
    if (this.activeEntity && this.phase === 'ENTITY_RETURNING' && elapsed >= RETURN_MS[this.activeEntity]) {
      this.finishReturn();
    }
    if (this.phase === 'HATCH_OPENING') {
      this.hatchOpen = easeOutCubic(elapsed / 440);
      if (elapsed >= 440) {
        this.hatchWasOpen = true;
        this.setPhase('BOARD_IDLE');
      }
    }
    if (this.phase === 'ABYSS_DESCENDING' && elapsed >= 700) {
      this.setPhase('ABYSS_ACTIVE');
    }
  }

  private drawGestureGauge(hud: CanvasRenderingContext2D, center: Point, progress: number, circular: boolean): void {
    if (progress <= 0.01) return;
    if (circular) {
      // Crisp 1-bit pixel dotted circular scan ring around sensor tripod
      const cx = Math.round(center.x);
      const cy = Math.round(center.y - 44);
      const radius = 26;
      const steps = 28;
      const lit = Math.ceil(steps * progress);
      for (let i = 0; i < steps; i++) {
        const ang = -Math.PI / 2 + (i / steps) * Math.PI * 2;
        const px = Math.round(cx + Math.cos(ang) * radius);
        const py = Math.round(cy + Math.sin(ang) * radius);
        rect(hud, px, py, i < lit ? 2 : 1, i < lit ? 2 : 1, i < lit ? C.gold : C.dim);
      }
    } else {
      // Crisp 1-bit pixel progress bar
      const barW = 40;
      const barH = 4;
      const x = Math.round(center.x - barW / 2);
      const y = Math.round(center.y + 14);
      rect(hud, x - 1, y - 1, barW + 2, barH + 2, C.obsidian);
      line(hud, x - 1, y - 1, x + barW, y - 1, C.gold);
      line(hud, x - 1, y + barH, x + barW, y + barH, C.gold);
      rect(hud, x, y, Math.round(barW * progress), barH, C.gold);
    }
  }

  private drawLabels(hud: CanvasRenderingContext2D, time: number): void {
    const mobile = window.innerWidth <= 700;
    const w = this.board.width;
    const h = this.board.height;

    // Place clean dapan.es-style 1-bit pixel-serif labels cleanly ABOVE each sculpture's crown (zero overlap!)
    const offsetsY: Record<EntityId, number> = {
      about: -112,
      publications: -114,
      projects: -108,
      notes: -76,
      contact: -116,
    };

    for (const id of Object.keys(CENTERS) as EntityId[]) {
      const p = this.project(CENTERS[id]);
      if (p.x < -50 || p.x > w + 50 || p.y < -40 || p.y > h + 60) continue;

      const hovered = this.hover === id || this.gesture?.entity === id;
      const nudged = this.nudge?.entity === id && time < this.nudge.until;
      const text = labels[id][this.locale];
      const sprite = pixelText(text, this.locale === 'zh' ? 12 : 12, hovered ? C.obsidian : C.gold, 'serif');

      const padX = 4;
      const padY = 2;
      const boxW = sprite.width + padX * 2;
      const boxH = sprite.height + padY * 2;
      const idealX = Math.round(p.x - boxW / 2);
      const boxX = mobile ? clamp(idealX, 6, w - boxW - 6) : idealX;
      const boxY = Math.round(p.y + offsetsY[id]);

      rect(hud, boxX, boxY, boxW, boxH, hovered ? C.gold : C.obsidian);
      hud.drawImage(sprite, boxX + padX, boxY + padY);
      this.labelBoxes.push({ id, x: boxX - 3, y: boxY - 3, w: boxW + 6, h: boxH + 6 });

      // Reveal each hardware's unique physical gesture cue on hover or gentle tap-nudge!
      if (hovered || nudged) {
        const hwId = ENTITY_TO_HW[id];
        const hintStr = gestureHints[hwId][this.locale];
        const hintSprite = pixelText(hintStr, this.locale === 'zh' ? 12 : 8, nudged ? C.obsidian : C.gold, 'pixel');
        const hx = Math.round(p.x - hintSprite.width / 2);
        const hy = boxY - hintSprite.height - 6;
        rect(hud, hx - 3, hy - 2, hintSprite.width + 6, hintSprite.height + 4, nudged ? C.gold : C.obsidian);
        hud.drawImage(hintSprite, hx, hy);
      }
    }

    // Live gesture progress gauges
    if (this.gesture) {
      const center = this.project(CENTERS[this.gesture.entity]);
      this.drawGestureGauge(hud, center, this.gesture.progress, this.gesture.type === 'hold_scan');
    } else if (this.vrZoom > 0.05) {
      this.drawGestureGauge(hud, this.project(CENTERS.notes), this.vrZoom, false);
    }

    // Playful tiny 1-bit status tag when user pets/clicks the roaming Unitree Go2
    if (time < this.dog.bubbleUntil || this.hover === 'dog') {
      const dp = this.project({ gx: this.dog.x, gy: this.dog.z });
      const msg = time < this.dog.bubbleUntil
        ? (this.locale === 'en' ? 'GO2: PATROLLING!' : 'Go2 巡逻中!')
        : (this.locale === 'en' ? 'UNITREE GO2' : '宇树 Go2');
      const sp = pixelText(msg, this.locale === 'zh' ? 12 : 8, C.gold, 'pixel');
      const bx = Math.round(dp.x - sp.width / 2);
      const by = Math.round(dp.y - 52);
      rect(hud, bx - 3, by - 2, sp.width + 6, sp.height + 4, C.obsidian);
      hud.drawImage(sp, bx, by);
    }

    // Mini Easter-egg prop hover label & click reaction bubble
    for (const def of LAB_PROPS) {
      const anim = this.propAnim.get(def.id);
      const reacting = anim && time < anim.bubbleUntil;
      const hovering = this.hover === def.id;
      if (!reacting && !hovering) continue;
      const pp = this.project(def.grid);
      if (pp.x < -40 || pp.x > w + 40 || pp.y < -30 || pp.y > h + 40) continue;
      const text = reacting ? def.reaction[this.locale] : def.label[this.locale];
      const sp = pixelText(text, this.locale === 'zh' ? 12 : 8, reacting ? C.obsidian : C.gold, 'pixel');
      const bx = Math.round(pp.x - sp.width / 2);
      const by = Math.round(pp.y - 58);
      rect(hud, bx - 3, by - 2, sp.width + 6, sp.height + 4, reacting ? C.gold : C.obsidian);
      hud.drawImage(sp, bx, by);
    }
  }

  private drawLab(time: number): void {
    const hud = this.hud;
    const w = this.board.width;
    const h = this.board.height;
    hud.clearRect(0, 0, w, h);
    this.labelBoxes = [];

    const mode: ActionMode =
      this.phase === 'ENTITY_ACTIVATING' ? 'activate' : this.phase === 'ENTITY_RETURNING' ? 'return' : 'hold';
    const elapsed = time - this.phaseStart;
    const focus = this.activeEntity ? samplePose(this.activeEntity, mode, elapsed, time, this.reduced).amount : 0;

    const poses = new Map<EntityId, Pose>();
    for (const id of Object.keys(CENTERS) as EntityId[]) {
      if (id === this.activeEntity) {
        poses.set(id, samplePose(id, mode, elapsed, time, this.reduced));
      } else {
        const basePose = samplePose(id, this.hover === id ? 'hover' : 'idle', 0, time, this.reduced);
        // Live real-time 3D preview while user executes each hardware's bespoke physical gesture!
        if (this.gesture?.entity === id) {
          const p = this.gesture.progress;
          if (id === 'about') basePose.scan = p * 0.95;
          if (id === 'publications') { basePose.blade = p * 4; basePose.leds = p * 8; basePose.amount = p * 0.6; }
          if (id === 'projects') {
            basePose.armReach = clamp(p / 0.45);
            basePose.grip = clamp((p - 0.42) / 0.16);
            basePose.lift = clamp((p - 0.55) / 0.45) * 8;
          }
        } else if (id === 'notes' && this.vrZoom > 0.01) {
          basePose.amount = this.vrZoom * 0.9;
        }
        poses.set(id, basePose);
      }
    }

    const greetRemaining = Math.max(0, (this.dog.greetUntil - time) / 520);
    const dogState: RoamingDogState = {
      x: this.dog.x,
      z: this.dog.z,
      yaw: this.dog.yaw,
      trotting: this.dog.mode === 'patrol' && !this.reduced,
      gaitPhase: this.dog.gaitPhase,
      scanning: this.dog.mode === 'scan',
      greetBounce: Math.sin(greetRemaining * Math.PI),
      hovered: this.hover === 'dog',
    };

    const propStates = new Map<LabPropId, PropRenderState>();
    for (const def of LAB_PROPS) {
      const anim = this.propAnim.get(def.id);
      const activeFrac = anim && !this.reduced && time - anim.start < PROP_ANIM_MS
        ? clamp((time - anim.start) / PROP_ANIM_MS)
        : 0;
      propStates.set(def.id, { activeFrac, clickCount: anim?.clicks ?? 0 });
    }

    this.scene3d.renderLab({
      camX: this.camera.x,
      camY: this.camera.y,
      pointer: this.pointer,
      activeEntity: this.activeEntity,
      hover: this.hover,
      focus,
      path: this.path,
      hatchOpen: this.hatchOpen,
      time,
      poses,
      propStates,
      dog: dogState,
      mobile: window.innerWidth <= 700,
    });

    if (!this.activeEntity && focus < 0.05) {
      this.drawLabels(hud, time);
    }
  }

  private tick = (time: number): void => {
    if (this.disposed || document.hidden) return;
    this.update(time);
    if (this.phase.startsWith('ABYSS')) {
      this.hud.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
      const progress = this.phase === 'ABYSS_DESCENDING' ? clamp((time - this.phaseStart) / 700) : 1;
      this.scene3d.renderAbyss(this.reduced ? 0 : time, this.pointer, progress);
    } else {
      this.drawLab(this.reduced ? Math.round(time / 1000) * 1000 : time);
    }
    this.frame = requestAnimationFrame(this.tick);
  };

  destroy(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.scene3d.dispose();
    this.board.removeEventListener('pointerdown', this.pointerDown);
    this.board.removeEventListener('pointermove', this.pointerMove);
    this.board.removeEventListener('pointerup', this.pointerUp);
    this.board.removeEventListener('pointercancel', this.pointerCancel);
    this.board.removeEventListener('pointerleave', this.pointerLeave);
    this.board.removeEventListener('wheel', this.onWheel);
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.visibilityChange);
    this.motion.removeEventListener('change', this.motionChange);
  }
}
