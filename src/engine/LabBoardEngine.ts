import type { EnginePhase, EntityId, GridPoint, Locale, Point } from '../types/schema';
import { labels, ui } from '../content/i18n';
import { ACTIVATE_MS, RETURN_MS, samplePose } from './entityActions';
import type { ActionMode } from './entityActions';
import { CAMERA_DAMPING, CAMERA_LIMIT, CENTERS, clamp, COLORS as C, DRAG_THRESHOLD, easeOutCubic, HARDWARE, HATCH, lerp } from './constants';
import { BAYER_4X4, ditherPattern, Vignette } from './dither';
import { gridToScreen, hitDiamond, hitHardware } from './isoMath';
import { clearTextCache, drawText, pixelText } from './pixelText';
import { findPath } from './pathfinder';
import { diamond, line, rect } from './pixels';
import { drawHardware, drawHatch } from './sprites';
import type { SynthAudio } from './audio';
import { SimAbyssRenderer } from './simAbyss';

export interface EngineCallbacks {
  entityHovered?: (id: EntityId | null) => void;
  entityActivated: (id: EntityId) => void;
  entityReady: (id: EntityId) => void;
  entityReturning: () => void;
  entityReturned: () => void;
  firstPanCompleted: () => void;
  hatchEntered: (entered: boolean) => void;
}
interface CameraTween { from: Point; to: Point; start: number; duration: number }
interface LabelBox { id: EntityId; x: number; y: number; w: number; h: number }

export class LabBoardEngine {
  phase: EnginePhase = 'BOARD_IDLE';
  activeEntity: EntityId | null = null;
  private ctx: CanvasRenderingContext2D;
  private hud: CanvasRenderingContext2D;
  private locale: Locale;
  private camera = { x: 0, y: -26 };
  private savedCamera = { ...this.camera };
  private velocity = { x: 0, y: 0 };
  private tween: CameraTween | null = null;
  private pointer = { x: 0, y: 0 };
  private down: { x: number; y: number; lastX: number; lastY: number; id: number; lastTime: number } | null = null;
  private hover: EntityId | 'hatch' | null = null;
  private path: GridPoint[] = [];
  private previousGoal: GridPoint = { gx: 0, gy: 0 };
  private labels: LabelBox[] = [];
  private phaseStart = 0;
  private pending: EntityId | null = null;
  private hatchOpen = 0;
  private hatchWasOpen = false;
  private vignette = new Vignette();
  private abyss = new SimAbyssRenderer();
  private frame = 0;
  private lastFrame = 0;
  private disposed = false;
  private motion = matchMedia('(prefers-reduced-motion: reduce)');
  private reduced = this.motion.matches;
  private hasPanned = false;
  private floor = document.createElement('canvas');
  private floorCamera = { x: NaN, y: NaN };
  private fadePatterns: (CanvasPattern | null)[];

