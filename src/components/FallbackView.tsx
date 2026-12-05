import type { Locale } from '../types/schema';
import { profile } from '../content/profile';
import { publications } from '../content/publications';
import { projects } from '../content/projects';
import { notes } from '../content/notes';
import { contact } from '../content/contact';
import { labels } from '../content/i18n';

export function FallbackView({ locale, visible = false }: { locale: Locale; visible?: boolean }) {
  return <main className={visible ? 'fallback-view' : 'sr-only'} aria-hidden={!visible}>
    <h1>{profile.name[locale]} — {profile.role[locale]}</h1><section><h2>{labels.about[locale]}</h2><p>{profile.description[locale]}</p><p>{profile.affiliation[locale]}</p></section>
    <section><h2>{labels.publications[locale]}</h2><ul>{publications.map(p => <li key={p.id}>{p.title[locale]} — {p.venue} {p.year}</li>)}</ul></section>
    <section><h2>{labels.projects[locale]}</h2>{projects.map(p => <p key={p.id}>{p.title[locale]} — {p.tagline[locale]}</p>)}</section>
    <section><h2>{labels.notes[locale]}</h2>{notes.map(n => <p key={n.slug}>{n.title[locale]} — {n.summary[locale]}</p>)}</section>
    <section><h2>{labels.contact[locale]}</h2><p>{contact.invitation[locale]}</p><p>{contact.email}</p></section>
  </main>;
}
