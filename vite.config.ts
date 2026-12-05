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
      const fallback = `<main><h1>${escape(profile.name.en)} — ${escape(profile.role.en)}</h1>${profile.exampleContent ? '<p>Illustrative portfolio content. Replace with your own research.</p>' : ''}<h2>About Me</h2><p>${escape(profile.description.en)}</p><p>${escape(profile.affiliation.en)}</p><h2>Publications</h2><ul>${publications.map(p => `<li>${escape(p.title.en)} — ${escape(p.venue)} ${p.year}</li>`).join('')}</ul><h2>Projects</h2>${projects.map(p => `<p>${escape(p.title.en)}: ${escape(p.tagline.en)}</p>`).join('')}<h2>Blogs &amp; Notes</h2>${notes.map(n => `<h3>${escape(n.title.en)}</h3><p>${escape(n.summary.en)}</p>`).join('')}<h2>Contact</h2><p>${escape(contact.invitation.en)}</p><p>${escape(contact.email)}</p><p>Enable JavaScript for the complete bilingual, interactive laboratory.</p></main>`;
      return html.replace(/<title>.*?<\/title>/, `<title>${escape(profile.name.en)} — ${escape(profile.role.en)}</title>`)
        .replace(/<meta name="description" content="[^"]*"\s*\/>/, `<meta name="description" content="${escape(profile.description.en)}" />`)
        .replace(/<noscript>[\s\S]*?<\/noscript>/, `<noscript><style>html,body{height:auto!important;overflow:auto!important}#root{display:none}</style>${fallback}</noscript>`);
    },
  }],
  base: process.env.VITE_BASE_PATH || './',
});
