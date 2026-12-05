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
import { clearTextCache } from './pixelText';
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

const HOLD_MS = 650;
const PULL_BLADE_PX = 52;
const LIFT_ARM_PX = 50;
const DOUBLE_CLICK_MS = 400;
const FLAG_TAP_DECAY_MS = 2200;
const PROP_ANIM_MS = 1450;
const DOG_DIVE_MS = 560;
const DOG_EMERGE_MS = 540;
const HATCH_CLOSE_MS = 420;

// Build blocked obstacle grid cells around all 5 hardware pedestals & 16 lab props so iEbo NEVER clips them!
function buildObstacleSet(includeHatch: boolean): Set<string> {
  const blocked = new Set<string>();
  for (const h of HARDWARE) blocked.add(`${h.grid.gx},${h.grid.gy}`);
  for (const p of LAB_PROPS) blocked.add(`${p.grid.gx},${p.grid.gy}`);
  if (includeHatch) blocked.add(`${HATCH.gx},${HATCH.gy}`);
  return blocked;
}

const OBSTACLES_WITH_HATCH = buildObstacleSet(true);
const OBSTACLES_NO_HATCH = buildObstacleSet(false);

const HATCH_FRONT: GridPoint = { gx: HATCH.gx, gy: HATCH.gy + 1 };
const CHARGER_POS = LAB_PROPS.find(p => p.id === 'charger')!.grid;
const CHARGER_ENTRY: GridPoint = { gx: CHARGER_POS.gx, gy: CHARGER_POS.gy + 1 };
const CHARGER_DOCK_X = CHARGER_POS.gx;
const CHARGER_DOCK_Z = CHARGER_POS.gy + 0.54;
const STAIRS_POS = LAB_PROPS.find(p => p.id === 'stairs')!.grid;
const STAIRS_ENTRY: GridPoint = { gx: STAIRS_POS.gx - 1, gy: STAIRS_POS.gy };
const CONSOLE_POS = LAB_PROPS.find(p => p.id === 'console')!.grid;
const CONSOLE_VISIT: GridPoint = { gx: CONSOLE_POS.gx + 1, gy: CONSOLE_POS.gy };
const LOW_BATTERY_THRESHOLD = 22;

interface PropRuntime {
  start: number;
  bubbleUntil: number;
  clicks: number;
  toggled: boolean;
  stage: number;
  progress: number;
  statusText: { en: string; zh: string } | null;
}

export class LabBoardEngine {
  phase: EnginePhase = 'BOARD_IDLE';
  activeEntity: EntityId | null = null;
  private scene3d: Scene3DRenderer;
  private hud: CanvasRenderingContext2D;
  private labelLayer: HTMLElement | null;
  private entityLabelEls = new Map<EntityId, { wrap: HTMLDivElement; title: HTMLDivElement; hint: HTMLDivElement; bar: HTMLDivElement; fill: HTMLElement }>();
  private dogHudEl: { wrap: HTMLDivElement; status: HTMLDivElement; bat: HTMLDivElement; fill: HTMLElement; text: HTMLSpanElement } | null = null;
  private propBubbleEls = new Map<LabPropId, HTMLDivElement>();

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

  private gesture: ActiveGesture | null = null;
  private vrZoom = 0;
  private vrLastWheelTime = 0;
  private vrLastClickTime = 0;
  private flagTaps = 0;
  private flagLastTapTime = 0;
  private nudge: { entity: EntityId; until: number } | null = null;
  private propAnim = new Map<LabPropId, PropRuntime>();

  // Autonomous roaming iEbo quadruped with gentle battery drain, auto-docking charge, stair climbing, tricks & front-only hatch dive/emerge
  private dog = {
    x: 1.1,
    z: 1.0,
    yaw: Math.PI * 0.72,
    path: [] as GridPoint[],
    mode: 'patrol' as
      | 'patrol'
      | 'rest'
      | 'to_charger'
      | 'docking'
      | 'charging'
      | 'to_stairs'
      | 'climbing'
      | 'enter_hatch'
      | 'diving'
      | 'exiting_hatch',
    battery: 82,
    turboUntil: 0,
    spinUntil: 0,
    climbStart: 0,
    climbY: 0,
    restUntil: 0,
    gaitPhase: 0,
    greetUntil: 0,
    bubbleUntil: 0,
    bubbleText: '' as string,
    diveStart: 0,
    diveFromX: 0,
    diveFromZ: 0,
    diveProgress: 0,
  };