  constructor(private board: HTMLCanvasElement, private hudCanvas: HTMLCanvasElement, locale: Locale, private audio: SynthAudio, private callbacks: EngineCallbacks) {
    const ctx = board.getContext('2d', { alpha: false }), hud = hudCanvas.getContext('2d');
    if (!ctx || !hud) throw new Error('Canvas 2D is unavailable');
    this.ctx = ctx; this.hud = hud; this.locale = locale;
    this.fadePatterns = Array.from({ length: 17 }, (_, i) => ditherPattern(ctx, i / 16, C.obsidian));
    this.resize();
    this.pointer = { x: board.width / 2, y: board.height / 2 };
    board.addEventListener('pointerdown', this.pointerDown);
    board.addEventListener('pointermove', this.pointerMove);
    board.addEventListener('pointerup', this.pointerUp);
    board.addEventListener('pointercancel', this.pointerCancel);
    board.addEventListener('pointerleave', this.pointerLeave);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', this.visibilityChange);
    this.motion.addEventListener('change', this.motionChange);
    void document.fonts.ready.then(() => { if (!this.disposed) clearTextCache(); });
    this.setPhase('BOARD_IDLE');
    this.frame = requestAnimationFrame(this.tick);
  }
  private setPhase(phase: EnginePhase): void {
    this.phase = phase; this.phaseStart = performance.now();
    this.board.dataset.phase = phase; this.board.dataset.entity = this.activeEntity ?? '';
  }
  setLocale(locale: Locale): void { this.locale = locale; clearTextCache(); this.labels = []; }
  setReading(reading: boolean): void {
    if (reading && this.phase === 'ENTITY_ACTIVE') this.setPhase('ARTICLE_READING');
    else if (!reading && this.phase === 'ARTICLE_READING') this.setPhase('ENTITY_ACTIVE');
  }
  activateEntity(id: EntityId): void {
    if (this.phase.startsWith('ABYSS')) this.exitAbyss();
    if (this.activeEntity === id && this.phase !== 'ENTITY_RETURNING') return;
    if (this.activeEntity) { this.pending = id; if (this.phase !== 'ENTITY_RETURNING') this.returnEntity(false, true); return; }
    this.pending = null; this.activeEntity = id; this.savedCamera = { ...this.camera }; this.velocity = { x: 0, y: 0 };
    this.hover = null; this.path = []; this.down = null;
    this.setPhase('ENTITY_ACTIVATING');
    this.focusCamera(id);
    this.audio.playActivate(id);
    this.callbacks.entityActivated(id);
    if (this.reduced) this.finishActivation();
  }
  private focusCamera(id: EntityId): void {
    const center = CENTERS[id], fraction = window.innerWidth <= 700 ? 0.21 : 0.24;
    const to = { x: (center.gx - center.gy) * 20, y: (center.gx + center.gy) * 10 + this.board.height * (0.5 - fraction) };
    this.tween = { from: { ...this.camera }, to, start: performance.now(), duration: this.reduced ? 0 : 380 };
    if (this.reduced) { this.camera = to; this.tween = null; }
  }
  private finishActivation(): void {
    this.setPhase('ENTITY_ACTIVE'); if (this.activeEntity) this.callbacks.entityReady(this.activeEntity);
  }
  returnEntity(notify = true, preservePending = false): void {
    if (!this.activeEntity) return;
    if (!preservePending) this.pending = null;
    if (notify) this.callbacks.entityReturning();
    if (this.phase === 'ENTITY_RETURNING') return;
    this.setPhase('ENTITY_RETURNING');
    this.tween = { from: { ...this.camera }, to: { ...this.savedCamera }, start: performance.now(), duration: this.reduced ? 0 : RETURN_MS[this.activeEntity] };
    this.audio.playReturn(this.activeEntity);
    if (this.reduced) { this.camera = { ...this.savedCamera }; this.tween = null; this.finishReturn(); }
  }
  private finishReturn(): void {
    if (this.activeEntity) this.previousGoal = CENTERS[this.activeEntity];
    this.activeEntity = null; this.setPhase('BOARD_IDLE'); this.callbacks.entityReturned();
    if (this.pending) { const next = this.pending; this.pending = null; this.activateEntity(next); }
  }
  resetCam(): void {
    if (this.activeEntity || this.phase.startsWith('ABYSS')) return;
    this.velocity = { x: 0, y: 0 };
    this.tween = { from: { ...this.camera }, to: { x: 0, y: -26 }, start: performance.now(), duration: this.reduced ? 0 : 380 };
  }
  panBy(x: number, y: number): void {
    if (this.phase !== 'BOARD_IDLE') return;
    this.camera.x = clamp(this.camera.x + x, -CAMERA_LIMIT.x, CAMERA_LIMIT.x);
    this.camera.y = clamp(this.camera.y + y, -CAMERA_LIMIT.y, CAMERA_LIMIT.y);
    this.recordPan();
  }
  exitAbyss(): void {
    if (!this.phase.startsWith('ABYSS')) return;
    this.setPhase('BOARD_IDLE'); this.callbacks.hatchEntered(false); this.audio.playStandbyReturn();
  }
  private recordPan(): void {
    if (!this.hasPanned) { this.hasPanned = true; this.callbacks.firstPanCompleted(); }
  }
  private project(p: GridPoint): Point { return gridToScreen(p.gx, p.gy, this.camera.x, this.camera.y, this.board.width, this.board.height); }
  private pointerPoint(event: PointerEvent): Point {
    const bounds = this.board.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) * this.board.width / bounds.width, y: (event.clientY - bounds.top) * this.board.height / bounds.height };
  }
  private hit(point: Point): EntityId | 'hatch' | null {
    const padding = window.innerWidth <= 700 ? 6 : 0;
    for (const hardware of [...HARDWARE].reverse()) {
      if (this.activeEntity && hardware.entity !== this.activeEntity) continue;
      const base = this.project(hardware.grid);
      if (hardware.id === 'dog' && this.activeEntity === 'projects') { base.x += 8; base.y += 4; }
      if (hitHardware(point, base, padding)) return hardware.entity;
    }
    if (!this.activeEntity && hitDiamond(point, this.project(HATCH), 20 + padding, 12 + padding)) return 'hatch';
    for (const label of this.labels) if (point.x >= label.x && point.x <= label.x + label.w && point.y >= label.y && point.y <= label.y + label.h) return label.id;
    return null;
  }
  private pointerDown = (event: PointerEvent): void => {
    if (!event.isPrimary || (event.pointerType === 'mouse' && event.button !== 0)) return;
    void this.audio.unlock(); this.pointer = this.pointerPoint(event);
    this.down = { x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, id: event.pointerId, lastTime: performance.now() };
    this.velocity = { x: 0, y: 0 };
    this.board.setPointerCapture(event.pointerId);
  };
  private pointerMove = (event: PointerEvent): void => {
    if (!event.isPrimary) return;
    this.pointer = this.pointerPoint(event);
    if (this.down && !this.activeEntity && (this.phase === 'BOARD_IDLE' || this.phase === 'BOARD_PANNING')) {
      const distance = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
      if (distance > DRAG_THRESHOLD && this.phase !== 'BOARD_PANNING') { this.setPhase('BOARD_PANNING'); this.tween = null; this.hover = null; this.path = []; this.recordPan(); }
      if (this.phase === 'BOARD_PANNING') {
        const bounds = this.board.getBoundingClientRect(), dx = -(event.clientX - this.down.lastX) * this.board.width / bounds.width, dy = -(event.clientY - this.down.lastY) * this.board.height / bounds.height;
        const resistanceX = Math.abs(this.camera.x + dx) > CAMERA_LIMIT.x ? 0.35 : 1;
        const resistanceY = Math.abs(this.camera.y + dy) > CAMERA_LIMIT.y ? 0.35 : 1;
        this.camera.x += dx * resistanceX; this.camera.y += dy * resistanceY;
        const dt = Math.max(8, performance.now() - this.down.lastTime);
        this.velocity = { x: dx * resistanceX * 16.67 / dt, y: dy * resistanceY * 16.67 / dt };
        this.down.lastX = event.clientX; this.down.lastY = event.clientY; this.down.lastTime = performance.now();
      }
    } else if (!this.down && (this.phase === 'BOARD_IDLE' || this.phase === 'ENTITY_ACTIVE')) {
      const hovered = this.hit(this.pointer);
      if (this.hover !== hovered) {
        this.hover = hovered; this.callbacks.entityHovered?.(hovered === 'hatch' ? null : hovered);
        this.path = hovered && hovered !== 'hatch' ? findPath(this.previousGoal, CENTERS[hovered]) : [];
        if (hovered) this.audio.playHover();
      }
    }
    this.board.style.cursor = this.phase === 'BOARD_PANNING' ? 'grabbing' : this.hover ? 'pointer' : 'grab';
  };
  private pointerUp = (event: PointerEvent): void => {
    if (!this.down || this.down.id !== event.pointerId) return;
    const wasDragging = this.phase === 'BOARD_PANNING', distance = Math.hypot(event.clientX - this.down.x, event.clientY - this.down.y);
    if (performance.now() - this.down.lastTime > 90) this.velocity = { x: 0, y: 0 };
    this.down = null;
    if (this.board.hasPointerCapture(event.pointerId)) this.board.releasePointerCapture(event.pointerId);
    if (wasDragging) { this.setPhase('BOARD_IDLE'); return; }
    if (distance > DRAG_THRESHOLD) return;
    const hit = this.hit(this.pointerPoint(event));
    if (hit === 'hatch' && this.phase === 'BOARD_IDLE') {
      if (!this.hatchWasOpen) { this.setPhase('HATCH_OPENING'); this.audio.playHatchOpen(); if (this.reduced) { this.hatchOpen = 1; this.hatchWasOpen = true; this.setPhase('BOARD_IDLE'); } }
      else { this.setPhase(this.reduced ? 'ABYSS_ACTIVE' : 'ABYSS_DESCENDING'); this.callbacks.hatchEntered(true); this.audio.playAbyssEnter(); }
    } else if (hit && hit !== 'hatch') {
      if (this.activeEntity === hit) this.returnEntity();
      else if (this.phase === 'BOARD_IDLE') this.activateEntity(hit);
    }
  };
  private pointerCancel = (): void => { this.down = null; this.velocity = { x: 0, y: 0 }; if (this.phase === 'BOARD_PANNING') this.setPhase('BOARD_IDLE'); };
  private pointerLeave = (): void => { if (!this.down) { this.hover = null; this.path = []; this.board.style.cursor = 'grab'; } };
  private resize = (): void => {
    const w = Math.max(160, Math.floor(window.innerWidth / 2)), h = Math.max(160, Math.floor(window.innerHeight / 2));
    this.board.width = this.hudCanvas.width = w; this.board.height = this.hudCanvas.height = h;
    this.ctx.imageSmoothingEnabled = this.hud.imageSmoothingEnabled = false;
    this.floorCamera.x = NaN;
    if (this.activeEntity && this.phase !== 'ENTITY_RETURNING') this.focusCamera(this.activeEntity);
  };
  private motionChange = (): void => {
    this.reduced = this.motion.matches;
    if (this.reduced && this.phase === 'ENTITY_ACTIVATING') { if (this.tween) this.camera = { ...this.tween.to }; this.tween = null; this.finishActivation(); }
    if (this.reduced && this.phase === 'ENTITY_RETURNING') { this.camera = { ...this.savedCamera }; this.tween = null; this.finishReturn(); }
  };
  private visibilityChange = (): void => {
    if (document.hidden) cancelAnimationFrame(this.frame);
    else if (!this.disposed) { this.lastFrame = 0; this.frame = requestAnimationFrame(this.tick); }
  };
  private update(time: number): void {
    const dt = this.lastFrame ? Math.min(3, (time - this.lastFrame) / 16.667) : 1;
    this.lastFrame = time;
    if (this.tween) {
      const p = this.tween.duration ? clamp((time - this.tween.start) / this.tween.duration) : 1, t = easeOutCubic(p);
      this.camera = { x: lerp(this.tween.from.x, this.tween.to.x, t), y: lerp(this.tween.from.y, this.tween.to.y, t) };
      if (p >= 1) this.tween = null;
    } else if (this.phase === 'BOARD_IDLE' && !this.down) {
      if (!this.reduced) { this.camera.x += this.velocity.x * dt; this.camera.y += this.velocity.y * dt; }
      const damping = Math.pow(CAMERA_DAMPING, dt); this.velocity.x *= damping; this.velocity.y *= damping;
      if (Math.hypot(this.velocity.x, this.velocity.y) < 0.08) this.velocity = { x: 0, y: 0 };
      this.camera.x = lerp(this.camera.x, clamp(this.camera.x, -CAMERA_LIMIT.x, CAMERA_LIMIT.x), 1 - Math.pow(0.78, dt));
      this.camera.y = lerp(this.camera.y, clamp(this.camera.y, -CAMERA_LIMIT.y, CAMERA_LIMIT.y), 1 - Math.pow(0.78, dt));
    }
    const elapsed = time - this.phaseStart;
    if (this.activeEntity && this.phase === 'ENTITY_ACTIVATING' && elapsed >= ACTIVATE_MS[this.activeEntity]) this.finishActivation();
    if (this.activeEntity && this.phase === 'ENTITY_RETURNING' && elapsed >= RETURN_MS[this.activeEntity]) this.finishReturn();
    if (this.phase === 'HATCH_OPENING') { this.hatchOpen = easeOutCubic(elapsed / 440); if (elapsed >= 440) { this.hatchWasOpen = true; this.setPhase('BOARD_IDLE'); } }
    if (this.phase === 'ABYSS_DESCENDING' && elapsed >= 700) this.setPhase('ABYSS_ACTIVE');
  }
  private drawFloor(): void {
    const w = this.board.width, h = this.board.height, cameraX = Math.round(this.camera.x), cameraY = Math.round(this.camera.y);
    if (this.floor.width !== w || this.floor.height !== h || this.floorCamera.x !== cameraX || this.floorCamera.y !== cameraY) {
      this.floor.width = w; this.floor.height = h; this.floorCamera = { x: cameraX, y: cameraY };
      const c = this.floor.getContext('2d')!, data = c.createImageData(w, h);
      const originX = Math.round(w / 2 - this.camera.x), originY = Math.round(h / 2 - this.camera.y);
      const mobile = window.innerWidth <= 700;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (mobile && clamp((Math.min(178, h * 0.43) - y) / 30) > BAYER_4X4[y & 3][x & 3]) continue;
        const rx = x - originX, ry = y - originY, gx = (rx / 20 + ry / 10) / 2, gy = (ry / 10 - rx / 20) / 2;
        if (gx < -7.5 || gx > 7.5 || gy < -7.5 || gy > 7.5) continue;
        const col = Math.floor(gx + 0.5), row = Math.floor(gy + 0.5);
        const edge = Math.abs(gx - col) > 0.47 || Math.abs(gy - row) > 0.47;
        const density = (col + row) % 2 === 0 ? 0.24 : 0;
        if (edge || density > BAYER_4X4[y & 3][x & 3]) {
          const p = (y * w + x) * 4;
          data.data[p] = edge ? 110 : 230; data.data[p + 1] = edge ? 86 : 194; data.data[p + 2] = edge ? 34 : 104; data.data[p + 3] = 255;
        }
      }
      c.putImageData(data, 0, 0);
      const origin = this.project({ gx: 0, gy: 0 });
      line(c, origin.x - 3, origin.y, origin.x + 3, origin.y, C.bright); line(c, origin.x, origin.y - 3, origin.x, origin.y + 3, C.bright);
      for (let i = -6; i <= 6; i += 2) {
        const p = this.project({ gx: i, gy: 7 }); drawText(c, `X${i >= 0 ? '+' : ''}${i}`, p.x, p.y + 6, { size: 6, color: C.mid, align: 'center' });
        const q = this.project({ gx: 7, gy: i }); drawText(c, `Y${i >= 0 ? '+' : ''}${i}`, q.x + 5, q.y + 6, { size: 6, color: C.mid, align: 'center' });
      }
    }
    this.ctx.drawImage(this.floor, 0, 0);
  }
  private drawLab(time: number): void {
    const ctx = this.ctx, hud = this.hud, w = this.board.width, h = this.board.height;
    rect(ctx, 0, 0, w, h, C.obsidian); hud.clearRect(0, 0, w, h); this.labels = [];
    const mode: ActionMode = this.phase === 'ENTITY_ACTIVATING' ? 'activate' : this.phase === 'ENTITY_RETURNING' ? 'return' : 'hold';
    const elapsed = time - this.phaseStart;
    const focus = this.activeEntity ? samplePose(this.activeEntity, mode, elapsed, time, this.reduced).amount : 0;
    if (focus < 1) {
      this.drawFloor();
      this.drawProjectBoundary(time, false);
      if (this.path.length && !this.activeEntity) {
        const offset = this.reduced ? 0 : Math.floor(time / 110) % 6;
        for (let i = 1; i < this.path.length; i++) { const a = this.project(this.path[i - 1]), b = this.project(this.path[i]); line(ctx, a.x, a.y, b.x, b.y, C.bright, 3, offset); }
        const end = this.project(this.path[this.path.length - 1]); diamond(ctx, end.x, end.y, 5, 3, C.bright);
      }
      for (const hardware of [...HARDWARE].sort((a, b) => a.grid.gx + a.grid.gy - b.grid.gx - b.grid.gy)) {
        if (hardware.entity === this.activeEntity) continue;
        const p = this.project(hardware.grid); drawHardware(ctx, hardware.id, p.x, p.y, samplePose(hardware.entity, this.hover === hardware.entity ? 'hover' : 'idle', 0, time, this.reduced));
      }
      const hatch = this.project(HATCH); drawHatch(ctx, hatch.x, hatch.y, this.hatchOpen, this.hover === 'hatch');
      this.vignette.draw(ctx, w, h, this.pointer.x, this.pointer.y);
      if (focus > 0) {
        // Whole-scene dissolve is also binary; never blend intermediate palette colors.
        ctx.fillStyle = this.fadePatterns[Math.ceil(focus * 16)] ?? C.obsidian;
        ctx.fillRect(0, 0, w, h);
      }
    }
    if (this.activeEntity) {
      if (this.activeEntity === 'projects') this.drawProjectBoundary(time, true);
      for (const hardware of HARDWARE.filter(item => item.entity === this.activeEntity)) {
        const p = this.project(hardware.grid); drawHardware(ctx, hardware.id, p.x, p.y, samplePose(hardware.entity, mode, elapsed, time, this.reduced));
      }
    } else this.drawLabels(hud);
    if (!this.activeEntity) {
      drawText(hud, ui.coordinate[this.locale], w - 20, h - 36, { size: 6, color: C.mid, align: 'right' });
      drawText(hud, `X ${Math.round(this.camera.x).toString().padStart(3, ' ')} / Y ${Math.round(this.camera.y).toString().padStart(3, ' ')}`, w - 20, h - 25, { size: 6, color: C.gold, align: 'right' });
    }
  }
  private drawProjectBoundary(time: number, focused: boolean): void {
    const a = this.project(CENTERS.projects), color = focused || this.hover === 'projects' ? C.bright : C.mid;
    const points = [{ x: a.x - 41, y: a.y }, { x: a.x - 20, y: a.y - 11 }, { x: a.x + 20, y: a.y - 11 }, { x: a.x + 41, y: a.y }, { x: a.x + 20, y: a.y + 11 }, { x: a.x - 20, y: a.y + 11 }];
    for (let i = 0; i < points.length; i++) { const p = points[i], q = points[(i + 1) % points.length]; line(this.ctx, p.x, p.y, q.x, q.y, color, 2, this.reduced ? 0 : Math.floor(time / 180) % 4); }
  }
  private drawLabels(hud: CanvasRenderingContext2D): void {
    const mobile = window.innerWidth <= 700;
    const offsets: Record<EntityId, Point> = { publications: { x: -24, y: -58 }, projects: { x: 10, y: -57 }, about: { x: mobile ? -48 : -55, y: 16 }, notes: { x: -30, y: mobile ? 38 : -45 }, contact: { x: 17, y: 19 } };
    for (const id of Object.keys(CENTERS) as EntityId[]) {
      const p = this.project(CENTERS[id]), o = offsets[id], text = labels[id][this.locale], sprite = pixelText(text, 12, this.hover === id ? C.bright : C.gold);
      const idealX = p.x + o.x - sprite.width / 2;
      const x = mobile ? clamp(idealX, 8, this.board.width - sprite.width - 8) : idealX, y = p.y + o.y;
      rect(hud, x - 4, y - 3, sprite.width + 8, sprite.height + 4, C.obsidian);
      if (this.hover === id) { line(hud, x - 4, y + sprite.height + 1, x + sprite.width + 3, y + sprite.height + 1, C.gold); }
      hud.drawImage(sprite, Math.round(x), Math.round(y));
      this.labels.push({ id, x: x - 5, y: y - 4, w: sprite.width + 10, h: sprite.height + 7 });
    }
  }
  private tick = (time: number): void => {
    if (this.disposed || document.hidden) return;
    this.update(time);
    if (this.phase.startsWith('ABYSS')) {
      this.hud.clearRect(0, 0, this.hudCanvas.width, this.hudCanvas.height);
      this.abyss.draw(this.ctx, this.board.width, this.board.height, this.reduced ? 0 : time, this.pointer, this.phase === 'ABYSS_DESCENDING' ? clamp((time - this.phaseStart) / 700) : 1);
    } else this.drawLab(this.reduced ? Math.round(time / 1000) * 1000 : time);
    this.frame = requestAnimationFrame(this.tick);
  };
  destroy(): void {
    this.disposed = true; cancelAnimationFrame(this.frame);
    this.board.removeEventListener('pointerdown', this.pointerDown); this.board.removeEventListener('pointermove', this.pointerMove);
    this.board.removeEventListener('pointerup', this.pointerUp); this.board.removeEventListener('pointercancel', this.pointerCancel); this.board.removeEventListener('pointerleave', this.pointerLeave);
    window.removeEventListener('resize', this.resize); document.removeEventListener('visibilitychange', this.visibilityChange); this.motion.removeEventListener('change', this.motionChange);
  }
}
