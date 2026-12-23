/**
 * Canonical URL used as the identity of a learning item.
 *
 * Two URLs that point at the same piece of content must produce the same
 * canonical form, otherwise resuming (which appends `&t=` / `#cl-resume=`)
 * or arriving via a tracked link creates a duplicate item.
 */

// Query parameters that never change which content is shown.
const TRACKING_PARAMS = new Set([
  'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid',
  'igshid', 'mc_cid', 'mc_eid', '_hsenc', '_hsmi', 'ref_src', 'ref_url'
]);

// Per-host parameters that only carry position, playlist context, or attribution.
const HOST_PARAMS: Array<{ host: RegExp; params: string[] }> = [
  { host: /(^|\.)medium\.com$/, params: ['source', 'sk'] },
  { host: /(^|\.)substack\.com$/, params: ['r', 's', 'triedRedirect', 'publication_id', 'post_id', 'isFreemail'] }
];

const YOUTUBE_HOSTS = /^(www\.|m\.)?youtube\.com$/;

function legacyNormalize(url: string): string {
  return url.split('#')[0].replace(/\/$/, '');
}

export function canonicalUrl(raw: string): string {
  if (!raw) return raw;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return legacyNormalize(raw);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    // file://, chrome-extension:// etc. — only drop the fragment.
    return legacyNormalize(raw);
  }

  const host = parsed.hostname.toLowerCase();

  // YouTube: the video id is the only identity. youtu.be/ID and m.youtube.com collapse onto one URL.
  if (host === 'youtu.be') {
    const id = parsed.pathname.split('/').filter(Boolean)[0];
    if (id) return `https://www.youtube.com/watch?v=${id}`;
  }
  if (YOUTUBE_HOSTS.test(host)) {
    if (parsed.pathname === '/watch') {
      const id = parsed.searchParams.get('v');
      if (id) return `https://www.youtube.com/watch?v=${id}`;
    }
    const shorts = parsed.pathname.match(/^\/shorts\/([^/]+)/);
    if (shorts) return `https://www.youtube.com/watch?v=${shorts[1]}`;
  }

  parsed.hash = '';

  const hostParams = HOST_PARAMS.find((h) => h.host.test(host))?.params ?? [];
  const kept: Array<[string, string]> = [];
  parsed.searchParams.forEach((value, key) => {
    const k = key.toLowerCase();
    if (k.startsWith('utm_') || TRACKING_PARAMS.has(k) || hostParams.includes(key)) return;
    kept.push([key, value]);
  });
  kept.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  parsed.search = '';
  for (const [k, v] of kept) parsed.searchParams.append(k, v);

  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, '');
  }

  let out = parsed.toString();
  // URL always renders the root path as "/"; strip it to match the legacy form.
  if (out.endsWith('/') && parsed.pathname === '/' && !parsed.search) out = out.slice(0, -1);
  return out;
}
