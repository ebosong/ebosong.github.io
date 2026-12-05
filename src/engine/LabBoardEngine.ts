import type { EnginePhase, EntityId, GridPoint, Locale, Point } from '../types/schema';
import { labels } from '../content/i18n';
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
  lerp,
  TILE_H,
  TILE_W,
} from './constants';
import { gridToScreen, hitDiamond, hitHardware } from './isoMath';
import { clearTextCache, pixelText } from './pixelText';
import { findPath } from './pathfinder';
import { line, rect } from './pixels';
import type { SynthAudio } from './audio';
import { Scene3DRenderer } from './Scene3DRenderer';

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
  private down: { x: number; y: number; lastX: number; lastY: number; id: number; lastTime: number } | null = null;
  private hover: EntityId | 'hatch' | null = null;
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
    const fraction = window.innerWidth <= 700 ? 0.24 : 0.24;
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

  private pointerPoint(event: PointerEvent): Point {
    const bounds = this.board.getBoundingClientRect();
    return {
      x: ((event.clientX - bounds.left) * this.board.width) / bounds.width,
      y: ((event.clientY - bounds.top) * this.board.height) / bounds.height,
    };
  }

  private hit(point: Point): EntityId | 'hatch' | null {
    const padding = window.innerWidth <= 700 ? 10 : 4;
    for (const hardware of [...HARDWARE].reverse()) {
      if (this.activeEntity && hardware.entity !== this.activeEntity) continue;
      const base = this.project(hardware.grid);
      if (hardware.id === 'dog' && this.activeEntity === 'projects') {
        base.x += 12;
        base.y += 6;
      }
      if (hitHardware(point, base, padding)) return hardware.entity;
    }
    if (!this.activeEntity && hitDiamond(point, this.project(HATCH), 38 + padding, 20 + padding)) return 'hatch';
    for (const label of this.labelBoxes) {
      if (point.x >= label.x && point.x <= label.x + label.w && point.y >= label.y && point.y <= label.y + label.h) {
        return label.id;
      }
    }
    return null;
  }

  private pointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    void this.audio.unlock();
    this.pointer = this.pointerPoint(event);
    this.down = {
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      id: event.pointerId,
      lastTime: performance.now(),
    };
    this.velocity = { x: 0, y: 0 };
    this.board.setPointerCapture(event.pointerId);
  };

  private pointerMove = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    this.pointer = this.pointerPoint(event);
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
        this.callbacks.entityHovered?.(hovered === 'hatch' ? null : hovered);
        this.path = hovered && hovered !== 'hatch' ? findPath(this.previousGoal, CENTERS[hovered]) : [];
        if (hovered) this.audio.playHover();
      }
    }
    this.board.style.cursor = this.phase === 'BOARD_PANNING' ? 'grabbing' : this.hover ? 'pointer' : 'grab';
  };

  private pointerUp = (event: PointerEvent): void => {
    if (!this.down || this.down.id !== event.pointerId) return;
    const wasDragging = this.phase === 'BOARD_PANNING';
    const distance = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
    if (performance.now() - this.down.lastTime > 90) this.velocity = { x: 0, y: 0 };
    this.down = null;
    if (this.board.hasPointerCapture(event.pointerId)) this.board.releasePointerCapture(event.pointerId);
    if (wasDragging) {
      this.setPhase('BOARD_IDLE');
      return;
    }
    if (distance > DRAG_THRESHOLD) return;
    const hit = this.hit(this.pointerPoint(event));
    if (hit === 'hatch' && this.phase === 'BOARD_IDLE') {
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
    } else if (hit && hit !== 'hatch') {
      if (this.activeEntity === hit) this.returnEntity();
      else if (this.phase === 'BOARD_IDLE') this.activateEntity(hit);
    }
  };

  private pointerCancel = (): void => {
    this.down = null;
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

  private update(time: number): void {
    const dt = this.lastFrame ? Math.min(3, (time - this.lastFrame) / 16.667) : 1;
    this.lastFrame = time;
    if (this.tween) {
      const p = this.tween.duration ? clamp((time - this.tween.start) / this.tween.duration) : 1;
      const t = easeOutCubic(p);
      this.camera = { x: lerp(this.tween.from.x, this.tween.to.x, t), y: lerp(this.tween.from.y, this.tween.to.y, t) };
      if (p >= 1) this.tween = null;
    } else if (this.phase === 'BOARD_IDLE' && !this.down) {
      if (!this.reduced) {
        this.camera.x += this.velocity.x * dt;
        this.camera.y += this.velocity.y * dt;
      }
      const damping = Math.pow(CAMERA_DAMPING, dt);
      this.velocity.x *= damping;
      this.velocity.y *= damping;
      if (Math.hypot(this.velocity.x, this.velocity.y) < 0.08) this.velocity = { x: 0, y: 0 };
      this.camera.x = lerp(this.camera.x, clamp(this.camera.x, -CAMERA_LIMIT.x, CAMERA_LIMIT.x), 1 - Math.pow(0.78, dt));
      this.camera.y = lerp(this.camera.y, clamp(this.camera.y, -CAMERA_LIMIT.y, CAMERA_LIMIT.y), 1 - Math.pow(0.78, dt));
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

  private drawLabels(hud: CanvasRenderingContext2D): void {
    const mobile = window.innerWidth <= 700;
    const w = this.board.width;
    const h = this.board.height;
    // Every label anchors cleanly and tightly right beneath its hardware base (zero ambiguity!).
    const offsetsY: Record<EntityId, number> = {
      about: 15,
      publications: 15,
      projects: 19,
      notes: 15,
      contact: 15,
    };

    for (const id of Object.keys(CENTERS) as EntityId[]) {
      const p = this.project(CENTERS[id]);
      // Skip labels completely offscreen
      if (p.x < -40 || p.x > w + 40 || p.y < -30 || p.y > h + 30) continue;

      const hovered = this.hover === id;
      const text = labels[id][this.locale];
      const sprite = pixelText(text, this.locale === 'zh' ? 12 : 8, hovered ? C.obsidian : C.gold);

      const padX = 4;
      const padY = 2;
      const boxW = sprite.width + padX * 2;
      const boxH = sprite.height + padY * 2;
      const idealX = Math.round(p.x - boxW / 2);
      const boxX = mobile ? clamp(idealX, 6, w - boxW - 6) : idealX;
      const boxY = Math.round(p.y + offsetsY[id]);

      // Refined dapan.es-style tight pill: obsidian + thin antique-gold bottom rule; solid gold invert on hover!
      if (hovered) {
        rect(hud, boxX, boxY, boxW, boxH, C.gold);
      } else {
        rect(hud, boxX, boxY, boxW, boxH, C.obsidian);
        line(hud, boxX, boxY + boxH, boxX + boxW - 1, boxY + boxH, C.dim);
      }
      hud.drawImage(sprite, boxX + padX, boxY + padY);
      this.labelBoxes.push({ id, x: boxX - 3, y: boxY - 3, w: boxW + 6, h: boxH + 6 });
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
        poses.set(id, samplePose(id, this.hover === id ? 'hover' : 'idle', 0, time, this.reduced));
      }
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
      mobile: window.innerWidth <= 700,
    });

    if (!this.activeEntity && focus < 0.05) {
      this.drawLabels(hud);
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
    window.removeEventListener('resize', this.resize);
    document.removeEventListener('visibilitychange', this.visibilityChange);
    this.motion.removeEventListener('change', this.motionChange);
  }
}
