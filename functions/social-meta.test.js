/**
 * Unit tests for social-meta.js (link previews). No emulator needed:
 *   npm run test:functions
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { conversationMeta, escapeHtml, metaHtml, stripHtml, voiceMeta, certificateMeta } = require('./social-meta');

describe('social-meta', () => {
  it('escapes titles so quotes and tags cannot break the page', () => {
    assert.equal(escapeHtml(`Rivers "alive" <b>& well</b>`), 'Rivers &quot;alive&quot; &lt;b&gt;&amp; well&lt;/b&gt;');
    const html = metaHtml({ title: 'A "quoted" title', imageUrl: 'https://x/y.jpg', url: 'https://wiof/a' });
    assert.ok(html.includes('<meta property="og:title" content="A &quot;quoted&quot; title">'));
    assert.ok(!html.includes('"quoted"'));
  });

  it('turns the editor\'s HTML into one plain line', () => {
    assert.equal(stripHtml('<p>Water&nbsp;is <strong>life</strong></p><p>Second</p>'), 'Water is life Second');
    assert.equal(stripHtml(null), '');
  });

  it('a conversation previews with its topic, guest and YouTube thumbnail', () => {
    const meta = conversationMeta({ topic: 'Corporate purpose', topicShortDesc: '<p>Shiv on purpose</p>', intervieweeName: 'Shiv', videoLink: 'dQw4w9WgXcQ' }, 'https://fallback.jpg');
    assert.deepEqual(meta, {
      title: 'Corporate purpose',
      description: 'Shiv on purpose',
      author: 'Shiv',
      imageUrl: 'https://img.youtube.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      type: 'video.other'
    });
  });

  it('a Voice petition previews with its title, summary, image and organiser', () => {
    const image = 'https://firebasestorage.googleapis.com/v0/b/x/o/voice-images%2Fv.webp?alt=media';
    const meta = voiceMeta({ type: 'petition', title: 'Save Aarey', summary: 'Keep the\nforest', organiser: 'Save Aarey Trust', imageUrl: image }, 'https://fallback.jpg');
    assert.deepEqual(meta, { title: 'Save Aarey', description: 'Keep the forest', author: 'Save Aarey Trust', imageUrl: image, type: 'article' });
  });

  it('a Voice post is by WIOF, and an image from anywhere but Storage falls back', () => {
    const meta = voiceMeta({ type: 'post', title: 'T', summary: '', organiser: 'Someone', imageUrl: 'https://evil.example.com/x.png' }, 'https://fallback.jpg');
    assert.equal(meta.author, 'WIOF');
    assert.equal(meta.imageUrl, 'https://fallback.jpg');
    assert.equal(meta.description, undefined);
  });

  it('falls back to WIOF and the default image when the guest or video is missing', () => {
    const meta = conversationMeta({ topic: 'T', intervieweeName: 'NA', videoLink: 'https://example.com' }, 'https://fallback.jpg');
    assert.equal(meta.author, 'WIOF');
    assert.equal(meta.imageUrl, 'https://fallback.jpg');
    assert.equal(meta.description, undefined);
  });
});

describe('certificateMeta', () => {
  const cert = { certId: 'WIOF-7KQ3-M9XD', kind: 'participation', programTitle: 'Foundations of Sustainability', issuer: 'ClimatEnlighten', recipientName: 'Asha Rao', status: 'valid' };

  it('names the person and the workshop, never an email', () => {
    const meta = certificateMeta({ ...cert, recipientEmail: 'asha@example.com' }, 'https://fallback.jpg');
    assert.equal(meta.title, 'Asha Rao: Certificate of Participation');
    assert.match(meta.description, /Foundations of Sustainability/);
    assert.doesNotMatch(JSON.stringify(meta), /asha@example\.com/);
  });

  it('names ClimatEnlighten as the issuer, not WIOF', () => {
    const meta = certificateMeta(cert, 'https://fallback.jpg');
    assert.match(meta.description, /issued by ClimatEnlighten\./);
    assert.equal(meta.author, 'ClimatEnlighten');
    assert.doesNotMatch(meta.description, /World Is One Family/);
    assert.match(certificateMeta({ ...cert, status: 'revoked' }, 'x').description, /withdrawn by ClimatEnlighten/);
  });

  it('says when a certificate was revoked', () => {
    const meta = certificateMeta({ ...cert, status: 'revoked' }, 'https://fallback.jpg');
    assert.match(meta.title, /Revoked/);
    assert.doesNotMatch(meta.title, /Asha/);
  });
});
