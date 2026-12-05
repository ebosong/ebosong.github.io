import { useEffect, useState } from 'react';
import type { SynthAudio } from '../engine/audio';

export function revealText(): void { window.dispatchEvent(new Event('lab:reveal')); }
export function TypewriterBlock({ text, audio }: { text: string; audio?: SynthAudio }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [visible, setVisible] = useState(reduced ? text.length : 0);
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let cursor = motion.matches ? text.length : 0;
    setVisible(cursor);
    const advance = () => {
      // English reveals a word; Chinese reveals one character every 18 ms.
      const word = /^[\x00-\x7F]/.test(text.slice(cursor)) ? text.slice(cursor).match(/^\S*\s*/)?.[0].length || 1 : 1;
      cursor = Math.min(text.length, cursor + word); setVisible(cursor); audio?.playTypeTick();
      if (cursor >= text.length) clearInterval(timer);
    };
    const timer = window.setInterval(advance, 18);
    const reveal = () => { cursor = text.length; setVisible(cursor); clearInterval(timer); };
    const onMotion = () => { if (motion.matches) reveal(); };
    window.addEventListener('lab:reveal', reveal); motion.addEventListener('change', onMotion);
    if (motion.matches) reveal();
    return () => { clearInterval(timer); window.removeEventListener('lab:reveal', reveal); motion.removeEventListener('change', onMotion); };
  }, [text, audio]);
  return <span className="typewriter"><span className="sr-only">{text}</span><span aria-hidden="true">{text.slice(0, visible)}<span className="unrevealed">{text.slice(visible)}</span></span></span>;
}
