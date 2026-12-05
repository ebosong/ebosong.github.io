import { COLORS } from './constants';

const cache = new Map<string, HTMLCanvasElement>();

export function clearTextCache(): void {
  cache.clear();
}

/**
 * Renders 1-bit hard-binarized pixel text (strictly alpha 0 or 255) and tightly crops
 * empty vertical/horizontal margins so labels and headings have zero dead whitespace.
 * Uses Silkscreen at exact multiples of 8px for Latin text (preventing glyph distortion)
 * and clean sans-serif binarization for CJK characters.
 */
export function pixelText(text: string, size = 8, color: string = COLORS.gold): HTMLCanvasElement {
  const isCjk = /[\u3400-\u9fff]/.test(text);
  // Silkscreen's native pixel grid is 8px multiples; CJK needs >= 12px for crisp strokes.
  const effectiveSize = isCjk ? Math.max(12, size) : size >= 14 ? 16 : 8;
  const key = `${text}:${effectiveSize}:${color}`;
  const found = cache.get(key);
  if (found) return found;

  const probe = document.createElement('canvas');
  const pCtx = probe.getContext('2d', { willReadFrequently: true })!;
  const font = isCjk
    ? `600 ${effectiveSize}px "Fusion Pixel", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif`
    : `400 ${effectiveSize}px Silkscreen, monospace`;

  pCtx.font = font;
  const measured = Math.ceil(pCtx.measureText(text).width);
  const rawW = Math.max(4, measured + 8);
  const rawH = Math.ceil(effectiveSize * 1.8) + 4;
  probe.width = rawW;
  probe.height = rawH;

  pCtx.font = font;
  pCtx.textBaseline = 'top';
  pCtx.fillStyle = color;
  pCtx.fillText(text, 2, 2);

  const img = pCtx.getImageData(0, 0, rawW, rawH);
  const hex = color.replace('#', '');
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  const threshold = isCjk ? 102 : 112;

  let minX = rawW, minY = rawH, maxX = -1, maxY = -1;
  for (let y = 0; y < rawH; y++) {
    for (let x = 0; x < rawW; x++) {
      const idx = (y * rawW + x) * 4;
      const solid = img.data[idx + 3] >= threshold;
      img.data[idx] = solid ? r : 0;
      img.data[idx + 1] = solid ? g : 0;
      img.data[idx + 2] = solid ? b : 0;
      img.data[idx + 3] = solid ? 255 : 0;
      if (solid) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  pCtx.putImageData(img, 0, 0);

  const out = document.createElement('canvas');
  if (maxX >= minX && maxY >= minY) {
    const cropW = maxX - minX + 1;
    const cropH = maxY - minY + 1;
    out.width = cropW;
    out.height = cropH;
    const oCtx = out.getContext('2d')!;
    oCtx.imageSmoothingEnabled = false;
    oCtx.drawImage(probe, minX, minY, cropW, cropH, 0, 0, cropW, cropH);
  } else {
    out.width = 1;
    out.height = 1;
  }

  if (cache.size > 240) cache.delete(cache.keys().next().value!);
  cache.set(key, out);
  return out;
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: { size?: number; color?: string; align?: 'left' | 'center' | 'right'; background?: boolean } = {},
): void {
  const sprite = pixelText(text, options.size ?? 8, options.color ?? COLORS.gold);
  const sx = Math.round(x - (options.align === 'center' ? sprite.width / 2 : options.align === 'right' ? sprite.width : 0));
  const sy = Math.round(y);
  if (options.background) {
    ctx.fillStyle = COLORS.obsidian;
    ctx.fillRect(sx - 3, sy - 2, sprite.width + 6, sprite.height + 4);
  }
  ctx.drawImage(sprite, sx, sy);
}
