import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { profile } from './src/content/profile';
import { publications } from './src/content/publications';
import { projects } from './src/content/projects';
import { notes } from './src/content/notes';
import { contact } from './src/content/contact';

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
export default defineConfig({
  plugins: [react(), {
    name: 'content-derived-metadata',
    transformIndexHtml(html) {
      const description = profile.description.en.trim() || `${profile.name.en} — ${profile.welcome.en}`;
      const sections = [
        profile.description.en.trim() || profile.affiliation.en.trim()
          ? `<h2>About Me</h2>${profile.description.en.trim() ? `<p>${escape(profile.description.en)}</p>` : ''}${profile.affiliation.en.trim() ? `<p>${escape(profile.affiliation.en)}</p>` : ''}`
          : '',
        publications.length > 0
          ? `<h2>Publications</h2><ul>${publications.map(p => `<li>${escape(p.title.en)} — ${p.venue === 'Under Review' ? 'Under Review' : `${escape(p.venue)} ${p.year}`}</li>`).join('')}</ul>`
          : '',
        projects.length > 0
          ? `<h2>Projects</h2>${projects.map(p => `<p>${escape(p.title.en)}: ${escape(p.tagline.en)}</p>`).join('')}`
          : '',
        notes.length > 0
          ? `<h2>Blogs &amp; Notes</h2>${notes.map(n => `<h3>${escape(n.title.en)}</h3><p>${escape(n.summary.en)}</p>`).join('')}`
          : '',
        contact.invitation.en.trim() || contact.email.trim()
          ? `<h2>Contact</h2>${contact.invitation.en.trim() ? `<p>${escape(contact.invitation.en)}</p>` : ''}${contact.email.trim() ? `<p>${escape(contact.email)}</p>` : ''}`
          : '',
      ].filter(Boolean).join('');
      const fallback = `<main><h1>${escape(profile.name.en)} — ${escape(profile.role.en)}</h1><p>${escape(profile.welcome.en)}</p>${sections}<p>Enable JavaScript for the interactive laboratory.</p></main>`;
      return html.replace(/<title>.*?<\/title>/, `<title>${escape(profile.name.en)} — ${escape(profile.role.en)}</title>`)
        .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escape(description)}" />`)
        .replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript><style>html,body{height:auto!important;overflow:auto!important}#root{display:none}</style>${fallback}</noscript>`);
    },
  }],
  base: process.env.VITE_BASE_PATH || './',
});
