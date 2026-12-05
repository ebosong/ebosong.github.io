import { COLORS } from './constants';

const cache = new Map<string, HTMLCanvasElement>();
export function clearTextCache(): void { cache.clear(); }
export function pixelText(text: string, size = 12, color: string = COLORS.gold): HTMLCanvasElement {
  const key = `${text}:${size}:${color}`;
  const found = cache.get(key); if (found) return found;
  const canvas = document.createElement('canvas');
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const font = `${size}px ${/[\u3400-\u9fff]/.test(text) ? '"Fusion Pixel", SimSun, monospace' : 'Silkscreen, monospace'}`;
  c.font = font;
  canvas.width = Math.max(1, Math.ceil(c.measureText(text).width) + 2); canvas.height = Math.ceil(size * 1.65);
  c.font = font; c.textBaseline = 'top'; c.fillStyle = color; c.fillText(text, 1, 1);
  const data = c.getImageData(0, 0, canvas.width, canvas.height);
  const hex = color.replace('#', '');
  const rgb = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
  for (let i = 0; i < data.data.length; i += 4) {
    const alpha = data.data[i + 3] >= 115 ? 255 : 0;
    data.data[i] = alpha ? rgb[0] : 0; data.data[i + 1] = alpha ? rgb[1] : 0; data.data[i + 2] = alpha ? rgb[2] : 0; data.data[i + 3] = alpha;
  }
  c.putImageData(data, 0, 0);
  // Telemetry is dynamic: bound the cache instead of retaining every timestamp.
  if (cache.size > 220) cache.delete(cache.keys().next().value!);
  cache.set(key, canvas); return canvas;
}
export function drawText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, options: { size?: number; color?: string; align?: 'left' | 'center' | 'right'; background?: boolean } = {}): void {
  const sprite = pixelText(text, options.size ?? 12, options.color ?? COLORS.gold);
  const sx = Math.round(x - (options.align === 'center' ? sprite.width / 2 : options.align === 'right' ? sprite.width : 0));
  if (options.background) { ctx.fillStyle = COLORS.obsidian; ctx.fillRect(sx - 4, Math.round(y) - 2, sprite.width + 8, sprite.height + 1); }
  ctx.drawImage(sprite, sx, Math.round(y));
}
