import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { getDatabase } from '../../../db/index';
import { isAdmin } from '../../../lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PAGE_LIMIT = 768 * 1024;
const ICON_LIMIT = 2 * 1024 * 1024;
const CACHE_MAX_AGE = 24 * 60 * 60;

type CachedIcon = { body: ArrayBuffer; contentType: string; expiresAt: number };
const globalCache = globalThis as typeof globalThis & { faviconCache?: Map<string, CachedIcon> };
const faviconCache = globalCache.faviconCache ??= new Map<string, CachedIcon>();

function isPrivateAddress(address: string) {
  const normalized = address.toLowerCase().replace(/^::ffff:/, '');
  if (normalized.includes(':')) {
    return normalized === '::1'
      || normalized === '::'
      || normalized.startsWith('fc')
      || normalized.startsWith('fd')
      || /^fe[89ab]/.test(normalized);
  }
  const parts = normalized.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return true;
  const [a, b] = parts;
  return a === 0
    || a === 10
    || a === 127
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || a >= 224;
}

async function assertPublicUrl(url: URL) {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('不支持的地址');
  if (url.port && !['80', '443'].includes(url.port)) throw new Error('不支持的端口');
  const hostname = url.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) throw new Error('不支持的地址');
  const addresses = isIP(hostname) ? [{ address: hostname }] : await lookup(hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some((item) => isPrivateAddress(item.address))) throw new Error('不支持的地址');
}

async function safeFetch(initialUrl: URL, accept: string) {
  let url = initialUrl;
  for (let redirects = 0; redirects <= 4; redirects += 1) {
    await assertPublicUrl(url);
    const response = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(6000),
      headers: {
        accept,
        'user-agent': 'FangzhouNavigation/0.1 (+https://github.com/LiweiDong/SitesNavigation)',
      },
    });
    if (![301, 302, 303, 307, 308].includes(response.status)) return { response, finalUrl: url };
    const location = response.headers.get('location');
    if (!location) throw new Error('无效的重定向');
    url = new URL(location, url);
  }
  throw new Error('重定向次数过多');
}

async function readLimited(response: Response, limit: number) {
  const declaredLength = Number(response.headers.get('content-length') || 0);
  if (declaredLength > limit) throw new Error('响应内容过大');
  if (!response.body) return new Uint8Array();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > limit) {
      await reader.cancel();
      throw new Error('响应内容过大');
    }
    chunks.push(value);
  }
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.byteLength; }
  return output;
}

function attribute(tag: string, name: string) {
  const pattern = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>\u0060]+))`, 'i');
  const match = tag.match(pattern);
  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').replaceAll('&amp;', '&').trim();
}

function discoverIconUrls(html: string, pageUrl: URL) {
  const baseTag = html.match(/<base\b[^>]*>/i)?.[0];
  const baseHref = baseTag ? attribute(baseTag, 'href') : '';
  let baseUrl = pageUrl;
  try { if (baseHref) baseUrl = new URL(baseHref, pageUrl); } catch { /* Ignore an invalid base URL. */ }

  const candidates = [...html.matchAll(/<link\b[^>]*>/gi)].flatMap((match) => {
    const tag = match[0];
    const rel = attribute(tag, 'rel').toLowerCase().split(/\s+/);
    const href = attribute(tag, 'href');
    if (!href || !rel.some((value) => value === 'icon' || value === 'apple-touch-icon' || value === 'mask-icon')) return [];
    try {
      const url = new URL(href, baseUrl);
      return ['http:', 'https:'].includes(url.protocol) ? [url] : [];
    } catch { return []; }
  });
  candidates.push(new URL('/favicon.ico', pageUrl));
  return [...new Map(candidates.map((url) => [url.toString(), url])).values()];
}

function detectImageType(body: Uint8Array, header: string) {
  const type = header.split(';')[0].trim().toLowerCase();
  if (type.startsWith('image/')) return type;
  if (body[0] === 0x00 && body[1] === 0x00 && body[2] === 0x01 && body[3] === 0x00) return 'image/x-icon';
  if (body[0] === 0x89 && body[1] === 0x50 && body[2] === 0x4e && body[3] === 0x47) return 'image/png';
  if (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return 'image/jpeg';
  if (String.fromCharCode(...body.slice(0, 4)) === 'GIF8') return 'image/gif';
  if (String.fromCharCode(...body.slice(0, 4)) === 'RIFF' && String.fromCharCode(...body.slice(8, 12)) === 'WEBP') return 'image/webp';
  const start = new TextDecoder().decode(body.slice(0, 512)).trimStart();
  if (/^(?:<\?xml[^>]*>\s*)?<svg\b/i.test(start)) return 'image/svg+xml';
  return null;
}

function imageResponse(icon: CachedIcon) {
  return new Response(icon.body.slice(0), {
    headers: {
      'content-type': icon.contentType,
      'cache-control': `public, max-age=${CACHE_MAX_AGE}, stale-while-revalidate=604800`,
      'x-content-type-options': 'nosniff',
    },
  });
}

export async function GET(request: Request) {
  const rawUrl = new URL(request.url).searchParams.get('url');
  let pageUrl: URL;
  try {
    if (!rawUrl || rawUrl.length > 1000) throw new Error('缺少地址');
    pageUrl = new URL(rawUrl);
    await assertPublicUrl(pageUrl);
  } catch {
    return Response.json({ error: '无效的站点地址' }, { status: 400 });
  }

  const authenticated = await isAdmin();
  const database = getDatabase();
  const savedSites = authenticated
    ? database.prepare('SELECT url FROM sites').all() as Array<{ url: string }>
    : database.prepare(`
        SELECT s.url FROM sites s
        LEFT JOIN categories c ON c.id = s.category_id
        WHERE s.is_private = 0 AND (s.category_id IS NULL OR COALESCE(c.is_private, 0) = 0)
      `).all() as Array<{ url: string }>;
  const isSavedSite = savedSites.some((site) => {
    try { return new URL(site.url).toString() === pageUrl.toString(); } catch { return false; }
  });
  if (!isSavedSite) return Response.json({ error: '站点不存在' }, { status: 404 });

  const cacheKey = pageUrl.toString();
  const cached = faviconCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return imageResponse(cached);

  let iconUrls = [new URL('/favicon.ico', pageUrl)];
  try {
    const { response: pageResponse, finalUrl } = await safeFetch(pageUrl, 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1');
    if (pageResponse.ok) {
      const html = new TextDecoder().decode(await readLimited(pageResponse, PAGE_LIMIT));
      iconUrls = discoverIconUrls(html, finalUrl);
    }
  } catch { /* Some sites block page fetches but still expose /favicon.ico. */ }

  for (const iconUrl of iconUrls) {
    try {
      const { response } = await safeFetch(iconUrl, 'image/avif,image/webp,image/svg+xml,image/*,*/*;q=0.1');
      if (!response.ok) continue;
      const body = await readLimited(response, ICON_LIMIT);
      const contentType = detectImageType(body, response.headers.get('content-type') || '');
      if (!contentType) continue;
      const arrayBuffer = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength) as ArrayBuffer;
      const icon = { body: arrayBuffer, contentType, expiresAt: Date.now() + CACHE_MAX_AGE * 1000 };
      if (faviconCache.size >= 256) faviconCache.delete(faviconCache.keys().next().value!);
      faviconCache.set(cacheKey, icon);
      return imageResponse(icon);
    } catch { /* Try the next declared icon. */ }
  }

  return Response.json({ error: '未找到可用图标' }, {
    status: 404,
    headers: { 'cache-control': 'public, max-age=300' },
  });
}
