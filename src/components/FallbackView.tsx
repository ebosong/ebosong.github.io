import type { Locale } from '../types/schema';
import { profile } from '../content/profile';
import { publications } from '../content/publications';
import { projects } from '../content/projects';
import { notes } from '../content/notes';
import { contact } from '../content/contact';
import { labels, ui } from '../content/i18n';

export function FallbackView({ locale, visible = false }: { locale: Locale; visible?: boolean }) {
  return (
    <main className={visible ? 'fallback-view' : 'sr-only'} aria-hidden={!visible}>
      <h1>{profile.name[locale]} — {profile.role[locale]}</h1>
      <section>
        <h2>{labels.about[locale]}</h2>
        {profile.description[locale] ? <p>{profile.description[locale]}</p> : <p>{ui.emptyAbout[locale]}</p>}
        {profile.affiliation[locale] && <p>{profile.affiliation[locale]}</p>}
      </section>
      <section>
        <h2>{labels.publications[locale]}</h2>
        {publications.length > 0 ? (
          <ul>{publications.map(p => <li key={p.id}>{p.title[locale]} — {p.venue === 'Under Review' ? (locale === 'en' ? 'Under Review' : '审稿中') : `${p.venue} ${p.year}`}</li>)}</ul>
        ) : (
          <p>{ui.emptyPublications[locale]}</p>
        )}
      </section>
      <section>
        <h2>{labels.projects[locale]}</h2>
        {projects.length > 0 ? (
          projects.map(p => <p key={p.id}>{p.title[locale]} — {p.tagline[locale]}</p>)
        ) : (
          <p>{ui.emptyProjects[locale]}</p>
        )}
      </section>
      <section>
        <h2>{labels.notes[locale]}</h2>
        {notes.length > 0 ? (
          notes.map(n => <p key={n.slug}>{n.title[locale]} — {n.summary[locale]}</p>)
        ) : (
          <p>{ui.emptyNotes[locale]}</p>
        )}
      </section>
      <section>
        <h2>{labels.contact[locale]}</h2>
        {contact.invitation[locale] && <p>{contact.invitation[locale]}</p>}
        {contact.email ? <p>{contact.email}</p> : !contact.invitation[locale] && <p>{ui.emptyContact[locale]}</p>}
      </section>
    </main>
  );
}
