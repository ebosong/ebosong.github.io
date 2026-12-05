import type { Point } from '../types/schema';
import { COLORS as C, lerp } from './constants';
import { BAYER_4X4 } from './dither';
import { line, rect } from './pixels';
import { drawText } from './pixelText';

export class SimAbyssRenderer {
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, pointer: Point, descent: number): void {
    rect(ctx, 0, 0, w, h, C.obsidian);
    const cx = w / 2 + (pointer.x - w / 2) * 0.08, cy = h * 0.44 + (pointer.y - h / 2) * 0.06;
    const focal = Math.min(w, h) * lerp(0.22, 0.85, descent), speed = time / 1800;
    const project = (x: number, y: number, z: number): Point => ({ x: Math.round(cx + x * focal / z), y: Math.round(cy + y * focal / z) });
    const edge = (a: Point, b: Point, color: string, dash = 0) => line(ctx, a.x, a.y, b.x, b.y, color, dash);
    for (let i = 18; i >= 1; i--) {
      const z = i - speed % 1, color = i > 8 ? C.dim : C.gold;
      if (z < 0.7) continue;
      const a = project(-2.5, -1.6, z), b = project(2.5, -1.6, z), c = project(2.5, 1.6, z), d = project(-2.5, 1.6, z);
      edge(a, b, color); edge(b, c, color); edge(c, d, color); edge(d, a, color);
    }
    for (let x = -2.5; x <= 2.5; x += 0.5) {
      edge(project(x, 1.6, 0.8), project(x, 1.6, 18), C.mid);
      if (Math.abs(x) > 2) edge(project(x, -1.6, 0.8), project(x, -1.6, 18), C.mid);
    }
    for (let y = -1; y <= 1; y += 0.5) {
      edge(project(-2.5, y, 0.8), project(-2.5, y, 18), C.dim); edge(project(2.5, y, 0.8), project(2.5, y, 18), C.dim);
    }
    for (let i = 0; i < 9; i++) {
      const z = 2 + (i * 3.8 + 24 - speed % 24) % 24, x = i % 2 ? 1.1 : -1.7, y = 0.9, size = 0.55;
      const corners = [[x, y, z], [x + size, y, z], [x + size, y + size, z], [x, y + size, z], [x, y, z + size], [x + size, y, z + size], [x + size, y + size, z + size], [x, y + size, z + size]].map(([px, py, pz]) => project(px, py, pz));
      for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) edge(corners[a], corners[b], z < 7 ? C.gold : C.dim);
    }
    let previous = project(0, 1.59, 1);
    for (let z = 1.5; z <= 18; z += 0.5) {
      const p = project(Math.sin(z / 2 + time / 6000) * 0.45, 1.59, z);
      edge(previous, p, C.bright, 2); previous = p;
    }
    for (let i = 0; i < 80; i++) {
      const z = 1 + (i * 1.77 - speed % 20 + 20) % 20;
      const p = project(Math.sin(i * 9.7) * 2.3, Math.cos(i * 3.4) * 1.45, z);
      if (BAYER_4X4[p.y & 3][p.x & 3] < 0.5) rect(ctx, p.x, p.y, 1, 1, i % 7 ? C.mid : C.danger);
    }
    rect(ctx, cx - 3, cy, 7, 1, C.bright); rect(ctx, cx, cy - 3, 1, 7, C.bright);
    const font = w < 300 ? 6 : 8;
    drawText(ctx, 'OBS_RGB / 640x480', 18, h * 0.34, { size: font, color: C.gold, background: true });
    drawText(ctx, `LIDAR_PTS / ${String(24000 + Math.floor(time / 250) % 900).padStart(5, '0')}`, w - 18, h * 0.62, { size: font, align: 'right', background: true });
    drawText(ctx, `VLA_ACT[${(Math.sin(time / 1700) * 0.1).toFixed(2)},0.04,1]`, 18, h * 0.7, { size: font, background: true });
    drawText(ctx, 'POLICY ROLLOUT / LIVE', w / 2, h * 0.28, { size: 6, align: 'center', color: C.mid, background: true });
  }
}
