import type { Point } from '../types/schema';

export function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}
// Integer rasterization avoids Canvas path antialiasing on every diagonal.
export function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, dash = 0, offset = 0): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let error = dx + dy, i = 0;
  ctx.fillStyle = color;
  for (;;) {
    if (!dash || (i + offset) % (dash * 2) < dash) ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * error;
    if (e2 >= dy) { error += dy; x0 += sx; }
    if (e2 <= dx) { error += dx; y0 += sy; }
    i++;
  }
}
export function polygon(ctx: CanvasRenderingContext2D, points: Point[], color: string): void {
  const minY = Math.floor(Math.min(...points.map(p => p.y))), maxY = Math.ceil(Math.max(...points.map(p => p.y)));
  ctx.fillStyle = color;
  for (let y = minY; y <= maxY; y++) {
    const intersections: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      if ((a.y <= y && b.y > y) || (b.y <= y && a.y > y)) intersections.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
    }
    intersections.sort((a, b) => a - b);
    for (let i = 0; i + 1 < intersections.length; i += 2) ctx.fillRect(Math.ceil(intersections[i]), y, Math.floor(intersections[i + 1]) - Math.ceil(intersections[i]) + 1, 1);
  }
}
export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, fraction = 1, rotation = 0): void {
  const steps = Math.max(12, Math.ceil(rx * 7 * fraction));
  for (let i = 0; i < steps; i++) {
    const a = rotation + i / steps * Math.PI * 2 * fraction;
    rect(ctx, x + Math.cos(a) * rx, y + Math.sin(a) * ry, 1, 1, color);
  }
}
export function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string, dash = 0, offset = 0): void {
  line(ctx, x, y - ry, x + rx, y, color, dash, offset); line(ctx, x + rx, y, x, y + ry, color, dash, offset);
  line(ctx, x, y + ry, x - rx, y, color, dash, offset); line(ctx, x - rx, y, x, y - ry, color, dash, offset);
}
