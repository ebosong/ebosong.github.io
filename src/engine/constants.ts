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
  | 'plant'
  | 'printer'
  | 'calboard'
  | 'stairs'
  | 'turntable';

export interface LabPropDef {
  id: LabPropId;
  grid: GridPoint;
  label: { en: string; zh: string };
  reaction: { en: string; zh: string };
}

// 16 scattered interactive Embodied AI lab props populating all 4 quadrants & outer wings
export const LAB_PROPS: LabPropDef[] = [
  {
    id: 'drone',
    grid: { gx: 2, gy: -2 },
    label: { en: 'MICRO DRONE · CLICK TO FLY', zh: '微型无人机 · 点击起飞巡航' },
    reaction: { en: 'DRONE: AIRBORNE PATROL', zh: '无人机：空中自主巡航' },
  },
  {
    id: 'coffee',
    grid: { gx: -2, gy: -3 },
    label: { en: 'ESPRESSO BAR · CLICK TO BREW', zh: '实验室咖啡机 · 点击冲泡加速' },
    reaction: { en: 'BREW OK! GO2 TURBO +15%⚡', zh: '冲泡完成！Go2 加速 +15%⚡' },
  },
  {
    id: 'cones',
    grid: { gx: 4, gy: -2 },
    label: { en: 'NAV OBSTACLES · RE-ARRANGE', zh: '导航避障桩 · 点击切换阵型' },
    reaction: { en: 'COURSE FORMATION UPDATED', zh: '避障阵型已切换' },
  },
  {
    id: 'shelf',
    grid: { gx: -5, gy: 2 },
    label: { en: 'DEXTEROUS HAND · POSE', zh: '灵巧手备件架 · 点击换手势' },
    reaction: { en: 'HAND POSE UPDATED', zh: '灵巧手手势已切换' },
  },
  {
    id: 'charger',
    grid: { gx: 1, gy: 4 },
    label: { en: 'GO2 DOCK · SUMMON TO CHARGE', zh: 'Go2 充电桩 · 点击召唤充电' },
    reaction: { en: 'SUMMONING GO2 TO DOCK...', zh: '正在召唤 Go2 回来充电...' },
  },
  {
    id: 'whiteboard',
    grid: { gx: 0, gy: -5 },
    label: { en: 'POLICY BOARD · CYCLE FORMULA', zh: '公式白板 · 点击翻页推导' },
    reaction: { en: 'π(a | obs, lang)', zh: '策略: π(a | o, l)' },
  },
  {
    id: 'mocap',
    grid: { gx: -3, gy: -3 },
    label: { en: 'VICON TOWER · TRACK GO2', zh: '动捕相机柱 · 点击追踪 Go2' },
    reaction: { en: 'VICON 240Hz TRACKING ON', zh: '动捕 240Hz 实时追踪已开' },
  },
  {
    id: 'console',
    grid: { gx: -5, gy: 4 },
    label: { en: 'TELEOP DESK · COMMAND GO2', zh: '遥操监控台 · 点击下发指令' },
    reaction: { en: 'TELEOP CMD SENT TO GO2!', zh: '遥操指令已下发至 Go2!' },
  },
  {
    id: 'cubebin',
    grid: { gx: 3, gy: -4 },
    label: { en: 'VLA CUBE BIN · STACK TOWER', zh: 'VLA 方块箱 · 点击堆叠评测' },
    reaction: { en: 'VLA CUBE TOWER UPDATED', zh: 'VLA 方块堆叠进度更新' },
  },
  {
    id: 'rover',
    grid: { gx: 4, gy: 0 },
    label: { en: 'SLAM ROVER · TOGGLE MAPPING', zh: 'SLAM 小车 · 点击开启建图' },
    reaction: { en: 'SLAM ROVER: AUTO-MAPPING', zh: 'SLAM 小车：自主建图巡航' },
  },
  {
    id: 'nas',
    grid: { gx: -5, gy: -2 },
    label: { en: 'OXE DATASET · SYNC RAID', zh: '数据集阵列 · 点击同步数据' },
    reaction: { en: 'OXE 10TB RAID SYNCING...', zh: 'OXE 10TB 数据同步中...' },
  },
  {
    id: 'plant',
    grid: { gx: 2, gy: 3 },
    label: { en: 'LAB BONSAI · WATER & BLOOM', zh: '实验室盆栽 · 点击浇水开花' },
    reaction: { en: 'WATERED! GROWING...', zh: '浇水成功，继续生长中!' },
  },
  {
    id: 'printer',
    grid: { gx: -6, gy: 0 },
    label: { en: '3D PRINTER · PRINT PART', zh: '3D 打印机 · 点击打印零件' },
    reaction: { en: 'PRINTING GRIPPER BRACKET...', zh: '正在打印夹爪支架零件...' },
  },
  {
    id: 'calboard',
    grid: { gx: -2, gy: -6 },
    label: { en: 'CALIBRATION TARGET · FLIP', zh: '相机标定板 · 点击切换图案' },
    reaction: { en: 'INTRINSICS CALIBRATED!', zh: '相机内参标定完成!' },
  },
  {
    id: 'stairs',
    grid: { gx: 5, gy: 4 },
    label: { en: 'LOCOMOTION STAIRS · TEST', zh: '越障测试台 · 点击激光校验' },
    reaction: { en: 'TERRAIN SCAN: 3 STEPS OK', zh: '地形扫描：三级台阶就绪' },
  },
  {
    id: 'turntable',
    grid: { gx: 6, gy: -3 },
    label: { en: 'LIDAR TURNTABLE · SWEEP', zh: '激光标定转台 · 点击扫描' },
    reaction: { en: '360° LIDAR CALIBRATION ON', zh: '360° 激光雷达标定已启动' },
  },
];

export const clamp = (n: number, min = 0, max = 1): number => Math.max(min, Math.min(max, n));
export const easeOutCubic = (n: number): number => 1 - Math.pow(1 - clamp(n), 3);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