  constructor(
    private board: HTMLCanvasElement,
    private hudCanvas: HTMLCanvasElement,
    labelLayer: HTMLElement | null,
    locale: Locale,
    private audio: SynthAudio,
    private callbacks: EngineCallbacks,
  ) {
    const hud = hudCanvas.getContext('2d');
    if (!hud) throw new Error('HUD 2D Canvas is unavailable');
    this.hud = hud;
    this.labelLayer = labelLayer;
    this.locale = locale;

    const w = Math.max(160, Math.floor(window.innerWidth / 2));
    const h = Math.max(160, Math.floor(window.innerHeight / 2));
    this.board.width = this.hudCanvas.width = w;
    this.board.height = this.hudCanvas.height = h;
    this.hud.imageSmoothingEnabled = false;

    this.initDomLabels();
    this.scene3d = new Scene3DRenderer(board, w, h);
    this.pointer = { x: w / 2, y: h / 2 };
    this.pickNextDogPath();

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

  private initDomLabels(): void {
    if (!this.labelLayer) return;
    this.labelLayer.innerHTML = '';
    for (const id of Object.keys(CENTERS) as EntityId[]) {
      const wrap = document.createElement('div');
      wrap.className = 'world-label';
      const title = document.createElement('div');
      title.className = 'world-title';
      const hint = document.createElement('div');
      hint.className = 'world-hint';
      const bar = document.createElement('div');
      bar.className = 'world-progress';
      const fill = document.createElement('i');
      bar.appendChild(fill);
      wrap.append(title, hint, bar);
      this.labelLayer.appendChild(wrap);
      this.entityLabelEls.set(id, { wrap, title, hint, bar, fill });
    }
    const dogWrap = document.createElement('div');
    dogWrap.className = 'dog-hud';
    const dogStatus = document.createElement('div');
    dogStatus.className = 'dog-status';
    const dogBat = document.createElement('div');
    dogBat.className = 'dog-bat';
    const batBar = document.createElement('span');
    batBar.className = 'dog-bat-bar';
    const batFill = document.createElement('i');
    batBar.appendChild(batFill);
    const batText = document.createElement('span');
    dogBat.append(batBar, batText);
    dogWrap.append(dogStatus, dogBat);
    this.labelLayer.appendChild(dogWrap);
    this.dogHudEl = { wrap: dogWrap, status: dogStatus, bat: dogBat, fill: batFill, text: batText };

    for (const def of LAB_PROPS) {
      const el = document.createElement('div');
      el.className = 'world-bubble';
      this.labelLayer.appendChild(el);
      this.propBubbleEls.set(def.id, el);
    }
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
    if (this.phase.startsWith('ABYSS') || this.phase === 'DOG_ENTERING_HATCH') this.exitAbyss();
    if (this.activeEntity === id && this.phase !== 'ENTITY_RETURNING') return;
    if (this.activeEntity) {
      this.pending = id;
      if (this.phase !== 'ENTITY_RETURNING') this.returnEntity(false, true);
      return;
    }
    this.pending = null;
    this.gesture = null;
    this.vrZoom = 0;
    this.flagTaps = 0;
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
    if (this.activeEntity || this.phase.startsWith('ABYSS') || this.phase === 'DOG_ENTERING_HATCH') return;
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
    if (!this.phase.startsWith('ABYSS') && this.phase !== 'DOG_ENTERING_HATCH') return;
    this.callbacks.hatchEntered(false);
    this.audio.playStandbyReturn();
    this.dog.climbY = 0;

    if (this.reduced) {
      this.dog.x = HATCH_FRONT.gx;
      this.dog.z = HATCH_FRONT.gy;
      this.dog.yaw = -Math.PI / 2;
      this.dog.diveProgress = 0;
      this.dog.mode = 'patrol';
      this.dog.bubbleText = '';
      this.hatchOpen = 0;
      this.hatchWasOpen = false;
      this.pickNextDogPath();
      this.setPhase('BOARD_IDLE');
      return;
    }

    // Cinematic return: iEbo leaps UP & OUT the front of the open hatch first, then the lid automatically swings shut!
    this.hatchOpen = 1;
    this.dog.x = HATCH.gx;
    this.dog.z = HATCH.gy;
    this.dog.yaw = -Math.PI / 2; // Face +Z (out the front opening!)
    this.dog.diveProgress = 1;
    this.dog.diveStart = performance.now();
    this.dog.mode = 'exiting_hatch';
    this.dog.bubbleText = this.locale === 'en' ? 'iEbo: BACK TO LAB!' : 'iEbo：跳回实验室啦！';
    this.dog.bubbleUntil = performance.now() + 2600;
    this.setPhase('DOG_EXITING_HATCH');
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
    if (!this.activeEntity && this.phase === 'BOARD_IDLE') {
      const dogBase = this.project({ gx: this.dog.x, gy: this.dog.z });
      if (this.dog.diveProgress < 0.1 && hitDiamond(point, { x: dogBase.x, y: dogBase.y - 16 }, 30 + padding, 26 + padding)) return 'dog';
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

    if (this.phase === 'BOARD_IDLE' && !this.activeEntity) {
      if (target === 'about') {
        this.gesture = { type: 'hold_scan', entity: 'about', start: now, progress: 0, lastTickStep: 0 };
        this.audio.playHover();
      } else if (target === 'publications') {
        this.gesture = { type: 'pull_blade', entity: 'publications', startX: event.clientX, startY: event.clientY, progress: 0, lastTickStep: 0 };
      } else if (target === 'projects') {
        this.gesture = { type: 'lift_arm', entity: 'projects', startX: event.clientX, startY: event.clientY, progress: 0, lastTickStep: 0 };
      }
    }
  };

  private pointerMove = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    this.pointer = this.pointerPoint(event);

    if (this.down && this.gesture && this.phase === 'BOARD_IDLE') {
      const dx = event.clientX - this.down.x;
      const dy = event.clientY - this.down.y;

      if (this.gesture.type === 'hold_scan') {
        if (Math.hypot(dx, dy) > 28) this.gesture = null;
      } else if (this.gesture.type === 'pull_blade') {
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
        this.path = isEntity(hovered) ? findPath(this.previousGoal, CENTERS[hovered], OBSTACLES_WITH_HATCH) : [];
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

    if (activeGesture) {
      if ((activeGesture.type === 'pull_blade' || activeGesture.type === 'lift_arm') && activeGesture.progress >= 0.70) {
        this.activateEntity(activeGesture.entity);
        return;
      }
      this.triggerNudge(activeGesture.entity);
      return;
    }

    if (wasDragging) {
      this.setPhase('BOARD_IDLE');
      return;
    }
    if (distance > DRAG_THRESHOLD) return;

    const hit = this.hit(this.pointerPoint(event));

    if (this.activeEntity && hit === this.activeEntity) {
      this.returnEntity();
      return;
    }

    if (this.phase !== 'BOARD_IDLE') return;

    if (hit === 'dog') {
      const now = performance.now();
      this.dog.greetUntil = now + 520;
      this.dog.bubbleUntil = now + 2100;
      if (this.dog.mode === 'charging') {
        this.dog.bubbleText = this.locale === 'en'
          ? `iEbo: CHARGING ${Math.round(this.dog.battery)}%...`
          : `iEbo：充电中 ${Math.round(this.dog.battery)}%...`;
      } else {
        this.dog.bubbleText = this.locale === 'en'
          ? `iEbo: WOOF! BAT ${Math.round(this.dog.battery)}%`
          : `iEbo：汪！当前电量 ${Math.round(this.dog.battery)}%`;
        this.dog.mode = 'patrol';
        this.dog.climbY = 0;
        this.pickNextDogPath();
      }
      this.audio.playQuadrupedTrot();
      return;
    }

    if (isLabProp(hit)) {
      this.interactLabProp(hit);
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
      } else if (this.reduced) {
        this.setPhase('ABYSS_ACTIVE');
        this.callbacks.hatchEntered(true);
        this.audio.playAbyssEnter();
      } else {
        // Cinematic sequence: iEbo routes AROUND the lid to the open FRONT (+Z) edge, then leaps cleanly down into the shaft!
        this.setPhase('DOG_ENTERING_HATCH');
        this.hover = null;
        this.path = [];
        this.dog.mode = 'enter_hatch';
        this.dog.climbY = 0;
        this.dog.diveProgress = 0;
        this.dog.path = this.planDogPath(HATCH_FRONT, true);
        this.dog.bubbleText = this.locale === 'en' ? 'iEbo: WAIT FOR ME!' : 'iEbo：等我先从前面跳进去！';
        this.dog.bubbleUntil = performance.now() + 4000;
        this.audio.playQuadrupedTrot();
      }
      return;
    }

    if (hit === 'contact') {
      // Contact Waypoint Flag: Rapid 3x Tap to hoist the flag up the telescopic mast (1/3 -> 2/3 -> 3/3)!
      const now = performance.now();
      if (now - this.flagLastTapTime > FLAG_TAP_DECAY_MS) this.flagTaps = 0;
      this.flagTaps += 1;
      this.flagLastTapTime = now;
      if (this.flagTaps >= 3) {
        this.flagTaps = 0;
        this.activateEntity('contact');
      } else {
        this.audio.playWaypointReach();
        this.nudge = { entity: 'contact', until: now + 1400 };
      }
      return;
    }

    if (hit === 'notes') {
      const now = performance.now();
      if (now - this.vrLastClickTime <= DOUBLE_CLICK_MS) {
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

  private planDogPath(goal: GridPoint, avoidHatch: boolean): GridPoint[] {
    const blocked = avoidHatch ? OBSTACLES_WITH_HATCH : OBSTACLES_NO_HATCH;
    const raw = findPath({ gx: Math.round(this.dog.x), gy: Math.round(this.dog.z) }, goal, blocked);
    // Drop starting cell if already very close
    if (raw.length > 1 && Math.hypot(raw[0].gx - this.dog.x, raw[0].gy - this.dog.z) < 0.45) raw.shift();
    return raw.length ? raw : [goal];
  }

  private pickNextDogPath(): void {
    // Pick a collision-free grid waypoint well clear of all 5 hardware stations, 6 lab props, and the hatch
    for (let attempt = 0; attempt < 24; attempt++) {
      const gx = Math.round((Math.random() * 2 - 1) * 5);
      const gy = Math.round((Math.random() * 2 - 1) * 5);
      if (OBSTACLES_WITH_HATCH.has(`${gx},${gy}`)) continue;
      if (Math.hypot(gx - this.dog.x, gy - this.dog.z) < 2.0) continue;
      const route = this.planDogPath({ gx, gy }, true);
      if (route.length) {
        this.dog.path = route;
        return;
      }
    }
    this.dog.path = [{ gx: 1, gy: 1 }];
  }

  private getPropRuntime(id: LabPropId): PropRuntime {
    let rt = this.propAnim.get(id);
    if (!rt) {
      rt = { start: 0, bubbleUntil: 0, clicks: 0, toggled: false, stage: 0, progress: 0, statusText: null };
      this.propAnim.set(id, rt);
    }
    return rt;
  }

  private sendDogToCharger(manual: boolean, now: number): void {
    if (this.dog.mode === 'enter_hatch' || this.dog.mode === 'diving' || this.dog.mode === 'exiting_hatch') return;
    if (this.dog.mode === 'charging') {
      if (manual) {
        this.dog.battery = Math.min(100, this.dog.battery + 15);
        this.dog.bubbleText = this.locale === 'en'
          ? `iEbo: FAST CHARGE! ${Math.round(this.dog.battery)}%`
          : `iEbo：闪充加速！${Math.round(this.dog.battery)}%`;
        this.dog.bubbleUntil = now + 1800;
        this.audio.playWaypointReach();
      }
      return;
    }
    this.dog.climbY = 0;
    this.dog.mode = 'to_charger';
    this.dog.path = this.planDogPath(CHARGER_ENTRY, true);
    this.dog.bubbleText = manual
      ? (this.locale === 'en' ? 'iEbo: HEADING TO DOCK!' : 'iEbo：收到，过来充电！')
      : (this.locale === 'en' ? 'iEbo: LOW BAT! DOCKING' : 'iEbo：电量低！自动回充中');
    this.dog.bubbleUntil = now + 3200;
    if (manual) this.audio.playWaypointReach();
  }

  private interactLabProp(hit: LabPropId): void {
    const now = performance.now();
    const rt = this.getPropRuntime(hit);
    rt.start = now;
    rt.clicks += 1;
    rt.bubbleUntil = now + 2600;

    switch (hit) {
      case 'charger': {
        if (this.dog.mode === 'charging') {
          this.sendDogToCharger(true, now);
          rt.statusText = {
            en: `FAST CHARGE +15% · ${Math.round(this.dog.battery)}%`,
            zh: `闪充 +15% · ${Math.round(this.dog.battery)}%`,
          };
        } else {
          this.sendDogToCharger(true, now);
          rt.statusText = { en: 'SUMMONING iEbo TO DOCK...', zh: '已召唤 iEbo 前来充电...' };
        }
        break;
      }
      case 'drone': {
        rt.toggled = !rt.toggled;
        rt.statusText = rt.toggled
          ? { en: 'DRONE: ESCORTING iEbo!', zh: '无人机：空中伴飞追踪 iEbo!' }
          : { en: 'DRONE: RETURNING TO H-PAD', zh: '无人机：自动返航降落' };
        this.audio.playSensorScan();
        break;
      }
      case 'coffee': {
        this.dog.battery = Math.min(100, this.dog.battery + 15);
        this.dog.turboUntil = now + 11000;
        this.dog.greetUntil = now + 520;
        this.dog.bubbleText = this.locale === 'en' ? 'iEbo: CAFFEINE HYPER ZOOM!! ⚡' : 'iEbo：浓缩咖啡狂飙加速!! ⚡';
        this.dog.bubbleUntil = now + 2800;
        rt.statusText = {
          en: `ESPRESSO #${rt.clicks} · iEbo ZOOM ⚡`,
          zh: `第 ${rt.clicks} 杯浓缩 · iEbo 加速 ⚡`,
        };
        this.audio.playVrBoot();
        break;
      }
      case 'cones': {
        rt.stage = (rt.stage + 1) % 3;
        const names = [
          { en: 'LASER GATE: TRIANGLE', zh: '激光阵型：三角避障' },
          { en: 'LASER GATE: CORRIDOR', zh: '激光阵型：激光窄道' },
          { en: 'LASER GATE: SLALOM', zh: '激光阵型：极速绕桩' },
        ];
        rt.statusText = names[rt.stage];
        this.audio.playHover();
        break;
      }
      case 'shelf': {
        // Rock-Paper-Scissors mini-game (guaranteed fresh throw each click!)
        const nextThrow = (rt.stage + 1 + Math.floor(Math.random() * 2)) % 3;
        rt.stage = nextThrow;
        const rps = [
          { en: 'HAND THROWS: ROCK ✊', zh: '灵巧手出招：石头 ✊' },
          { en: 'HAND THROWS: PAPER ✋', zh: '灵巧手出招：布 ✋' },
          { en: 'HAND THROWS: SCISSORS ✌', zh: '灵巧手出招：剪刀 ✌' },
        ];
        rt.statusText = rps[rt.stage];
        this.audio.playWaypointReach();
        break;
      }
      case 'whiteboard': {
        rt.stage = (rt.stage + 1) % 4;
        const formulas = [
          { en: 'HOLO VLA: π(a | obs, lang)', zh: '全息 VLA: π(a | o, l)' },
          { en: 'HOLO NAV: f(n) = g(n) + h(n)', zh: '全息 A*: f = g + h' },
          { en: 'HOLO RL: SIM2REAL DR + PPO', zh: '全息 RL: Sim2Real PPO' },
          { en: 'HOLO 3D SCENE GRAPH SLAM', zh: '全息 3D 场景图建图' },
        ];
        rt.statusText = formulas[rt.stage];
        this.audio.playSensorScan();
        break;
      }
      case 'mocap': {
        rt.toggled = !rt.toggled;
        rt.statusText = rt.toggled
          ? { en: 'VICON 240Hz: LASER LOCKED iEbo', zh: 'Vicon 动捕：激光锁定 iEbo' }
          : { en: 'VICON: LASER STANDBY', zh: 'Vicon 动捕：激光待机' };
        this.audio.playSensorScan();
        break;
      }
      case 'console': {
        rt.stage = (rt.stage + 1) % 3;
        rt.toggled = rt.stage > 0;
        if (rt.stage === 1) {
          this.dog.spinUntil = now + 1350;
          this.dog.bubbleText = this.locale === 'en' ? 'iEbo: 360° SPIN DANCE!' : 'iEbo：360° 原地转圈圈！';
          this.dog.bubbleUntil = now + 2400;
          rt.statusText = { en: 'CMD: iEbo 360° SPIN DANCE!', zh: '指令：iEbo 360° 旋转表演!' };
        } else if (rt.stage === 2) {
          if (this.dog.mode !== 'charging' && this.dog.mode !== 'to_charger' && this.dog.mode !== 'enter_hatch' && this.dog.mode !== 'diving') {
            this.dog.climbY = 0;
            this.dog.mode = 'patrol';
            this.dog.path = this.planDogPath(CONSOLE_VISIT, true);
            this.dog.bubbleText = this.locale === 'en' ? 'iEbo: REPORTING FOR TELEOP!' : 'iEbo：前来遥操台报到！';
            this.dog.bubbleUntil = now + 2600;
          }
          rt.statusText = { en: 'TELEOP: 60Hz REC · CALL iEbo', zh: '遥操：60Hz 录制 · 召唤 iEbo' };
        } else {
          rt.statusText = { en: 'TELEOP: STANDBY MONITOR', zh: '遥操台：待机监控' };
        }
        this.audio.playVrBoot();
        break;
      }
      case 'cubebin': {
        rt.stage = (rt.stage + 1) % 4;
        const states = [
          { en: 'BENCHMARK RESET (0/4)', zh: '方块评测复位 (0/4)' },
          { en: 'VLA STACKED: 2-TIER!', zh: 'VLA 堆叠：二层金字塔!' },
          { en: 'VLA TOWER: 3-HIGH!!', zh: 'VLA 堆叠：三层高塔!!' },
          { en: 'ANTI-GRAVITY CUBE VORTEX!!', zh: '反重力方块悬浮漩涡!!' },
        ];
        rt.statusText = states[rt.stage];
        this.audio.playWaypointReach();
        break;
      }
      case 'rover': {
        rt.toggled = !rt.toggled;
        rt.statusText = rt.toggled
          ? { en: 'SLAM ROVER: DROPPING MAP TRAIL', zh: 'SLAM 小车：巡航铺设建图轨迹' }
          : { en: 'SLAM ROVER: 128 LANDMARKS OK!', zh: 'SLAM 小车：128 路标已保存!' };
        this.audio.playQuadrupedTrot();
        break;
      }
      case 'nas': {
        rt.toggled = !rt.toggled;
        rt.statusText = rt.toggled
          ? { en: 'OXE 10TB: STREAMING 1.2M EPS', zh: 'OXE 10TB：喷涌传输 120 万轨迹' }
          : { en: 'OXE 10TB: CHECKSUM VERIFIED', zh: 'OXE 10TB：数据校验通过' };
        this.audio.playHover();
        break;
      }
      case 'plant': {
        rt.stage = (rt.stage + 1) % 4;
        const growth = [
          { en: 'BONSAI PRUNED', zh: '盆栽已修剪复位' },
          { en: 'WATERED! GROWING TALLER...', zh: '浇水成功，茁壮成长中...' },
          { en: 'GOLDEN FLOWER BLOOM! ✨', zh: '金色花朵盛开！✨' },
          { en: 'MAX BLOOM + BUTTERFLIES!!', zh: '繁花盛开 + 金色蝴蝶环绕!!' },
        ];
        rt.statusText = growth[rt.stage];
        this.audio.playWaypointReach();
        break;
      }
      case 'printer': {
        if (rt.progress >= 0.99) {
          rt.progress = 0;
          rt.toggled = true;
          rt.statusText = { en: 'PRINTING NEW MINI iEbo 0%', zh: '开始打印新迷你 iEbo 0%' };
        } else {
          rt.toggled = !rt.toggled;
          rt.statusText = rt.toggled
            ? { en: `PRINTING MINI iEbo ${Math.round(rt.progress * 100)}%`, zh: `正在打印迷你 iEbo ${Math.round(rt.progress * 100)}%` }
            : { en: `PRINT PAUSED (${Math.round(rt.progress * 100)}%)`, zh: `打印已暂停 (${Math.round(rt.progress * 100)}%)` };
        }
        this.audio.playHover();
        break;
      }
      case 'calboard': {
        rt.stage = (rt.stage + 1) % 3;
        const modes = [
          { en: 'SNAP! CHECKERBOARD · 0.14px', zh: '闪光抓拍！棋盘格 · 0.14px' },
          { en: 'SNAP! APRILTAG 36h11 LOCK', zh: '闪光抓拍！AprilTag 锁定' },
          { en: 'SNAP! INTRINSICS CALIBRATED', zh: '闪光抓拍！内参标定通过' },
        ];
        rt.statusText = modes[rt.stage];
        this.audio.playSensorScan();
        break;
      }
      case 'stairs': {
        rt.toggled = !rt.toggled;
        if (rt.toggled && this.dog.mode !== 'enter_hatch' && this.dog.mode !== 'diving' && this.dog.mode !== 'exiting_hatch') {
          this.dog.climbY = 0;
          this.dog.mode = 'to_stairs';
          this.dog.path = this.planDogPath(STAIRS_ENTRY, true);
          this.dog.bubbleText = this.locale === 'en' ? 'iEbo: CHALLENGE ACCEPTED!' : 'iEbo：我去爬越障楼梯台！';
          this.dog.bubbleUntil = now + 3200;
          rt.statusText = { en: 'CALLING iEbo FOR STAIR CLIMB!', zh: '已召唤 iEbo 前来挑战登顶!' };
        } else {
          rt.statusText = { en: '3-STEP TERRAIN MAP READY', zh: '三级台阶高程图就绪' };
        }
        this.audio.playWaypointReach();
        break;
      }
      case 'turntable': {
        rt.toggled = !rt.toggled;
        rt.statusText = rt.toggled
          ? { en: '360° 3D POINT CLOUD ACTIVE', zh: '360° 3D 激光点云生成中' }
          : { en: 'LIDAR EXTRINSICS LOCKED', zh: '激光雷达外参已锁定' };
        this.audio.playSensorScan();
        break;
      }
    }
  }

  private updateRoamingDog(time: number, dtSec: number): void {
    if (this.reduced && this.phase !== 'DOG_ENTERING_HATCH' && this.phase !== 'DOG_EXITING_HATCH') return;

    // 1. Diving from FRONT (+Z) cleanly into the open hatch shaft!
    if (this.dog.mode === 'diving') {
      this.dog.diveProgress = clamp((time - this.dog.diveStart) / DOG_DIVE_MS);
      // Face -Z (into the open front mouth of the hatch!)
      let diff = Math.PI / 2 - this.dog.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.dog.yaw += diff * Math.min(1, dtSec * 14);
      // Leap horizontally from HATCH_FRONT into HATCH center during first 55%, then plunge straight down!
      const hopFrac = clamp(this.dog.diveProgress / 0.55);
      this.dog.x = lerp(this.dog.diveFromX, HATCH.gx, hopFrac);
      this.dog.z = lerp(this.dog.diveFromZ, HATCH.gy, hopFrac);

      if (this.dog.diveProgress >= 1) {
        this.dog.mode = 'rest';
        this.dog.restUntil = Infinity;
        this.setPhase('ABYSS_DESCENDING');
        this.callbacks.hatchEntered(true);
        this.audio.playAbyssEnter();
      }
      return;
    }

    // 1B. Exiting the hatch: leap UP & OUT the front (+Z) first, THEN trigger automatic hatch lid close!
    if (this.dog.mode === 'exiting_hatch') {
      const p = clamp((time - this.dog.diveStart) / DOG_EMERGE_MS);
      this.dog.diveProgress = 1 - p;
      this.dog.yaw = -Math.PI / 2; // Face +Z (out the front!)
      const leapOutFrac = clamp((p - 0.35) / 0.65);
      this.dog.x = lerp(HATCH.gx, HATCH_FRONT.gx, leapOutFrac);
      this.dog.z = lerp(HATCH.gy, HATCH_FRONT.gy, leapOutFrac);
      if (p >= 1) {
        this.dog.diveProgress = 0;
        this.dog.x = HATCH_FRONT.gx;
        this.dog.z = HATCH_FRONT.gy;
        this.dog.mode = 'patrol';
        this.dog.greetUntil = time + 480;
        // Step cleanly forward-right away from the hatch mouth so iEbo never blocks the lid while it closes!
        this.dog.path = [{ gx: HATCH_FRONT.gx + 1, gy: HATCH_FRONT.gy + 1 }, { gx: 0, gy: 3 }];
        this.setPhase('HATCH_CLOSING');
        this.audio.playHatchOpen();
      }
      return;
    }

    // 1C. Climbing & striking hero pose atop the 3-step locomotion test stairs!
    if (this.dog.mode === 'climbing') {
      const p = clamp((time - this.dog.climbStart) / 3600);
      if (p < 0.28) {
        const up = p / 0.28;
        this.dog.x = lerp(STAIRS_ENTRY.gx, STAIRS_POS.gx + 0.24, up);
        this.dog.z = lerp(STAIRS_ENTRY.gy, STAIRS_POS.gy, up);
        this.dog.climbY = lerp(0, 0.42, up);
        this.dog.yaw = 0;
        this.dog.gaitPhase += dtSec * 18;
      } else if (p < 0.75) {
        this.dog.x = STAIRS_POS.gx + 0.24;
        this.dog.z = STAIRS_POS.gy;
        this.dog.climbY = 0.42;
        this.dog.yaw = Math.sin(time * 0.004) * 0.4 - Math.PI * 0.75;
        this.dog.bubbleText = this.locale === 'en' ? 'iEbo: KING OF STAIRS! ★' : 'iEbo：成功登顶越障台！★';
        this.dog.bubbleUntil = time + 600;
      } else {
        const down = (p - 0.75) / 0.25;
        this.dog.x = lerp(STAIRS_POS.gx + 0.24, STAIRS_ENTRY.gx, down);
        this.dog.z = lerp(STAIRS_POS.gy, STAIRS_ENTRY.gy, down);
        this.dog.climbY = lerp(0.42, 0, down);
        this.dog.yaw = Math.PI;
        this.dog.gaitPhase += dtSec * 16;
      }
      if (p >= 1) {
        this.dog.climbY = 0;
        this.dog.mode = 'patrol';
        this.pickNextDogPath();
      }
      return;
    }

    // 1D. Spinning 360° trick dance commanded from Teleop Console!
    if (time < this.dog.spinUntil && this.dog.mode !== 'charging' && this.dog.mode !== 'enter_hatch') {
      this.dog.yaw += dtSec * 11.5;
      return;
    }

    // 2. Charging crouched in front of the wireless dock! (Relaxed 4.5%/sec recharge)
    if (this.dog.mode === 'charging') {
      this.dog.x = lerp(this.dog.x, CHARGER_DOCK_X, Math.min(1, dtSec * 8));
      this.dog.z = lerp(this.dog.z, CHARGER_DOCK_Z, Math.min(1, dtSec * 8));
      let diff = Math.PI / 2 - this.dog.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.dog.yaw += diff * Math.min(1, dtSec * 8);

      this.dog.battery = Math.min(100, this.dog.battery + dtSec * 4.5);
      if (this.dog.battery >= 100) {
        this.dog.battery = 100;
        this.dog.mode = 'patrol';
        this.dog.greetUntil = time + 520;
        this.dog.bubbleText = this.locale === 'en' ? 'iEbo: ⚡ 100% FULL! PATROLLING' : 'iEbo：⚡ 充满电！继续巡逻';
        this.dog.bubbleUntil = time + 2600;
        this.pickNextDogPath();
        this.audio.playWaypointReach();
      }
      return;
    }

    // 3. Final smooth dock-in glide from CHARGER_ENTRY onto the pad front!
    if (this.dog.mode === 'docking') {
      const dx = CHARGER_DOCK_X - this.dog.x;
      const dz = CHARGER_DOCK_Z - this.dog.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) {
        this.dog.x = CHARGER_DOCK_X;
        this.dog.z = CHARGER_DOCK_Z;
        this.dog.mode = 'charging';
        this.dog.bubbleText = this.locale === 'en' ? 'iEbo: ⚡ DOCKED · CHARGING' : 'iEbo：⚡ 已就位 · 充电中';
        this.dog.bubbleUntil = time + 2000;
        this.audio.playWaypointReach();
        return;
      }
      const desiredYaw = Math.atan2(-dz, dx);
      let diff = desiredYaw - this.dog.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.dog.yaw += diff * Math.min(1, dtSec * 10);
      const step = Math.min(dist, 1.3 * dtSec);
      this.dog.x += (dx / dist) * step;
      this.dog.z += (dz / dist) * step;
      this.dog.gaitPhase += dtSec * 13;
      return;
    }

    // 4. Automatic low-battery return to charger!
    if ((this.dog.mode === 'patrol' || this.dog.mode === 'rest') && this.dog.battery <= LOW_BATTERY_THRESHOLD) {
      this.sendDogToCharger(false, time);
    }

    if (this.dog.mode === 'rest') {
      this.dog.battery = Math.max(5, this.dog.battery - dtSec * 0.06);
      if (time >= this.dog.restUntil) {
        this.dog.mode = 'patrol';
        this.pickNextDogPath();
      }
      return;
    }

    if (!this.dog.path.length) {
      if (this.dog.mode === 'enter_hatch') {
        this.dog.mode = 'diving';
        this.dog.diveStart = time;
        this.dog.diveFromX = this.dog.x;
        this.dog.diveFromZ = this.dog.z;
        this.audio.playHatchOpen();
        return;
      }
      if (this.dog.mode === 'to_charger') {
        this.dog.mode = 'docking';
        return;
      }
      if (this.dog.mode === 'to_stairs') {
        this.dog.mode = 'climbing';
        this.dog.climbStart = time;
        this.audio.playWaypointReach();
        return;
      }
      this.dog.mode = 'rest';
      this.dog.restUntil = time + 1500 + Math.random() * 1300;
      return;
    }

    const wp = this.dog.path[0];
    const dx = wp.gx - this.dog.x;
    const dz = wp.gy - this.dog.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.14) {
      this.dog.path.shift();
      if (!this.dog.path.length) {
        if (this.dog.mode === 'enter_hatch') {
          this.dog.mode = 'diving';
          this.dog.diveStart = time;
          this.dog.diveFromX = this.dog.x;
          this.dog.diveFromZ = this.dog.z;
          this.audio.playHatchOpen();
        } else if (this.dog.mode === 'to_charger') {
          this.dog.mode = 'docking';
        } else if (this.dog.mode === 'to_stairs') {
          this.dog.mode = 'climbing';
          this.dog.climbStart = time;
          this.audio.playWaypointReach();
        } else {
          this.dog.mode = 'rest';
          this.dog.restUntil = time + 1500 + Math.random() * 1300;
        }
      }
      return;
    }

    const sprinting = this.dog.mode === 'enter_hatch';
    const goingCharge = this.dog.mode === 'to_charger';
    const goingStairs = this.dog.mode === 'to_stairs';
    const turbo = time < this.dog.turboUntil;
    const desiredYaw = Math.atan2(-dz, dx);
    let diff = desiredYaw - this.dog.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.dog.yaw += diff * Math.min(1, dtSec * (sprinting ? 10 : 6.5));

    const speed = sprinting ? 3.2 : goingCharge || goingStairs ? 1.85 : turbo ? 1.75 : 0.96;
    const step = Math.min(dist, speed * dtSec);
    let nx = this.dog.x + (dx / dist) * step;
    let nz = this.dog.z + (dz / dist) * step;

    // Gentle, realistic battery drain while trotting!
    if (!sprinting && !goingCharge) {
      this.dog.battery = Math.max(5, this.dog.battery - dtSec * (turbo ? 0.95 : 0.65));
    } else if (goingCharge) {
      this.dog.battery = Math.max(5, this.dog.battery - dtSec * 0.25);
    }

    // Hard safety clearance: ensure iEbo NEVER steps onto any hardware pedestal, lab prop, or hatch lid!
    for (const h of HARDWARE) {
      const ox = nx - h.grid.gx, oz = nz - h.grid.gy;
      const d = Math.hypot(ox, oz);
      if (d < 0.85 && d > 0.001) { nx = h.grid.gx + (ox / d) * 0.85; nz = h.grid.gy + (oz / d) * 0.85; }
    }
    for (const p of LAB_PROPS) {
      if ((p.id === 'charger' && goingCharge) || (p.id === 'stairs' && goingStairs)) continue;
      const ox = nx - p.grid.gx, oz = nz - p.grid.gy;
      const d = Math.hypot(ox, oz);
      if (d < 0.75 && d > 0.001) { nx = p.grid.gx + (ox / d) * 0.75; nz = p.grid.gy + (oz / d) * 0.75; }
    }
    // Keep clear of the hatch lid while routing to HATCH_FRONT!
    const hx = nx - HATCH.gx, hz = nz - HATCH.gy;
    const hd = Math.hypot(hx, hz);
    if (hd < 0.78 && hd > 0.001) { nx = HATCH.gx + (hx / hd) * 0.78; nz = HATCH.gy + (hz / hd) * 0.78; }

    this.dog.x = nx;
    this.dog.z = nz;
    this.dog.gaitPhase += dtSec * (sprinting ? 22 : turbo ? 19 : goingCharge ? 16 : 12.5);
  }

  private update(time: number): void {
    const dtFrames = this.lastFrame ? Math.min(3, (time - this.lastFrame) / 16.667) : 1;
    const dtSec = dtFrames * (1 / 60);
    this.lastFrame = time;

    this.updateRoamingDog(time, dtSec);

    // Advance continuous 3D printer progress while toggled ON
    const printer = this.propAnim.get('printer');
    if (printer?.toggled && printer.progress < 1) {
      printer.progress = Math.min(1, printer.progress + dtSec * 0.11);
      if (printer.progress >= 1) {
        printer.toggled = false;
        printer.bubbleUntil = time + 2600;
        printer.statusText = { en: '3D PRINT COMPLETE 100%!', zh: '3D 打印完成 100%!' };
        this.audio.playWaypointReach();
      }
    }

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

    if (this.vrZoom > 0 && time - this.vrLastWheelTime > 1400) {
      this.vrZoom = Math.max(0, this.vrZoom - dtSec * 0.8);
    }
    if (this.flagTaps > 0 && time - this.flagLastTapTime > FLAG_TAP_DECAY_MS) {
      this.flagTaps = 0;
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
    if (this.phase === 'HATCH_CLOSING') {
      this.hatchOpen = 1 - easeOutCubic(elapsed / HATCH_CLOSE_MS);
      if (elapsed >= HATCH_CLOSE_MS) {
        this.hatchOpen = 0;
        this.hatchWasOpen = false;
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

  private syncDomLabels(time: number, visible: boolean): void {
    const bounds = this.board.getBoundingClientRect();
    const scaleX = bounds.width / Math.max(1, this.board.width);
    const scaleY = bounds.height / Math.max(1, this.board.height);
    const w = this.board.width;
    const h = this.board.height;

    const offsetsY: Record<EntityId, number> = {
      about: -92,
      publications: -96,
      projects: -92,
      notes: -62,
      contact: -98,
    };

    for (const id of Object.keys(CENTERS) as EntityId[]) {
      const entry = this.entityLabelEls.get(id);
      if (!entry) continue;
      const p = this.project(CENTERS[id]);
      const inView = visible && p.x > -45 && p.x < w + 45 && p.y > -35 && p.y < h + 55;
      if (!inView) {
        entry.wrap.style.display = 'none';
        continue;
      }

      const hovered = this.hover === id || this.gesture?.entity === id;
      const nudged = this.nudge?.entity === id && time < this.nudge.until;
      const titleText = labels[id][this.locale];
      if (entry.title.textContent !== titleText) entry.title.textContent = titleText;

      // Compute live gesture progress (0..1) for this entity
      let liveProgress = 0;
      if (this.gesture?.entity === id) liveProgress = this.gesture.progress;
      else if (id === 'notes' && this.vrZoom > 0.02) liveProgress = this.vrZoom;
      else if (id === 'contact' && this.flagTaps > 0) liveProgress = this.flagTaps / 3;

      const hwId = ENTITY_TO_HW[id];
      let hintText = gestureHints[hwId][this.locale];
      if (id === 'contact' && this.flagTaps > 0) {
        hintText = this.locale === 'en' ? `HOIST ${this.flagTaps}/3 — TAP AGAIN` : `升旗 ${this.flagTaps}/3 · 继续点击`;
      } else if (liveProgress > 0.02) {
        const pct = Math.round(liveProgress * 100);
        hintText = `${gestureHints[hwId][this.locale]} ${pct}%`;
      }
      if (entry.hint.textContent !== hintText) entry.hint.textContent = hintText;
      entry.hint.className = `world-hint${nudged || liveProgress > 0.02 ? ' nudged' : ''}`;

      entry.bar.className = `world-progress${liveProgress > 0.02 ? ' active' : ''}`;
      if (liveProgress > 0.02) entry.fill.style.width = `${Math.round(liveProgress * 100)}%`;

      entry.wrap.className = `world-label${hovered ? ' hovered' : ''}`;
      entry.wrap.style.display = 'flex';

      const cssX = Math.round(p.x * scaleX);
      const cssY = Math.round((p.y + offsetsY[id]) * scaleY);
      entry.wrap.style.transform = `translate3d(${cssX}px, ${cssY}px, 0) translate(-50%, -100%)`;

      const boxW = Math.max(60, titleText.length * (this.locale === 'zh' ? 12 : 9) + 16);
      this.labelBoxes.push({ id, x: p.x - boxW / 2, y: p.y + offsetsY[id] - 28, w: boxW, h: 32 });
    }

    // Always-visible sleek Go2 pixel battery HUD + contextual status bubble (crisp native-DPR DOM)
    if (this.dogHudEl) {
      const dp = this.project({ gx: this.dog.x, gy: this.dog.z });
      const dogVisible = visible && this.dog.diveProgress < 0.85 && dp.x > -45 && dp.x < w + 45 && dp.y > -35 && dp.y < h + 55;
      if (dogVisible) {
        const pct = Math.round(this.dog.battery);
        const charging = this.dog.mode === 'charging';
        const low = pct <= 25 && !charging;
        this.dogHudEl.bat.className = `dog-bat${charging ? ' charging' : low ? ' low' : ''}`;
        this.dogHudEl.fill.style.width = `${pct}%`;
        const batLabel = charging ? `⚡${pct}%` : `${pct}%`;
        if (this.dogHudEl.text.textContent !== batLabel) this.dogHudEl.text.textContent = batLabel;

        const showStatus =
          charging ||
          this.dog.mode === 'to_charger' ||
          this.dog.mode === 'docking' ||
          this.dog.mode === 'climbing' ||
          time < this.dog.bubbleUntil ||
          this.hover === 'dog' ||
          this.phase === 'DOG_ENTERING_HATCH' ||
          this.phase === 'DOG_EXITING_HATCH';

        if (showStatus) {
          let msg = this.dog.bubbleText;
          if (charging) {
            msg = this.locale === 'en' ? `iEbo ⚡ CHARGING ${pct}%` : `iEbo ⚡ 充电中 ${pct}%`;
          } else if (this.dog.mode === 'to_charger' || this.dog.mode === 'docking') {
            msg = this.dog.bubbleText || (this.locale === 'en' ? 'iEbo: HEADING TO DOCK...' : 'iEbo：正在前往充电桩...');
          } else if (time >= this.dog.bubbleUntil && this.phase !== 'DOG_ENTERING_HATCH' && this.phase !== 'DOG_EXITING_HATCH') {
            msg = this.locale === 'en' ? `iEbo · ${pct}%` : `iEbo · ${pct}%`;
          } else if (!msg) {
            msg = this.locale === 'en' ? 'iEbo: PATROLLING!' : 'iEbo 巡逻中!';
          }
          if (this.dogHudEl.status.textContent !== msg) this.dogHudEl.status.textContent = msg;
          const activeStatus =
            charging ||
            this.phase === 'DOG_ENTERING_HATCH' ||
            this.phase === 'DOG_EXITING_HATCH' ||
            time < this.dog.bubbleUntil;
          this.dogHudEl.status.className = `dog-status show${activeStatus ? ' active' : ''}`;
        } else {
          this.dogHudEl.status.className = 'dog-status';
        }

        this.dogHudEl.wrap.style.display = 'flex';
        this.dogHudEl.wrap.style.transform = `translate3d(${Math.round(dp.x * scaleX)}px, ${Math.round((dp.y - 58 - this.dog.climbY * 28) * scaleY)}px, 0) translate(-50%, -100%)`;
      } else {
        this.dogHudEl.wrap.style.display = 'none';
      }
    }

    // Lab Easter-egg prop bubbles (crisp native-DPR DOM with live stateful readouts!)
    for (const def of LAB_PROPS) {
      const el = this.propBubbleEls.get(def.id);
      if (!el) continue;
      const anim = this.propAnim.get(def.id);
      const reacting = visible && !!anim && time < anim.bubbleUntil;
      const hovering = visible && this.hover === def.id;
      if (!reacting && !hovering) {
        el.style.display = 'none';
        continue;
      }
      const pp = this.project(def.grid);
      let msg: string;
      if (def.id === 'mocap' && anim?.toggled) {
        msg = this.locale === 'en'
          ? `VICON LOCK: iEbo (${this.dog.x.toFixed(1)}, ${this.dog.z.toFixed(1)})`
          : `动捕锁定 iEbo (${this.dog.x.toFixed(1)}, ${this.dog.z.toFixed(1)})`;
      } else if (def.id === 'printer' && anim?.toggled) {
        msg = this.locale === 'en'
          ? `PRINTING MINI iEbo: ${Math.round(anim.progress * 100)}%`
          : `打印迷你 iEbo: ${Math.round(anim.progress * 100)}%`;
      } else if (def.id === 'charger' && this.dog.mode === 'charging') {
        msg = this.locale === 'en'
          ? `DOCK CHARGING iEbo · ${Math.round(this.dog.battery)}%`
          : `正在为 iEbo 充电 · ${Math.round(this.dog.battery)}%`;
      } else if (reacting && anim?.statusText) {
        msg = anim.statusText[this.locale];
      } else {
        msg = reacting ? def.reaction[this.locale] : def.label[this.locale];
      }
      if (el.textContent !== msg) el.textContent = msg;
      el.className = `world-bubble${reacting ? ' active' : ''}`;
      el.style.display = 'block';
      el.style.transform = `translate3d(${Math.round(pp.x * scaleX)}px, ${Math.round((pp.y - 56) * scaleY)}px, 0) translate(-50%, -100%)`;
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
        } else if (id === 'contact' && this.flagTaps > 0) {
          basePose.amount = (this.flagTaps / 3) * 0.9;
        }
        poses.set(id, basePose);
      }
    }

    const greetRemaining = Math.max(0, (this.dog.greetUntil - time) / 520);
    const dogState: RoamingDogState = {
      x: this.dog.x,
      z: this.dog.z,
      yaw: this.dog.yaw,
      trotting:
        (this.dog.mode === 'patrol' ||
          this.dog.mode === 'to_charger' ||
          this.dog.mode === 'docking' ||
          this.dog.mode === 'to_stairs' ||
          this.dog.mode === 'enter_hatch') &&
        !this.reduced,
      gaitPhase: this.dog.gaitPhase,
      resting: this.dog.mode === 'rest',
      charging: this.dog.mode === 'charging',
      battery: this.dog.battery,
      turbo: time < this.dog.turboUntil,
      climbY: this.dog.climbY,
      spinning: time < this.dog.spinUntil && this.dog.mode !== 'charging',
      greetBounce: Math.sin(greetRemaining * Math.PI),
      diveProgress: this.dog.diveProgress,
      hovered: this.hover === 'dog',
    };

    const propStates = new Map<LabPropId, PropRenderState>();
    for (const def of LAB_PROPS) {
      const anim = this.propAnim.get(def.id);
      const activeFrac = anim && !this.reduced && time - anim.start < PROP_ANIM_MS
        ? clamp((time - anim.start) / PROP_ANIM_MS)
        : 0;
      propStates.set(def.id, {
        activeFrac,
        clickCount: anim?.clicks ?? 0,
        toggled: anim?.toggled ?? false,
        stage: anim?.stage ?? 0,
        progress: anim?.progress ?? 0,
      });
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

    const showLabels = !this.activeEntity && focus < 0.05;
    this.syncDomLabels(time, showLabels);

    if (showLabels) {
      if (this.gesture) {
        const center = this.project(CENTERS[this.gesture.entity]);
        this.drawGestureGauge(hud, center, this.gesture.progress, this.gesture.type === 'hold_scan');
      } else if (this.vrZoom > 0.05) {
        this.drawGestureGauge(hud, this.project(CENTERS.notes), this.vrZoom, false);
      } else if (this.flagTaps > 0) {
        this.drawGestureGauge(hud, this.project(CENTERS.contact), this.flagTaps / 3, false);
      }
    }
  }

  private tick = (time: number): void => {
    if (this.disposed || document.hidden) return;
    this.update(time);
    if (this.phase.startsWith('ABYSS')) {
      this.hud.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
      this.syncDomLabels(time, false);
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
    if (this.labelLayer) this.labelLayer.innerHTML = '';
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
