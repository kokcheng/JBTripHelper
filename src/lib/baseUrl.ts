/**
 * Builds an asset or snapshot URL that respects Vite's configured base path
 * (e.g., "/" locally or "/JBTripHelper/" on GitHub Pages project sites).
 */
export function buildBasePathUrl(
  relativePath: string,
  baseUrl: string = import.meta.env.BASE_URL ?? '/',
): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const cleanRelative = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanRelative}`;
}

export function getSnapshotUrl(baseUrl?: string): string {
  return buildBasePathUrl('data/snapshot.json', baseUrl);
}

export function getSampleSnapshotUrl(baseUrl?: string): string {
  return buildBasePathUrl('data/snapshot.sample.json', baseUrl);
}
