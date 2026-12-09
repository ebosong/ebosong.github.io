import { useEffect, useMemo, useRef, useState } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import type { EntityId, Locale } from '../types/schema';
import { publications } from '../content/publications';
import { projects } from '../content/projects';
import { notes } from '../content/notes';
import { labels, ui } from '../content/i18n';

export function ArticleReader({ entity, id, locale, onBack }: { entity: EntityId; id: string; locale: Locale; onBack: () => void }) {
  const [raw, setRaw] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const paper = entity === 'publications' ? publications.find(p => p.id === id) : undefined;
  const project = entity === 'projects' ? projects.find(p => p.id === id) : undefined;
  const note = entity === 'notes' ? notes.find(n => n.slug === id) : undefined;
  const title = paper?.title[locale] ?? project?.title[locale] ?? note?.title[locale] ?? ui.notFound[locale];
  const markdown = paper ? `${paper.abstract[locale]}\n\n${paper.detailMarkdown?.[locale] ?? ''}` : project?.detailMarkdown[locale] ?? note?.contentMarkdown[locale] ?? '';
  const html = useMemo(() => DOMPurify.sanitize(marked.parse(markdown, { async: false }) as string), [markdown]);
  const hasImages = /<img\b/i.test(html);
  useEffect(() => { ref.current?.focus({ preventScroll: true }); if (ref.current) ref.current.scrollTop = 0; }, [id]);
  useEffect(() => {
    ref.current?.querySelectorAll<HTMLAnchorElement>('.markdown a').forEach(a => { if (a.origin !== location.origin) { a.target = '_blank'; a.rel = 'noopener noreferrer'; } });
    ref.current?.querySelectorAll<HTMLImageElement>('.markdown img').forEach(img => { img.tabIndex = 0; img.setAttribute('role', 'button'); img.setAttribute('aria-label', `${ui.raw[locale]}: ${img.alt}`); });
  }, [html, locale]);
  return <article id="articulo" className={raw ? 'raw-color' : ''} ref={ref} tabIndex={-1} aria-labelledby="article-title">
    <div className="article-inner"><div className="reader-toolbar"><button type="button" className="pixel-button" onClick={onBack}>{ui.back[locale]}</button><span>{labels[entity][locale]}</span>{hasImages && <button type="button" className="pixel-button" aria-pressed={raw} onClick={() => setRaw(!raw)}>{raw ? ui.gold[locale] : ui.raw[locale]}</button>}</div>
      <div className="article-meta">
        {paper
          ? paper.venue === 'Under Review'
            ? locale === 'en'
              ? 'UNDER REVIEW · ANONYMIZED SUMMARY'
              : '审稿中 · 匿名合规摘要'
            : `${paper.venue} ${paper.year}`
          : project
            ? `${project.domain.toUpperCase()} / ${project.year}`
            : note
              ? `${note.date} / ${note.readMinutes} ${ui.minute[locale]}`
              : ''}
      </div>
      <h1 id="article-title">{title}</h1>
      {project && (project.repoUrl || project.demoUrl) && <div className="inline-links">{project.repoUrl && <a href={project.repoUrl} target="_blank" rel="noreferrer">Code</a>}{project.demoUrl && <a href={project.demoUrl} target="_blank" rel="noreferrer">Demo</a>}</div>}
      <div className="markdown" onClick={event => { if ((event.target as HTMLElement).tagName === 'IMG') setRaw(!raw); }} onKeyDown={event => { if ((event.target as HTMLElement).tagName === 'IMG' && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); setRaw(!raw); } }} dangerouslySetInnerHTML={{ __html: html }} />
      <button type="button" className="text-button reader-bottom-back" onClick={onBack}>{ui.back[locale]}</button>
    </div>
  </article>;
}
