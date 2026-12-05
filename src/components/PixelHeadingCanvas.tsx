import { useEffect, useRef } from 'react';
import { pixelText } from '../engine/pixelText';

export function PixelHeadingCanvas({ text }: { text: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let alive = true;
    const draw = () => {
      if (!alive || !ref.current) return;
      // Use crisp native 16px Silkscreen grid for Latin headings (zero blurry serif curves!) & crisp binary CJK for zh
      const sprite = pixelText(text, 16, undefined, 'pixel');
      const canvas = ref.current;
      canvas.width = sprite.width;
      canvas.height = sprite.height;
      canvas.style.width = `${sprite.width * 2}px`;
      canvas.style.height = `${sprite.height * 2}px`;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(sprite, 0, 0);
    };
    draw();
    void document.fonts.ready.then(draw);
    return () => { alive = false; };
  }, [text]);
  return (
    <h1 className="pixel-heading" aria-label={text}>
      <canvas key={text} ref={ref} aria-hidden="true" />
    </h1>
  );
}
