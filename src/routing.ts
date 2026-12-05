import type { EntityId, Locale, Route } from './types/schema';

export const entityIds: EntityId[] = ['about', 'publications', 'projects', 'notes', 'contact'];
export function readPreference(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
export function writePreference(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Private browsing can disable storage. */ }
}
export function parseRoute(hash: string, savedLocale: string | null = null): Route {
  const parts = hash.replace(/^#\/?/, '').split('/');
  const explicit = parts[0] === 'en' || parts[0] === 'zh';
  const locale: Locale = explicit ? parts.shift() as Locale : savedLocale === 'zh' ? 'zh' : 'en';
  const entity = entityIds.includes(parts[0] as EntityId) ? parts[0] as EntityId : null;
  let article: string | null = null;
  try { article = entity && parts[1] ? decodeURIComponent(parts[1]) : null; } catch { /* Invalid URL falls back to the section. */ }
  return { locale, entity, article };
}
export function routeHash(route: Route): string {
  return `#/${route.locale}/${route.entity ?? ''}${route.entity && route.article ? `/${encodeURIComponent(route.article)}` : ''}`;
}
