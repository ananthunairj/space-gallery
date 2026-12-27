import { environment } from '../../environments/environment';

/**
 * Resolves static assets through an optional CDN base URL when configured,
 * falling back cleanly to the same-origin path.
 */
export function resolveAssetUrl(assetPath: string): string {
  if (!assetPath || /^https?:\/\//i.test(assetPath) || assetPath.startsWith('data:')) {
    return assetPath;
  }
  const base = (environment.api as { cdnBaseUrl?: string }).cdnBaseUrl?.trim().replace(/\/+$/, '');
  if (!base) {
    return assetPath;
  }
  const cleanPath = assetPath.replace(/^\/+/, '');
  return `${base}/${cleanPath}`;
}
