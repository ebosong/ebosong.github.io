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
// Tighter camera bounds so panning reaches every outer station & prop without drifting into empty void
export const CAMERA_LIMIT = { x: 560, y: 340 };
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
  | 'coffee'
  | 'cones'
  | 'shelf'
  | 'charger'
  | 'whiteboard'
  | 'mocap'
  | 'console'
  | 'cubebin'
  | 'rover'
  | 'nas'
  | 'plant';

export interface LabPropDef {
  id: LabPropId;
  grid: GridPoint;
  label: { en: string; zh: string };
  reaction: { en: string; zh: string };
}

// 12 scattered interactive Embodied AI lab props populating all 4 quadrants & outer wings
export const LAB_PROPS: LabPropDef[] = [
  {
    id: 'drone',
    grid: { gx: 2, gy: -2 },
    label: { en: 'MICRO DRONE', zh: '微型无人机' },
    reaction: { en: 'DRONE: HOVER OK!', zh: '无人机悬停正常!' },
  },
  {
    id: 'coffee',
    grid: { gx: -2, gy: -3 },
    label: { en: 'ESPRESSO BAR', zh: '实验室咖啡机' },
    reaction: { en: 'DEADLINE FUEL +100%', zh: '赶稿能量 +100%' },
  },
  {
    id: 'cones',
    grid: { gx: 4, gy: -2 },
    label: { en: 'NAV OBSTACLES', zh: '导航避障桩' },
    reaction: { en: 'A* PATH CLEAR!', zh: '避障规划通过!' },
  },
  {
    id: 'shelf',
    grid: { gx: -5, gy: 2 },
    label: { en: 'PARTS RACK', zh: '灵巧手备件架' },
    reaction: { en: 'DEXTEROUS HAND: HI!', zh: '灵巧手向你挥手!' },
  },
  {
    id: 'charger',
    grid: { gx: 1, gy: 4 },
    label: { en: 'GO2 DOCK', zh: 'Go2 充电桩' },
    reaction: { en: 'SUMMONING GO2...', zh: '正在召唤 Go2...' },
  },
  {
    id: 'whiteboard',
    grid: { gx: 0, gy: -5 },
    label: { en: 'POLICY BOARD', zh: '公式白板' },
    reaction: { en: 'π(a | obs, lang)', zh: '策略: π(a|o,l)' },
  },
  {
    id: 'mocap',
    grid: { gx: -3, gy: -3 },
    label: { en: 'VICON TOWER', zh: '动捕相机柱' },
    reaction: { en: 'MOCAP: 240Hz LOCK', zh: '动捕锁定 240Hz' },
  },
  {
    id: 'console',
    grid: { gx: -5, gy: 4 },
    label: { en: 'TELEOP DESK', zh: '遥操监控台' },
    reaction: { en: 'TELEOP: RECORDING', zh: '遥操数据录制中' },
  },
  {
    id: 'cubebin',
    grid: { gx: 3, gy: -4 },
    label: { en: 'VLA CUBE BIN', zh: 'VLA 抓取方块箱' },
    reaction: { en: 'BENCHMARK: 128 TASKS', zh: '抓取评测集就绪' },
  },
  {
    id: 'rover',
    grid: { gx: 4, gy: 0 },
    label: { en: 'SLAM ROVER', zh: 'SLAM 建图小车' },
    reaction: { en: 'SLAM: MAP SAVED!', zh: 'SLAM 地图已保存!' },
  },
  {
    id: 'nas',
    grid: { gx: -5, gy: -2 },
    label: { en: 'OXE DATASET', zh: '数据集阵列' },
    reaction: { en: 'DATASET: 10TB READY', zh: '10TB 数据集就绪' },
  },
  {
    id: 'plant',
    grid: { gx: 2, gy: 3 },
    label: { en: 'LAB BONSAI', zh: '实验室盆栽' },
    reaction: { en: 'LAB VIBES: COZY!', zh: '实验室氛围 +1!' },
  },
];

export const clamp = (n: number, min = 0, max = 1): number => Math.max(min, Math.min(max, n));
export const easeOutCubic = (n: number): number => 1 - Math.pow(1 - clamp(n), 3);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
