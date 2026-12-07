/**
 * "Fill from link" for Admin → Voice (9.1.0): reads a web page's preview
 * data (Open Graph / Twitter tags, else <title> and the meta description),
 * the same data WhatsApp uses when a link is shared, so the admin form can
 * be pre-filled. The admin checks and edits everything before saving.
 *
 * Safety (the function fetches an address an admin typed):
 * - http(s) only, ports 80/443 only, at most 3 redirects, each one re-checked;
 * - the host must resolve to public addresses only (no localhost, private
 *   ranges or the cloud metadata server);
 * - 8 seconds and 1.5 MB at most, HTML only.
 * Instagram and Facebook are not fetched: they answer automated requests with
 * a login page, and their terms don't allow copying posts.
 */

const dns = require('dns').promises;
const net = require('net');

const MAX_BYTES = 1.5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;
const WEB_LINK = /^https?:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?([/?#][^\s]*)?$/;

/** Sites we name but don't read. */
const NOT_READ = [
  { pattern: /(^|\.)instagram\.com$/, name: 'Instagram' },
  { pattern: /(^|\.)(facebook\.com|fb\.com|fb\.watch)$/, name: 'Facebook' },
  { pattern: /(^|\.)threads\.(net|com)$/, name: 'Threads' }
];

class PreviewError extends Error {}

/** Whether an IP address is on the public internet (not loopback, private, link-local…). */
function isPublicAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return !(
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local, incl. the metadata server
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return false;
    if (v.startsWith('::ffff:')) return isPublicAddress(v.slice(7));
    return !(/^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff'));
  }
  return false;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+|#39);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m);
}

const clean = (text, max) => decodeEntities(text).replace(/\s+/g, ' ').trim().slice(0, max);

/** The attributes of one HTML tag, lower-cased names. */
function attributes(tag) {
  const attrs = {};
  const re = /([a-zA-Z:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let m;
  while ((m = re.exec(tag))) attrs[m[1].toLowerCase()] = m[3] ?? m[4] ?? m[5] ?? '';
  return attrs;
}

/**
 * The preview fields from a page's HTML. Relative image addresses are
 * resolved against the page; only http(s) images are kept.
 */
function parsePreview(html, pageUrl) {
  const head = String(html || '').slice(0, 300000);
  const meta = {};
  for (const tag of head.match(/<meta\b[^>]*>/gi) || []) {
    const a = attributes(tag);
    const key = (a.property || a.name || '').toLowerCase();
    if (key && a.content !== undefined && meta[key] === undefined) meta[key] = a.content;
  }
  const titleTag = (head.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  let image = meta['og:image'] || meta['og:image:url'] || meta['twitter:image'] || '';
  try {
    image = image ? new URL(decodeEntities(image).trim(), pageUrl).href : '';
  } catch {
    image = '';
  }
  return {
    title: clean(meta['og:title'] || meta['twitter:title'] || titleTag, 120),
    summary: clean(meta['og:description'] || meta['twitter:description'] || meta.description, 280),
    siteName: clean(meta['og:site_name'], 80) || new URL(pageUrl).hostname.replace(/^www\./, ''),
    imageUrl: /^https?:\/\//.test(image) ? image : '',
    url: pageUrl
  };
}

/** Throws unless the URL is an allowed web address whose host resolves only to public addresses. */
async function assertFetchable(url, lookup) {
  if (!WEB_LINK.test(url)) throw new PreviewError('That is not a full web link (https://…).');
  const u = new URL(url);
  if (u.port && !['80', '443'].includes(u.port)) throw new PreviewError('Only normal web addresses can be read.');
  if (u.username || u.password) throw new PreviewError('Links with a username or password can\'t be read.');
  let addresses;
  try {
    addresses = await lookup(u.hostname, { all: true });
  } catch {
    throw new PreviewError('That site could not be found.');
  }
  if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) {
    throw new PreviewError('That address is not a public website.');
  }
}

/** Reads a response body up to MAX_BYTES as text. */
async function readLimited(response) {
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
}

/**
 * The preview for a link: { title, summary, siteName, imageUrl, url, notRead }.
 * notRead names a site we don't read (Instagram…); the other fields are then empty.
 */
async function linkPreview(rawUrl, { lookup = dns.lookup, fetchImpl = fetch } = {}) {
  let url = String(rawUrl || '').trim();
  for (const site of NOT_READ) {
    let host = '';
    try {
      host = new URL(url).hostname.toLowerCase();
    } catch {
      // checked below
    }
    if (site.pattern.test(host)) {
      return { title: '', summary: '', siteName: site.name, imageUrl: '', url, notRead: site.name };
    }
  }
  for (let hop = 0; ; hop++) {
    await assertFetchable(url, lookup);
    let response;
    try {
      response = await fetchImpl(url, {
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; WIOF-link-preview/1.0)', Accept: 'text/html,application/xhtml+xml' }
      });
    } catch {
      throw new PreviewError('The site did not answer in time.');
    }
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      if (hop >= MAX_REDIRECTS) throw new PreviewError('The link redirects too many times.');
      url = new URL(response.headers.get('location'), url).href;
      continue;
    }
    if (!response.ok) throw new PreviewError(`The site answered with an error (${response.status}).`);
    if (!/text\/html|application\/xhtml/i.test(response.headers.get('content-type') || '')) {
      throw new PreviewError('That link is not a web page.');
    }
    return { ...parsePreview(await readLimited(response), url), notRead: '' };
  }
}

module.exports = { PreviewError, isPublicAddress, parsePreview, linkPreview };
