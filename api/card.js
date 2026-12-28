import { readFile } from 'node:fs/promises';
import { fetchActivity, recentCommits } from '../profile/activity.mjs';
import { commits, languages, stats, streak } from '../profile/cards.mjs';
import { fetchProfileGraphQL, fetchProfilePublic, fetchPublicContributions } from '../profile/fetch.mjs';
import { canvas } from '../profile/svg.mjs';

const VALID_CARDS = new Set(['commits', 'stats', 'languages', 'streak']);
const VALID_THEMES = new Set(['light', 'dark']);
const DEFAULT_CACHE_SECONDS = 300;
const STALE_WHILE_REVALIDATE = 600;
const FALLBACK_CACHE_SECONDS = 60;

const configPromise = readFile(new URL('../profile/config.json', import.meta.url), 'utf8').then(JSON.parse);
const fallbackPromise = readFile(new URL('../profile/fallback.json', import.meta.url), 'utf8')
  .then(JSON.parse)
  .catch(() => null);

// Warm-instance cache + in-flight deduplication so parallel requests
// for commits/stats/languages/streak share a single upstream fetch.
const cache = new Map();
const inFlight = new Map();

function cacheSeconds() {
  const parsed = Number(process.env.CACHE_SECONDS);
  return Number.isFinite(parsed) && parsed >= 60 ? Math.floor(parsed) : DEFAULT_CACHE_SECONDS;
}

async function cachedFetch(key, ttlMs, loader) {
  const now = Date.now();
  const entry = cache.get(key);
  if (entry && now - entry.fetchedAt < ttlMs) {
    return { data: entry.data, source: entry.source };
  }
  if (inFlight.has(key)) return inFlight.get(key);

  const promise = (async () => {
    try {
      const result = await loader();
      cache.set(key, { ...result, fetchedAt: Date.now() });
      return result;
    } catch (error) {
      if (entry) {
        return { data: entry.data, source: 'stale-cache', warning: error.message };
      }
      throw error;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, promise);
  return promise;
}

async function loadCardData(cardId, username, token, ttlMs) {
  if (token) {
    return cachedFetch(`graphql:${username}`, ttlMs, async () => {
      const [profile, events] = await Promise.all([
        fetchProfileGraphQL(username, token),
        fetchActivity(username, token),
      ]);
      profile.recent = recentCommits(profile.recent, events);
      return { data: profile, source: 'live-graphql' };
    });
  }

  if (cardId === 'streak') {
    return cachedFetch(`contrib:${username}`, ttlMs, async () => ({
      data: await fetchPublicContributions(username),
      source: 'live-public',
    }));
  }

  if (cardId === 'commits') {
    return cachedFetch(`activity:${username}`, ttlMs, async () => ({
      data: { recent: await fetchActivity(username, '') },
      source: 'live-public',
    }));
  }

  return cachedFetch(`public:${username}`, ttlMs, async () => ({
    data: await fetchProfilePublic(username),
    source: 'live-public',
  }));
}

async function renderCard(cardId, theme, config, data) {
  const c = canvas(theme);
  let card;
  switch (cardId) {
    case 'commits':
      card = commits(c, config, data.recent ?? []);
      break;
    case 'stats':
      card = stats(c, data);
      break;
    case 'languages':
      card = languages(c, data);
      break;
    case 'streak':
      card = streak(c, data);
      break;
    default:
      throw new Error(`Unsupported card id: ${cardId}`);
  }
  return c.svg(card);
}

export default async function handler(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const cardId = (url.searchParams.get('id') ?? '').toLowerCase();
  const theme = (url.searchParams.get('theme') ?? 'dark').toLowerCase();

  if (!VALID_CARDS.has(cardId)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Invalid or missing ?id=. Supported values: commits, stats, languages, streak');
    return;
  }

  if (!VALID_THEMES.has(theme)) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end('Invalid ?theme=. Supported values: light, dark');
    return;
  }

  const config = await configPromise;
  const token = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
  const maxAge = cacheSeconds();

  let data;
  let source;
  try {
    const result = await loadCardData(cardId, config.username, token, maxAge * 1000);
    data = result.data;
    source = result.source;
    if (cardId === 'streak' && !data.days?.length) {
      throw new Error('Empty contribution calendar received from GitHub.');
    }
  } catch (error) {
    const fallback = await fallbackPromise;
    if (!fallback) {
      res.statusCode = 502;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end(`Failed to fetch GitHub profile data: ${error.message}`);
      return;
    }
    data = fallback;
    source = 'fallback';
  }

  const svg = await renderCard(cardId, theme, config, data);
  const ttl = source === 'fallback' || source === 'stale-cache' ? FALLBACK_CACHE_SECONDS : maxAge;

  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    `public, max-age=${ttl}, s-maxage=${ttl}, stale-while-revalidate=${STALE_WHILE_REVALIDATE}`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Profile-Source', source);
  res.end(svg);
}
