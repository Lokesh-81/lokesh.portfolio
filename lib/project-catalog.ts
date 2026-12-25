import { initialProjectsData } from './firebase';
import type { ProjectItem } from './portfolio-types';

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
  // Normalize only L.O.K on both stored records and appended defaults.
  return merged.map((item, index) => {
    const isLok = item.id === 'lok-password-manager' || normalizeUrl(item.liveUrl) === 'https://lok-snowy.vercel.app';
    return {
      ...item,
      ...(isLok && item.category === 'Cybersecurity · Full-Stack Web Application' ? {
        category: 'Full Stack Applications',
        tagline: item.tagline === 'Private, secure, cinematic credential management.' ? 'A simple password manager for organizing digital credentials.' : item.tagline,
        description: item.description.replace('L.O.K is a modern, security-focused password manager designed to securely store, organize, and manage digital credentials.', 'L.O.K is a password manager designed to store, organize, and manage digital credentials.'),
      } : {}),
      name: item.name || item.title || 'Untitled Project',
      title: item.title || item.name || 'Untitled Project',
      display_order: item.display_order ?? item.sortOrder ?? item.order ?? index + 1,
      sortOrder: item.sortOrder ?? item.display_order ?? item.order ?? index + 1,
    };
  }).sort((a,b) => a.display_order - b.display_order);
}
