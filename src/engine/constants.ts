import type { EntityId, GridPoint, HardwareId } from '../types/schema';

export const COLORS = { obsidian: '#0a0a0c', gold: '#e6c268', bright: '#fae19c', mid: '#b5903d', dim: '#6e5622', danger: '#d97736' } as const;
export const TILE_W = 40;
export const TILE_H = 20;
export const DRAG_THRESHOLD = 6;
export const CAMERA_DAMPING = 0.88;
export const CAMERA_LIMIT = { x: 180, y: 110 };
export const HARDWARE: { id: HardwareId; entity: EntityId; grid: GridPoint }[] = [
  { id: 'sensor', entity: 'about', grid: { gx: 0, gy: 0 } },
  { id: 'gpu', entity: 'publications', grid: { gx: -3, gy: -1 } },
  { id: 'dog', entity: 'projects', grid: { gx: 1, gy: -2 } },
  { id: 'arms', entity: 'projects', grid: { gx: 2, gy: -3 } },
  { id: 'vr', entity: 'notes', grid: { gx: -2, gy: 2 } },
  { id: 'flag', entity: 'contact', grid: { gx: 3, gy: 2 } },
];
export const CENTERS: Record<EntityId, GridPoint> = {
  about: { gx: 0, gy: 0 }, publications: { gx: -3, gy: -1 }, projects: { gx: 1.5, gy: -2.5 },
  notes: { gx: -2, gy: 2 }, contact: { gx: 3, gy: 2 },
};
export const HATCH: GridPoint = { gx: -2, gy: 5 };
export const clamp = (n: number, min = 0, max = 1): number => Math.max(min, Math.min(max, n));
export const easeOutCubic = (n: number): number => 1 - Math.pow(1 - clamp(n), 3);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
