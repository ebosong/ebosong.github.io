import { clamp, COLORS } from './constants';

export const BAYER_4X4: readonly (readonly number[])[] = [
  [0 / 16, 8 / 16, 2 / 16, 10 / 16], [12 / 16, 4 / 16, 14 / 16, 6 / 16],
  [3 / 16, 11 / 16, 1 / 16, 9 / 16], [15 / 16, 7 / 16, 13 / 16, 5 / 16],
];
export function ditherPattern(ctx: CanvasRenderingContext2D, density: number, color: string = COLORS.gold): CanvasPattern | null {
  const tile = document.createElement('canvas'); tile.width = tile.height = 4;
  const c = tile.getContext('2d')!; c.fillStyle = color;
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if (density > BAYER_4X4[y][x]) c.fillRect(x, y, 1, 1);
  return ctx.createPattern(tile, 'repeat');
}
export function ditherArea(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, density: number, color: string, inside: (px: number, py: number) => boolean): void {
  ctx.fillStyle = color;
  for (let py = Math.round(y); py < y + h; py++) for (let px = Math.round(x); px < x + w; px++) {
    if (density > BAYER_4X4[py & 3][px & 3] && inside(px, py)) ctx.fillRect(px, py, 1, 1);
  }
}
export class Vignette {
  private canvas = document.createElement('canvas');
  private cx = -1000;
  private cy = -1000;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, pointerX: number, pointerY: number): void {
    const cx = Math.round((w / 2 + (pointerX - w / 2) * 0.22) / 3) * 3;
    const cy = Math.round((h / 2 + (pointerY - h / 2) * 0.22) / 3) * 3;
    if (this.canvas.width !== w || this.canvas.height !== h || this.cx !== cx || this.cy !== cy) {
      this.canvas.width = w; this.canvas.height = h; this.cx = cx; this.cy = cy;
      const c = this.canvas.getContext('2d')!, data = c.createImageData(w, h);
      const radius = Math.hypot(w / 2, h / 2) * 0.94;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d <= 0.42) continue;
        const fade = clamp((d - 0.42) / 0.55);
        if (fade > BAYER_4X4[y & 3][x & 3]) {
          const p = (y * w + x) * 4; data.data[p] = 10; data.data[p + 1] = 10; data.data[p + 2] = 12; data.data[p + 3] = 255;
        }
      }
      c.putImageData(data, 0, 0);
    }
    ctx.drawImage(this.canvas, 0, 0);
  }
}
