import { initialProjectsData, type ProjectItem } from './firebase';

/** Keep explicitly shipped portfolio projects when a nonempty database or stale cache wins. */
export function mergeRequiredProjects(items: readonly ProjectItem[]): ProjectItem[] {
  const merged = [...items];
  const normalizeUrl = (url?: string) => (url || '').trim().toLowerCase().replace(/\/+$/, '');
  for (const id of ['old-letters', 'lok-password-manager']) {
    const seed = initialProjectsData.find(item => item.id === id);
    if (!seed) continue;
    const exists = merged.some(item =>
      item.id === seed.id ||
      (seed.liveUrl && normalizeUrl(item.liveUrl) === normalizeUrl(seed.liveUrl)) ||
      (item.name || item.title || '').trim().toLowerCase() === seed.name.trim().toLowerCase()
    );
    if (!exists) merged.push(seed);
  }
  return merged.map((item, index) => ({
    ...item,
    name: item.name || item.title || 'Untitled Project',
    title: item.title || item.name || 'Untitled Project',
    display_order: item.display_order ?? item.sortOrder ?? item.order ?? index + 1,
    sortOrder: item.sortOrder ?? item.display_order ?? item.order ?? index + 1,
  })).sort((a,b) => a.display_order - b.display_order);
}
