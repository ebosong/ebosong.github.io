import { useEffect, useRef, useState } from 'react';
import type { EntityId, Locale, PublicationItem } from '../types/schema';
import type { SynthAudio } from '../engine/audio';
import { labels, ui } from '../content/i18n';
import { profile } from '../content/profile';
import { publications } from '../content/publications';
import { projects } from '../content/projects';
import { notes } from '../content/notes';
import { contact } from '../content/contact';
import { copyText, downloadCv } from '../utils';
import { routeHash } from '../routing';
import { PixelHeadingCanvas } from './PixelHeadingCanvas';
import { revealText, TypewriterBlock } from './TypewriterBlock';

interface Props {
  entity: EntityId;
  locale: Locale;
  audio: SynthAudio;
  onArticle: (id: string) => void;
  onSection: (id: EntityId) => void;
  onBibtex: (paper: PublicationItem) => void;
}

export function RotuloPanel({ entity, locale, audio, onArticle, onSection, onBibtex }: Props) {
  const [filter, setFilter] = useState<'all' | 'navigation' | 'vla'>('all');
  const [copyStatus, setCopyStatus] = useState<'copy' | 'copied' | 'copyFailed'>('copy');
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, [entity]);

  const articleLink = (id: string) => routeHash({ locale, entity, article: id });
  const selectArticle = (event: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      onArticle(id);
    }
  };

  const filteredPublications = publications.filter(p => filter === 'all' || p.category === filter);
  const filteredProjects = projects.filter(p => filter === 'all' || p.domain === filter);

  const hasAboutContent =
    Boolean(profile.description[locale].trim()) ||
    Boolean(profile.affiliation[locale].trim()) ||
    profile.interests.length > 0 ||
    profile.timeline.length > 0 ||
    Boolean(profile.cvUrl);

  const hasContactContent =
    Boolean(contact.invitation[locale].trim()) ||
    Boolean(contact.email.trim()) ||
    contact.links.length > 0;

  return (
    <section id="rotulo" className="body" ref={panel} tabIndex={-1} aria-label={labels[entity][locale]} onClick={revealText}>
      <div className="section-eyebrow">
        <span>{locale === 'en' ? 'RESEARCH LOG' : '研究档案'}</span>
        <span>/{String(['about', 'publications', 'projects', 'notes', 'contact'].indexOf(entity) + 1).padStart(2, '0')}</span>
      </div>
      <PixelHeadingCanvas text={labels[entity][locale]} />

      {((entity === 'publications' && publications.length > 0) || (entity === 'projects' && projects.length > 0)) && (
        <div className="filters" role="group" aria-label={locale === 'en' ? 'Research category' : '研究分类'}>
          {(['all', 'navigation', 'vla'] as const).map(value => (
            <button
              type="button"
              key={value}
              aria-pressed={value === filter}
              className={value === filter ? 'selected' : ''}
              onClick={() => setFilter(value)}
            >
              {ui[value][locale]}
            </button>
          ))}
        </div>
      )}

      {entity === 'about' && (
        hasAboutContent ? (
          <>
            {profile.description[locale].trim() && (
              <p className="lead">
                <TypewriterBlock text={profile.description[locale]} audio={audio} />
              </p>
            )}
            {profile.affiliation[locale].trim() && <p className="affiliation">{profile.affiliation[locale]}</p>}
            {profile.interests.length > 0 && (
              <ul className="research-tags">
                {profile.interests.map(interest => (
                  <li key={interest}>{interest}</li>
                ))}
              </ul>
            )}
            {profile.timeline.length > 0 && (
              <ol className="timeline">
                {profile.timeline.map(item => (
                  <li key={item.period}>
                    <time>{item.period}</time>
                    <div>
                      <strong>{item.title[locale]}</strong>
                      <span>{item.place[locale]}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
            {(profile.cvUrl || publications.length > 0) && (
              <div className="about-actions">
                {profile.cvUrl && (
                  <button type="button" className="pixel-button" onClick={downloadCv}>
                    {ui.cv[locale]}
                  </button>
                )}
                {publications.length > 0 && (
                  <button type="button" className="text-button" onClick={() => onSection('publications')}>
                    {ui.papers[locale]}
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="empty-state">{ui.emptyAbout[locale]}</p>
        )
      )}

      {entity === 'publications' && (
        filteredPublications.length > 0 ? (
          <ul className="entry-list spotlight-list">
            {filteredPublications.map(p => {
              const externalLinks = Object.entries(p.links).filter(([, url]) => Boolean(url));
              const hasBibtex = Boolean(p.bibtex.trim());
              const venueBadge =
                p.venue === 'Under Review'
                  ? locale === 'en' ? '[UNDER REVIEW]' : '[审稿中]'
                  : `[${p.venue} ${p.year}]`;
              return (
                <li key={p.id}>
                  <div className="entry-meta">
                    <span>{venueBadge}</span>
                    <span>{p.category === 'vla' ? 'VLA' : 'NAVIGATION'}</span>
                  </div>
                  <h2>
                    {p.detailMarkdown?.[locale] ? (
                      <a href={articleLink(p.id)} onClick={event => selectArticle(event, p.id)}>
                        <TypewriterBlock text={p.title[locale]} audio={audio} />
                      </a>
                    ) : (
                      <TypewriterBlock text={p.title[locale]} audio={audio} />
                    )}
                  </h2>
                  <p className="authors">
                    {p.authors.map((author, i) => (
                      <span key={author}>
                        {i > 0 ? ', ' : ''}
                        {author === p.highlightAuthor ? <strong>{author}</strong> : author}
                      </span>
                    ))}
                  </p>
                  <p className="entry-summary">{p.tldr[locale]}</p>
                  {(externalLinks.length > 0 || hasBibtex) && (
                    <div className="inline-links">
                      {externalLinks.map(([label, url]) => (
                        <a key={label} href={url} target="_blank" rel="noreferrer">
                          {label === 'arxiv' ? 'arXiv' : label === 'pdf' ? 'PDF' : label.charAt(0).toUpperCase() + label.slice(1)}
                        </a>
                      ))}
                      {hasBibtex && (
                        <button type="button" onClick={() => onBibtex(p)}>
                          BibTeX
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="empty-state">{ui.emptyPublications[locale]}</p>
        )
      )}

      {entity === 'projects' && (
        filteredProjects.length > 0 ? (
          <ul className="entry-list project-list spotlight-list">
            {filteredProjects.map((p, i) => (
              <li key={p.id}>
                <span className="project-number" aria-hidden="true">
                  {String(i + 1).padStart(2, '0')}
                </span>
                <div>
                  <div className="entry-meta">
                    <span>
                      {p.domain === 'vla'
                        ? locale === 'en' ? 'VLA / SYSTEMS' : 'VLA / 智能系统'
                        : locale === 'en' ? 'EMBODIED NAVIGATION' : '具身导航'}
                    </span>
                    <time>{p.year}</time>
                  </div>
                  <h2>
                    {p.detailMarkdown?.[locale] ? (
                      <a href={articleLink(p.id)} onClick={event => selectArticle(event, p.id)}>
                        <TypewriterBlock text={p.title[locale]} audio={audio} />
                      </a>
                    ) : (
                      <TypewriterBlock text={p.title[locale]} audio={audio} />
                    )}
                  </h2>
                  <p className="entry-summary">
                    <TypewriterBlock text={p.tagline[locale]} audio={audio} />
                  </p>
                  <div className="entry-tags">{p.tags.join(' / ')}</div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-state">{ui.emptyProjects[locale]}</p>
        )
      )}

      {entity === 'notes' && (
        notes.length > 0 ? (
          <ul className="entry-list spotlight-list">
            {notes.map(note => (
              <li key={note.slug}>
                <div className="entry-meta">
                  <time>{note.date}</time>
                  <span>
                    {note.readMinutes} {ui.minute[locale]}
                  </span>
                </div>
                <h2>
                  <a href={articleLink(note.slug)} onClick={event => selectArticle(event, note.slug)}>
                    <TypewriterBlock text={note.title[locale]} audio={audio} />
                  </a>
                </h2>
                <p className="entry-summary">{note.summary[locale]}</p>
                <div className="entry-tags">{note.tags.join(' / ')}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-state">{ui.emptyNotes[locale]}</p>
        )
      )}

      {entity === 'contact' && (
        hasContactContent ? (
          <>
            {contact.invitation[locale].trim() && (
              <p className="lead">
                <TypewriterBlock text={contact.invitation[locale]} audio={audio} />
              </p>
            )}
            {contact.email.trim() && (
              <div className="email-row">
                <button
                  type="button"
                  className="email-button"
                  onClick={() => {
                    void copyText(contact.email).then(ok => setCopyStatus(ok ? 'copied' : 'copyFailed'));
                  }}
                >
                  {contact.email}
                </button>
                <span className="copy-feedback" role="status">
                  {ui[copyStatus][locale]}
                </span>
              </div>
            )}
            {contact.links.length > 0 && (
              <ul className="contact-links spotlight-list">
                {contact.links.map(link => (
                  <li key={link.label}>
                    <a href={link.url} target="_blank" rel="noreferrer">
                      <span>{link.label}</span>
                      <span aria-hidden="true">↗</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="empty-state">{ui.emptyContact[locale]}</p>
        )
      )}

      <button type="button" className="sr-only focus-visible-skip" onClick={revealText}>
        {ui.skip[locale]}
      </button>
    </section>
  );
}
