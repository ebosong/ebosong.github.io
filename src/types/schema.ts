export type Locale = 'en' | 'zh';
export interface LocalizedText { en: string; zh: string }
export type EntityId = 'about' | 'publications' | 'projects' | 'notes' | 'contact';
export type HardwareId = 'sensor' | 'gpu' | 'dog' | 'arms' | 'vr' | 'flag';
export type EnginePhase =
  | 'BOARD_IDLE'
  | 'BOARD_PANNING'
  | 'ENTITY_ACTIVATING'
  | 'ENTITY_ACTIVE'
  | 'ARTICLE_READING'
  | 'ENTITY_RETURNING'
  | 'HATCH_OPENING'
  | 'DOG_ENTERING_HATCH'
  | 'DOG_EXITING_HATCH'
  | 'HATCH_CLOSING'
  | 'ABYSS_DESCENDING'
  | 'ABYSS_ACTIVE';
export interface Point { x: number; y: number }
export interface GridPoint { gx: number; gy: number }
export interface Route { locale: Locale; entity: EntityId | null; article: string | null }
export interface PublicationItem {
  id: string; title: LocalizedText; authors: string[]; highlightAuthor: string;
  venue: string; year: number; category: 'navigation' | 'vla';
  tldr: LocalizedText; abstract: LocalizedText; detailMarkdown?: LocalizedText;
  links: { arxiv?: string; project?: string; code?: string; pdf?: string }; bibtex: string;
}
export interface ProjectItem {
  id: string; domain: 'navigation' | 'vla'; title: LocalizedText; tagline: LocalizedText;
  year: string; tags: string[]; repoUrl?: string; demoUrl?: string; detailMarkdown: LocalizedText;
}
export interface NoteArticle {
  slug: string; title: LocalizedText; date: string; readMinutes: number; tags: string[];
  summary: LocalizedText; contentMarkdown: LocalizedText;
}
