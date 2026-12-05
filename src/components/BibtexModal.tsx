import { useEffect, useRef, useState } from 'react';
import type { Locale, PublicationItem } from '../types/schema';
import { ui } from '../content/i18n';
import { copyText } from '../utils';

export function BibtexModal({ paper, locale, onClose }: { paper: PublicationItem; locale: Locale; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<'copy' | 'copied' | 'copyFailed'>('copy');
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; ref.current?.showModal(); return () => { previous?.focus(); }; }, []);
  return <dialog ref={ref} className="bibtex-dialog" aria-labelledby="bibtex-title" onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="dialog-header"><h2 id="bibtex-title">BibTeX</h2><button type="button" onClick={onClose} aria-label={ui.close[locale]}>×</button></div>
    <p className="meta">{paper.venue} {paper.year}</p><pre tabIndex={0}>{paper.bibtex}</pre>
    <div className="dialog-actions"><button type="button" className="pixel-button" onClick={() => { void copyText(paper.bibtex).then(ok => setStatus(ok ? 'copied' : 'copyFailed')); }}>{ui.copy[locale]}</button><span role="status">{status !== 'copy' ? ui[status][locale] : ''}</span></div>
  </dialog>;
}
