import { ASSET_URLS, type AssetKey } from '../shared/constants.ts';

interface CachedAsset {
  buffer: Buffer;
  contentType: string;
  fetchedAt: number;
}

const assetCache = new Map<AssetKey, CachedAsset>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function isValidAssetKey(key: string): key is AssetKey {
  return Object.prototype.hasOwnProperty.call(ASSET_URLS, key);
}

/**
 * Fetches an allowlisted image asset (only the 10 hardcoded i.ibb.co URLs)
 * and caches it in memory so canvas previews and PDF generation work
 * without CORS taint or repeated upstream requests.
 */
export async function fetchAllowlistedAsset(key: AssetKey): Promise<CachedAsset> {
  const existing = assetCache.get(key);
  if (existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }

  const targetUrl = ASSET_URLS[key];
  const parsed = new URL(targetUrl);
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'i.ibb.co') {
    throw new Error('Blocked non-allowlisted asset URL');
  }

  const response = await fetch(targetUrl, {
    headers: {
      'User-Agent': 'DNACeleste-Server/1.0',
      Accept: 'image/webp,image/png,image/jpeg,*/*;q=0.8',
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`Upstream asset fetch failed (${response.status}) for ${key}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const contentType = response.headers.get('content-type') || 'image/webp';
  const entry: CachedAsset = {
    buffer,
    contentType,
    fetchedAt: Date.now(),
  };
  assetCache.set(key, entry);
  return entry;
}
