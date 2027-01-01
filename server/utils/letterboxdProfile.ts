export function normalizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/&amp;/g, '&');
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return null;
}

export function classifyLetterboxdPosterSource(rawUrl: string): 'letterboxd-custom' | 'letterboxd' {
  const lower = rawUrl.toLowerCase();
  if (lower.includes('/alternative-poster/') || lower.includes('custom-poster')) {
    return 'letterboxd-custom';
  }
  return 'letterboxd';
}
