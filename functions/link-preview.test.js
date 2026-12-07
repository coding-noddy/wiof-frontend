/**
 * Unit tests for link-preview.js. No network needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { isPublicAddress, linkPreview, parsePreview } = require('./link-preview');

const publicLookup = async () => [{ address: '93.184.215.14', family: 4 }];

/** A fetch stand-in serving fixed responses by URL. */
function fakeFetch(routes) {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const r = routes[url];
    if (!r) throw new Error('offline');
    const body = new TextEncoder().encode(r.body || '');
    return {
      status: r.status || 200,
      ok: (r.status || 200) < 300,
      headers: new Map(Object.entries(r.headers || { 'content-type': 'text/html; charset=utf-8' })),
      body: new ReadableStream({ start(c) { c.enqueue(body); c.close(); } })
    };
  };
  return { fetchImpl, calls };
}

describe('link-preview', () => {
  it('reads Open Graph tags, decoding entities and resolving the image', () => {
    const html = `<html><head><title>Fallback</title>
      <meta property="og:title" content="Rivers &amp; lakes &#8211; saved">
      <meta content="Cities cleaned 40 lakes." property="og:description">
      <meta property="og:site_name" content="Example News">
      <meta property="og:image" content="/img/lake.jpg"></head></html>`;
    assert.deepEqual(parsePreview(html, 'https://news.example.org/a'), {
      title: 'Rivers & lakes – saved',
      summary: 'Cities cleaned 40 lakes.',
      siteName: 'Example News',
      imageUrl: 'https://news.example.org/img/lake.jpg',
      url: 'https://news.example.org/a'
    });
  });

  it('falls back to <title>, the meta description and the host name', () => {
    const p = parsePreview('<title> Plain page </title><meta name="description" content="About it">', 'https://www.example.org/x');
    assert.deepEqual([p.title, p.summary, p.siteName, p.imageUrl], ['Plain page', 'About it', 'example.org', '']);
  });

  it('keeps only http(s) images and trims long text to the form limits', () => {
    const p = parsePreview(`<meta property="og:image" content="javascript:alert(1)"><meta property="og:description" content="${'x'.repeat(400)}">`, 'https://a.example.org/');
    assert.equal(p.imageUrl, '');
    assert.equal(p.summary.length, 280);
  });

  it('knows which addresses are public', () => {
    for (const ip of ['93.184.215.14', '8.8.8.8', '2606:4700::1111']) assert.equal(isPublicAddress(ip), true, ip);
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
      assert.equal(isPublicAddress(ip), false, ip);
    }
  });

  it('fetches a page and follows a redirect', async () => {
    const { fetchImpl, calls } = fakeFetch({
      'https://short.example.org/x': { status: 301, headers: { location: 'https://news.example.org/story' } },
      'https://news.example.org/story': { body: '<meta property="og:title" content="The story">' }
    });
    const p = await linkPreview('https://short.example.org/x', { lookup: publicLookup, fetchImpl });
    assert.equal(p.title, 'The story');
    assert.equal(p.url, 'https://news.example.org/story');
    assert.equal(calls.length, 2);
  });

  it('refuses private addresses, odd ports, non-links and non-HTML, without fetching them', async () => {
    const { fetchImpl, calls } = fakeFetch({ 'https://files.example.org/a.pdf': { headers: { 'content-type': 'application/pdf' } } });
    const privateLookup = async () => [{ address: '169.254.169.254', family: 4 }];
    await assert.rejects(linkPreview('http://metadata.example.org/', { lookup: privateLookup, fetchImpl }), /not a public website/);
    await assert.rejects(linkPreview('https://example.org:8443/', { lookup: publicLookup, fetchImpl }), /normal web addresses/);
    await assert.rejects(linkPreview('javascript:alert(1)', { lookup: publicLookup, fetchImpl }), /not a full web link/);
    assert.equal(calls.length, 0);
    await assert.rejects(linkPreview('https://files.example.org/a.pdf', { lookup: publicLookup, fetchImpl }), /not a web page/);
  });

  it('re-checks where a redirect goes', async () => {
    const { fetchImpl } = fakeFetch({ 'https://evil.example.org/': { status: 302, headers: { location: 'http://internal.example.org/' } } });
    const lookup = async (host) => [{ address: host === 'internal.example.org' ? '10.0.0.5' : '93.184.215.14', family: 4 }];
    await assert.rejects(linkPreview('https://evil.example.org/', { lookup, fetchImpl }), /not a public website/);
  });

  it('names Instagram and Facebook without reading them', async () => {
    const { fetchImpl, calls } = fakeFetch({});
    const p = await linkPreview('https://www.instagram.com/p/abc/', { lookup: publicLookup, fetchImpl });
    assert.deepEqual([p.notRead, p.siteName, p.title], ['Instagram', 'Instagram', '']);
    assert.equal((await linkPreview('https://m.facebook.com/story', { lookup: publicLookup, fetchImpl })).notRead, 'Facebook');
    assert.equal(calls.length, 0);
  });
});
