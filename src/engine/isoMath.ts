import type { GridPoint, Point } from '../types/schema';
import { TILE_W, TILE_H } from './constants';

export function gridToScreen(gx: number, gy: number, camX: number, camY: number, bufW: number, bufH: number): Point {
  return { x: Math.round(bufW / 2 + (gx - gy) * TILE_W / 2 - camX), y: Math.round(bufH / 2 + (gx + gy) * TILE_H / 2 - camY) };
}
export function screenToGrid(sx: number, sy: number, camX: number, camY: number, bufW: number, bufH: number): GridPoint {
  const rx = sx - bufW / 2 + camX;
  const ry = sy - bufH / 2 + camY;
  return { gx: (rx / (TILE_W / 2) + ry / (TILE_H / 2)) / 2, gy: (ry / (TILE_H / 2) - rx / (TILE_W / 2)) / 2 };
}
export function hitHardware(p: Point, base: Point, padding = 0): boolean {
  return p.x >= base.x - 17 - padding && p.x <= base.x + 17 + padding && p.y >= base.y - 40 - padding && p.y <= base.y + 4 + padding;
}
export function hitDiamond(p: Point, base: Point, halfWidth = 19, halfHeight = 10): boolean {
  return Math.abs(p.x - base.x) / halfWidth + Math.abs(p.y - base.y) / halfHeight <= 1;
}
