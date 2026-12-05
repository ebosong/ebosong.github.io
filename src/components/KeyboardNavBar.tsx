import { useEffect, useRef } from 'react';
import type { EntityId, Locale } from '../types/schema';
import { labels, ui } from '../content/i18n';
import { entityIds } from '../routing';

export function KeyboardNavBar({ open, locale, active, onSelect, focusOnOpen }: { open: boolean; locale: Locale; active: EntityId | null; onSelect: (id: EntityId) => void; focusOnOpen: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (open && focusOnOpen) ref.current?.querySelector('button')?.focus(); }, [open, focusOnOpen]);
  return <nav id="piezas" ref={ref} aria-label={ui.indexLabel[locale]} hidden={!open}>
    <div className="index-caption">{ui.indexLabel[locale]} <span>01—05</span></div>
    {entityIds.map((id, index) => <button type="button" key={id} className={active === id ? 'current' : ''} onClick={() => onSelect(id)}><span className="nav-number">0{index + 1}</span>{labels[id][locale]}<span className="nav-mark" aria-hidden="true">+</span></button>)}
    <div className="index-shortcut">TAB / ENTER <span>ESC {locale === 'en' ? 'TO RETURN' : '返回'}</span></div>
  </nav>;
}
