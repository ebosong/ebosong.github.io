import type { HardwareId } from '../types/schema';
import type { Pose } from './entityActions';
import { armTarget } from './entityActions';
import { COLORS as C, clamp } from './constants';
import { diamond, line, polygon, rect, ring } from './pixels';
import { ditherArea } from './dither';
import { drawText } from './pixelText';

const palette: Record<string, string> = { '0': C.obsidian, '1': C.gold, '2': C.bright, '3': C.mid };
// Fixed chassis are ASCII maps; articulated parts are integer-rasterized on top.
const sensor = [
  '..........000000..........', '.........03333330.........', '.........03111330.........', '.........03333330.........',
  '..........000000..........', '............00............', '.000000000000000000000000.', '03111111111111111111111130',
  '03100001111111111100001130', '03102201113333111102201130', '03100001111111111100001130', '03311111111111111111111330',
  '.000000000000000000000000.', '...........0330...........', '...........0110...........', '...........0330...........',
];
const gpu = [
  '......00000000000000000...', '....00311111111111111100..', '..00311111111111111111330.', '00311111111111111111333330',
  '01111111111111111110333330', '01000000000000000110333330', '01333333333333330110333330', '01000000000000000110333330',
  '01311111111111130110333330', '01000000000000000110333330', '01333333333333330110333330', '01000000000000000110333330',
  '01311111111111130110333330', '01000000000000000110333330', '01333333333333330110333330', '01000000000000000110333330',
  '01311111111111130110333330', '01000000000000000110333330', '01333333333333330110333330', '01000000000000000110333330',
  '01311111111111130110333330', '01000000000000000110333330', '01111111111111111110333330', '.000000000000000000033300.',
  '..0330........0330..0000..', '..0000........0000........',
];
const dog = [
  '.......00000................', '......0333330...............', '......0322230...............', '.......00000................',
  '...00000000000000000000.....', '..0311111111111111111130....', '.031111111111111111133330....',
  '.031333333333333331333330000.', '.031111111111111111133301220', '..03333333333333333333031110',
  '...0000000000000000000..0000.',
];
const table = [
  '....00000000000000000000....', '..003111111111111111111300..', '0031111111111111111111111300',
  '0111111111111111111111111130', '.03333333333333333333333330.', '..000000000000000000000000..',
  '....0330.............0330...', '....0330.............0330...', '....0330.............0330...',
  '....0000.............0000...',
];
const headset = [
  '.....00000000000000.....', '...003333333333333300...', '..03111111111111111130..', '.0311111111111111111130.',
  '.0100000000000000000010.', '.0102222220222222220010.', '.0102333320233333320010.', '.0100000000000000000010.',
  '..0333333000033333330..', '...000000....0000000...',
];
export const spriteMaps = { sensor, gpu, dog, table, headset };
function map(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number): void {
  rows.forEach((row, yy) => [...row].forEach((value, xx) => { if (palette[value]) rect(ctx, x + xx, y + yy, 1, 1, palette[value]); }));
}
function outlinedLink(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void {
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) line(ctx, x0 + x, y0 + y, x1 + x, y1 + y, C.obsidian);
  for (let x = -1; x <= 1; x++) line(ctx, x0 + x, y0, x1 + x, y1, x === 1 ? C.mid : C.gold);
  rect(ctx, x0 - 2, y0 - 2, 5, 5, C.obsidian); rect(ctx, x0 - 1, y0 - 1, 3, 3, C.bright);
}
function sensorSprite(ctx: CanvasRenderingContext2D, p: Pose): void {
  line(ctx, 0, -20, -10, -1, C.obsidian); line(ctx, 0, -20, 10, -1, C.obsidian);
  line(ctx, 0, -18, -9, -1, C.gold); line(ctx, 1, -18, 10, -1, C.mid); line(ctx, 0, -18, 0, 0, C.gold);
  rect(ctx, -11, -1, 4, 2, C.obsidian); rect(ctx, 8, -1, 4, 2, C.obsidian);
  const swing = p.mode === 'activate' ? Math.sin(p.progress * Math.PI * 3) * 2 * (1 - p.progress) : 0;
  map(ctx, sensor, -13 + Math.round(swing), -36);
  if (p.hover || p.amount > 0 || Math.floor(p.time / 1000) % 2 === 0) {
    rect(ctx, -8 + swing, -27, 2, 2, C.bright); rect(ctx, 9 + swing, -27, 2, 2, C.bright);
  }
  if (p.hover) { line(ctx, -8, -25, -23, -12, C.gold, 2); line(ctx, 10, -25, 24, -12, C.gold, 2); }
  if (p.amount > 0) {
    const radius = p.mode === 'hold' ? 26 + Math.sin(p.time / 700) * 3 : 8 + p.amount * 26;
    ditherArea(ctx, -36, -48, 72, 50, 0.38, C.gold, (x, y) => { const d = Math.hypot(x, (y + 23) * 1.7); return d < radius && d > radius - 3; });
    for (let i = 0; i < 8; i++) {
      if (p.mode === 'hold' && Math.floor(p.time / 350 + i) % 4 === 0) continue;
      const a = i * 2.399 + p.time / 9000, r = (17 + (i * 7 % 18)) * p.amount;
      rect(ctx, Math.cos(a) * r, -23 + Math.sin(a) * r * 0.6, 1, 1, i % 3 ? C.gold : C.bright);
    }
  }
}
function gpuSprite(ctx: CanvasRenderingContext2D, p: Pose): void {
  map(ctx, gpu, -13, -29);
  const slide = Math.round(p.blade);
  if (slide) {
    polygon(ctx, [{ x: -12, y: -19 }, { x: 4, y: -19 }, { x: 4 - slide, y: -19 + slide }, { x: -12 - slide, y: -19 + slide }], C.mid);
    rect(ctx, -13 - slide, -19 + slide, 19, 7, C.obsidian); rect(ctx, -12 - slide, -19 + slide, 17, 1, C.bright);
    for (let i = 0; i < 4; i++) { rect(ctx, -11 - slide + i * 4, -17 + slide, 3, 3, C.gold); rect(ctx, -10 - slide + i * 4, -16 + slide, 1, 1, C.obsidian); }
    rect(ctx, -12 - slide, -13 + slide, 17, 1, C.mid);
  }
  for (let i = 0; i < 8; i++) {
    const idle = i % 2 === 0 && Math.floor(p.time / (p.hover ? 90 : 700)) % 4 === i / 2;
    const lit = p.amount > 0 ? i < p.leds : idle;
    const loadColor = p.mode === 'hold' && Math.sin(p.time / 140 + i * 1.7) < -0.5 ? C.gold : C.bright;
    rect(ctx, 2, -23 + i * 2, 2, 1, lit ? loadColor : C.dim);
  }
  ring(ctx, 8, -16, 3, 4, C.obsidian);
  const fan = Math.floor(p.time / (p.hover || p.amount > 0 ? 90 : 700)) % 2;
  if (fan) { line(ctx, 6, -18, 10, -14, C.mid); line(ctx, 6, -14, 10, -18, C.mid); }
  else { line(ctx, 8, -19, 8, -13, C.gold); line(ctx, 6, -16, 10, -16, C.gold); }
  if (p.amount > 0.6) for (let i = 0; i < 5; i++) {
    const rise = (p.time / 90 + i * 5) % 16;
    rect(ctx, 8 + i % 3 * 2, -28 - rise, 1, 1, i % 2 ? C.gold : C.mid);
  }
}
function dogSprite(ctx: CanvasRenderingContext2D, p: Pose): void {
  ctx.save(); ctx.translate(Math.round(p.dogX), Math.round(p.dogY));
  const breath = p.mode === 'idle' || p.mode === 'hold' ? Math.floor(p.time / 900) % 2 : 0;
  const crouch = p.amount > 0.95 ? 2 : 0;
  // FL + RR and FR + RL alternate in diagonal pairs over exactly two cycles.
  const legs = [{ x: -9, depth: -3, pair: 1 }, { x: 7, depth: -3, pair: -1 }, { x: -7, depth: 0, pair: -1 }, { x: 10, depth: 0, pair: 1 }];
  for (const leg of legs) {
    const step = p.gait * leg.pair, kneeX = leg.x - 3 + step * 2, footX = leg.x + step * 3;
    const footY = leg.depth - Math.max(0, step) * 3;
    outlinedLink(ctx, leg.x, -12 + crouch, kneeX, -6 + crouch); outlinedLink(ctx, kneeX, -6 + crouch, footX, footY);
    rect(ctx, footX - 2, footY, 5, 2, C.obsidian); rect(ctx, footX - 1, footY, 3, 1, C.mid);
    if (p.mode === 'activate' && Math.abs(p.gait) < 0.3 && p.progress > 0.1) {
      rect(ctx, footX - 4, footY + 2, 1, 1, C.gold); rect(ctx, footX + 3, footY + 1, 1, 1, C.gold);
    }
  }
  map(ctx, dog, -14, -24 + breath + crouch);
  rect(ctx, -6, -23 + breath + crouch, 2, 1, Math.floor(p.time / 700) % 2 || p.hover ? C.bright : C.mid);
  if (p.hover) rect(ctx, 12, -16 + crouch, 2, 2, C.bright);
  if (p.mode === 'hold' || p.amount > 0.88) {
    const angle = p.time % 1400 / 1400 * Math.PI * 2;
    ring(ctx, 0, -22, 27, 13, C.gold, 0.22, angle);
    line(ctx, 0, -22, Math.cos(angle) * 27, -22 + Math.sin(angle) * 13, C.mid, 2);
  }
  ctx.restore();
}
function armsSprite(ctx: CanvasRenderingContext2D, p: Pose): void {
  map(ctx, table, -14, -10);
  const target = armTarget(p), lift = p.lift;
  rect(ctx, -3, -15 - lift, 6, 6, C.obsidian); rect(ctx, -2, -14 - lift, 4, 4, C.bright);
  for (const side of [-1, 1]) {
    const x0 = side * 12, elbowX = side * (13 - p.armReach * 3), elbowY = -28 + p.armReach * 5 - lift * 0.3;
    const tipX = side * target.x, tipY = target.y;
    rect(ctx, x0 - 3, -13, 7, 4, C.obsidian); rect(ctx, x0 - 2, -12, 5, 2, C.mid);
    outlinedLink(ctx, x0, -13, elbowX, elbowY); outlinedLink(ctx, elbowX, elbowY, tipX, tipY);
    rect(ctx, tipX - 2, tipY - 1, 5, 3, C.obsidian); rect(ctx, tipX - 1, tipY, 3, 1, C.gold);
    const gap = Math.round(target.gap);
    line(ctx, tipX - 2 - gap, tipY, tipX - 2 - gap, tipY + 3, C.gold);
    line(ctx, tipX + 2 + gap, tipY, tipX + 2 + gap, tipY + 3, C.gold);
  }
  if (p.mode === 'activate' && p.grip >= 0.9 && p.lift < 3) {
    line(ctx, -4, -19, 4, -19, C.bright); line(ctx, 0, -23, 0, -15, C.bright);
    drawText(ctx, 'GRASP OK', 0, -41, { size: 6, align: 'center' });
  }
  if (p.mode === 'hold' && Math.floor(p.time / 800) % 2) rect(ctx, 2, -14 - lift, 1, 1, C.gold);
}
function vrSprite(ctx: CanvasRenderingContext2D, p: Pose): void {
  diamond(ctx, 0, -1, 16, 6, C.obsidian); diamond(ctx, 0, -2, 14, 5, C.mid);
  rect(ctx, -3, -11, 6, 10, C.obsidian); rect(ctx, -2, -10, 4, 8, C.mid);
  const float = Math.round(p.amount * 4 + (p.mode === 'hold' ? Math.sin(p.time / 600) * 0.6 : 0));
  map(ctx, headset, -12, -21 - float);
  for (const side of [-1, 1]) {
    const x = side * 14, y = -12 - float;
    ring(ctx, x, y - 4, 3, 4, C.obsidian); ring(ctx, x, y - 4, 2, 3, C.gold);
    outlinedLink(ctx, x, y, x + side * Math.round(p.amount * 2), y + 6);
  }
  if (p.hover) line(ctx, -7, -16, 7, -16, C.bright, 2);
  if (p.amount > 0) {
    const height = Math.round(25 * p.amount), y0 = -23 - float;
    ditherArea(ctx, -24, y0 - height, 48, height, 0.22, C.gold, (x, y) => Math.abs(x) < 6 + (y0 - y) * 0.65);
    line(ctx, -6, y0, -6 - height * 0.65, y0 - height, C.mid, 2); line(ctx, 6, y0, 6 + height * 0.65, y0 - height, C.mid, 2);
    for (let i = 0; i < 3; i++) { const y = y0 - ((p.time / 180 + i * 7) % Math.max(1, height)); line(ctx, -9, y, 9, y, C.gold, 2); }
    if (Math.floor(p.time / 650) % 2) drawText(ctx, 'REC', 22, y0 - height, { size: 6, color: C.bright });
  }
}
function flagSprite(ctx: CanvasRenderingContext2D, p: Pose): void {
  diamond(ctx, 0, -1, 12 + (p.hover ? 2 : 0), 6 + (p.hover ? 1 : 0), p.hover ? C.bright : C.mid, 2);
  polygon(ctx, [{ x: -6, y: -3 }, { x: 0, y: -6 }, { x: 7, y: -3 }, { x: 0, y: 1 }], C.mid);
  const top = -30 - Math.round(p.amount * 5);
  rect(ctx, -2, top, 4, 30 + p.amount * 5, C.obsidian); rect(ctx, -1, top, 1, 31 + p.amount * 5, C.gold);
  const width = Math.round(4 + clamp(p.amount * 1.6) * 13), wave = Math.floor(p.time / 220) % 3;
  polygon(ctx, [{ x: 1, y: top + 1 }, { x: width / 2, y: top + 2 + wave }, { x: width, y: top + 1 }, { x: width - 2, y: top + 8 }, { x: width / 2, y: top + 10 + wave }, { x: 1, y: top + 9 }], C.gold);
  if (p.amount > 0) {
    for (let i = 0; i < 2; i++) {
      const radius = 12 + ((p.mode === 'hold' ? p.time / 65 : p.amount * 25) + i * 13) % 28;
      diamond(ctx, 0, 0, radius, radius / 2, C.gold, 2);
    }
    if (p.mode === 'activate') drawText(ctx, 'GOAL REACHED', 0, 18, { size: 6, align: 'center' });
    if (p.time % 1200 < 300) ring(ctx, 0, top, 6, 4, C.bright, 0.35, -2.5);
  }
}
export function drawHardware(ctx: CanvasRenderingContext2D, id: HardwareId, x: number, y: number, pose: Pose): void {
  ctx.save(); ctx.translate(Math.round(x), Math.round(y));
  // Opaque stippled grounding keeps the black outline legible on bright floor tiles.
  ditherArea(ctx, -18, -5, 36, 12, 0.7, C.obsidian, (px, py) => Math.abs(px) / 18 + Math.abs(py) / 6 < 1);
  if (pose.hover) diamond(ctx, 0, 0, 20, 10, C.bright);
  if (id === 'sensor') sensorSprite(ctx, pose);
  else if (id === 'gpu') gpuSprite(ctx, pose);
  else if (id === 'dog') dogSprite(ctx, pose);
  else if (id === 'arms') armsSprite(ctx, pose);
  else if (id === 'vr') vrSprite(ctx, pose);
  else flagSprite(ctx, pose);
  ctx.restore();
}
export function drawHatch(ctx: CanvasRenderingContext2D, x: number, y: number, open: number, hover: boolean): void {
  ctx.save(); ctx.translate(Math.round(x), Math.round(y));
  polygon(ctx, [{ x: 0, y: -9 }, { x: 18, y: 0 }, { x: 0, y: 9 }, { x: -18, y: 0 }], C.obsidian);
  diamond(ctx, 0, 0, 18, 9, hover ? C.gold : C.dim);
  if (open > 0) {
    for (let i = 1; i < 5; i++) { line(ctx, -13 + i * 2, i, 0, 7 + i, C.dim); line(ctx, 0, 7 + i, 13 - i * 2, i, C.dim); }
  }
  const lift = Math.round(open * 21);
  const points = [{ x: -17, y: 0 }, { x: 0, y: -9 }, { x: 17 - open * 6, y: -lift }, { x: -open * 6, y: 9 - lift }];
  polygon(ctx, points, C.obsidian);
  points.forEach((a, i) => { const b = points[(i + 1) % points.length]; line(ctx, a.x, a.y, b.x, b.y, hover ? C.gold : C.mid); });
  line(ctx, -5, 0 - lift / 2, 2, 3 - lift / 2, C.mid); rect(ctx, -2, 1 - lift / 2, 2, 1, C.gold);
  ctx.restore();
}
