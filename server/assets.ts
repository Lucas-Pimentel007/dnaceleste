import fs from 'fs';
import path from 'path';
import { ASSET_URLS, type AssetKey } from '../shared/constants.ts';

interface CachedAsset {
  buffer: Buffer;
  contentType: string;
  fetchedAt: number;
  source: 'local' | 'remote';
}

const LOCAL_ASSET_FILENAMES: Record<AssetKey, string> = {
  hero: 'hero.webp',
  quizPain: 'quiz-pain.webp',
  quizGlory: 'quiz-glory.webp',
  mascot: 'mascot.webp',
  model01: 'model-01.webp',
  model02: 'model-02.webp',
  model03: 'model-03.webp',
  model04: 'model-04.webp',
  raffleShirt: 'raffle-shirt.webp',
  raffleCup: 'raffle-cup.webp',
};

const assetCache = new Map<AssetKey, CachedAsset>();
const inFlightFetches = new Map<AssetKey, Promise<CachedAsset>>();
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function isValidAssetKey(key: string): key is AssetKey {
  return Object.prototype.hasOwnProperty.call(ASSET_URLS, key);
}

function tryReadLocalAsset(key: AssetKey): CachedAsset | null {
  const filename = LOCAL_ASSET_FILENAMES[key];
  if (!filename) return null;

  const candidateDirs = [
    path.resolve(process.cwd(), 'public', 'images'),
    path.resolve(process.cwd(), 'dist', 'images'),
  ];

  for (const dir of candidateDirs) {
    const fullPath = path.resolve(dir, filename);
    if (!fullPath.startsWith(dir + path.sep)) continue;
    try {
      if (fs.existsSync(fullPath)) {
        const buffer = fs.readFileSync(fullPath);
        if (buffer.length > 0) {
          return {
            buffer,
            contentType: 'image/webp',
            fetchedAt: Date.now(),
            source: 'local',
          };
        }
      }
    } catch {
      // Fall through to remote fetch if local disk read fails
    }
  }
  return null;
}

/**
 * Loads an allowlisted image asset from local bundled files first (instant, zero network cost)
 * and falls back to the hardcoded i.ibb.co URL with in-flight deduplication and 12h memory cache.
 */
export async function fetchAllowlistedAsset(key: AssetKey): Promise<CachedAsset> {
  const existing = assetCache.get(key);
  if (existing && Date.now() - existing.fetchedAt < CACHE_TTL_MS) {
    return existing;
  }

  // Prefer bundled local WebP files so serverless cold starts never stall on external image hosts
  const local = tryReadLocalAsset(key);
  if (local) {
    assetCache.set(key, local);
    return local;
  }

  // Deduplicate concurrent remote fetches (e.g., 5 wallpapers requesting `mascot` in parallel)
  const pending = inFlightFetches.get(key);
  if (pending) {
    return pending;
  }

  const fetchPromise = (async (): Promise<CachedAsset> => {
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
      signal: AbortSignal.timeout(6000),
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
      source: 'remote',
    };
    assetCache.set(key, entry);
    return entry;
  })();

  inFlightFetches.set(key, fetchPromise);
  try {
    return await fetchPromise;
  } finally {
    inFlightFetches.delete(key);
  }
}
