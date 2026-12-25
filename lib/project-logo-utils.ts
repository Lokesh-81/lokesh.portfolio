export const PROJECT_LOGO_MAX_BYTES = 5 * 1024 * 1024;
export const PROJECT_LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export function normalizeProjectLogoUrl(value?: string): string {
  const input = value?.trim() || '';
  if (!input) return '';
  try {
    const url = new URL(input);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function getProjectInitials(name: string): string {
  const letters = name.trim().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (letters.length > 1 ? letters.map(word => word[0]).slice(0, 2).join('') : (letters[0] || 'P').slice(0, 2)).toUpperCase();
}

export async function validateProjectLogo(file: Pick<File, 'type' | 'size' | 'slice'>): Promise<void> {
  if (!PROJECT_LOGO_TYPES.includes(file.type as typeof PROJECT_LOGO_TYPES[number])) throw new Error('Use PNG, JPEG or WebP.');
  if (!file.size || file.size > PROJECT_LOGO_MAX_BYTES) throw new Error('Choose an image smaller than 5 MB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const png = bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((byte,index) => bytes[index] === byte);
  const jpeg = bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const webp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP';
  if (!((file.type === 'image/png' && png) || (file.type === 'image/jpeg' && jpeg) || (file.type === 'image/webp' && webp))) throw new Error('This file does not match the selected image type.');
}
