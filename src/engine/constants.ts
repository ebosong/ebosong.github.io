import type { EntityId, GridPoint, HardwareId } from '../types/schema';

export const COLORS = {
  obsidian: '#0a0a0c',
  gold: '#e8c770',
  bright: '#fae4a2',
  mid: '#b5903d',
  dim: '#6e5622',
  danger: '#d97736',
} as const;

export const TILE_W = 112;
export const TILE_H = 56;
export const DRAG_THRESHOLD = 6;
export const CAMERA_DAMPING = 0.88;
// Tighter camera bounds so panning reaches every outer station & perimeter without drifting into empty void
export const CAMERA_LIMIT = { x: 460, y: 280 };
export const DEFAULT_CAMERA = { x: 0, y: 0 };

// Wide exploration layout (outer stations Projects & Blogs & Notes require dragging left/right to discover)
export const HARDWARE: { id: Exclude<HardwareId, 'dog'>; entity: EntityId; grid: GridPoint }[] = [
  { id: 'sensor', entity: 'about', grid: { gx: 0, gy: 0 } },
  { id: 'gpu', entity: 'publications', grid: { gx: -4, gy: -1 } },
  { id: 'arms', entity: 'projects', grid: { gx: 2, gy: -5 } },
  { id: 'vr', entity: 'notes', grid: { gx: -4, gy: 4 } },
  { id: 'flag', entity: 'contact', grid: { gx: 4, gy: 2 } },
];

export const CENTERS: Record<EntityId, GridPoint> = {
  about: { gx: 0, gy: 0 },
  publications: { gx: -4, gy: -1 },
  projects: { gx: 2, gy: -5 },
  notes: { gx: -4, gy: 4 },
  contact: { gx: 4, gy: 2 },
};

// Hidden Sim2Real floor hatch cleanly spaced mid-left well away from About Me
export const HATCH: GridPoint = { gx: -2, gy: 2 };

export type LabPropId =
  | 'drone'
  | 'shelf'
  | 'charger'
  | 'mocap'
  | 'printer'
  | 'stairs';

export interface LabPropDef {
  id: LabPropId;
  grid: GridPoint;
  label: { en: string; zh: string };
  reaction: { en: string; zh: string };
}

// 6 curated high-impact interactive Embodied AI lab props balanced cleanly across all 4 quadrants
export const LAB_PROPS: LabPropDef[] = [
  {
    id: 'drone',
    grid: { gx: 2, gy: -2 },
    label: { en: 'MICRO DRONE · ESCORT iEbo', zh: '微型无人机 · 点击跟飞 iEbo' },
    reaction: { en: 'DRONE: ESCORTING iEbo!', zh: '无人机：空中伴飞 iEbo!' },
  },
  {
    id: 'shelf',
    grid: { gx: -5, gy: 2 },
    label: { en: 'DEXTEROUS HAND · PLAY RPS', zh: '灵巧手备件架 · 点击猜拳' },
    reaction: { en: 'ROCK · PAPER · SCISSORS!', zh: '灵巧手：石头剪刀布！' },
  },
  {
    id: 'charger',
    grid: { gx: 1, gy: 4 },
    label: { en: 'iEbo DOCK · SUMMON CHARGE', zh: 'iEbo 充电桩 · 点击召唤充电' },
    reaction: { en: 'SUMMONING iEbo TO DOCK...', zh: '正在召唤 iEbo 回来充电...' },
  },
  {
    id: 'printer',
    grid: { gx: -2, gy: -3 },
    label: { en: '3D PRINTER · PRINT MINI iEbo', zh: '3D 打印机 · 打印迷你 iEbo' },
    reaction: { en: 'PRINTING MINI iEbo FIGURINE', zh: '正在逐层打印迷你 iEbo...' },
  },
  {
    id: 'mocap',
    grid: { gx: 0, gy: -5 },
    label: { en: 'VICON LASER · TRACK iEbo', zh: '动捕激光柱 · 点击锁定 iEbo' },
    reaction: { en: 'VICON 240Hz LASER LOCKED', zh: '动捕 240Hz 激光锁定 iEbo' },
  },
  {
    id: 'stairs',
    grid: { gx: 4, gy: -1 },
    label: { en: 'STAIRS TEST · CALL iEbo CLIMB', zh: '越障楼梯台 · 召唤 iEbo 登顶' },
    reaction: { en: 'SUMMONING iEbo TO CLIMB!', zh: '召唤 iEbo 前来挑战登顶!' },
  },
];

export const clamp = (n: number, min = 0, max = 1): number => Math.max(min, Math.min(max, n));
export const easeOutCubic = (n: number): number => 1 - Math.pow(1 - clamp(n), 3);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
