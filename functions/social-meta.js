/**
 * Link previews for crawlers (WhatsApp, LinkedIn, Facebook, X…): the HTML
 * that socialMetaTags (index.js) sends for a shared story or conversation.
 *
 * Every value is escaped: titles and descriptions are admin-written and can
 * hold quotes or `<`, which would otherwise break the tag or inject markup.
 */

const SITE_NAME = 'World is One Family (WIOF)';
const DEFAULT_DESCRIPTION = 'Inspire through Creativity, Enlighten through Knowledge, Protect through Action';

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/** Plain text from the editor's HTML (a conversation's short description), on one line. */
const stripHtml = (html) => String(html || '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * The preview for a page: Open Graph and Twitter tags, plus a redirect so a
 * person who lands on this HTML still reaches the app.
 * @param {{title?: string, description?: string, author?: string, imageUrl: string, url: string, type?: string}} page
 */
function metaHtml({ title, description, author, imageUrl, url, type = 'article' }) {
  const t = escapeHtml(title || 'World is One Family');
  const d = escapeHtml(description || DEFAULT_DESCRIPTION);
  const a = escapeHtml(author || 'WIOF');
  const img = escapeHtml(imageUrl);
  const u = escapeHtml(url);
  const site = escapeHtml(SITE_NAME);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${t} | ${site}</title>

  <!-- Open Graph -->
  <meta property="og:type" content="${escapeHtml(type)}">
  <meta property="og:title" content="${t}">
  <meta property="og:description" content="${d}">
  <meta property="og:image" content="${img}">
  <meta property="og:url" content="${u}">
  <meta property="og:site_name" content="${site}">
  <meta property="article:author" content="${a}">

  <!-- Twitter Card -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${t}">
  <meta name="twitter:description" content="${d}">
  <meta name="twitter:image" content="${img}">

  <!-- Redirect real users to the SPA -->
  <meta http-equiv="refresh" content="0;url=${u}">
  <link rel="canonical" href="${u}">
</head>
<body>
  <p>Redirecting to <a href="${u}">${t}</a>...</p>
</body>
</html>`;
}

/** A Coffee Conversation's preview fields: its topic, short description, guest and video thumbnail. */
function conversationMeta(cc, fallbackImage) {
  const videoId = String(cc.videoLink || '').trim();
  const guest = String(cc.intervieweeName || '').trim();
  return {
    title: cc.topic,
    description: stripHtml(cc.topicShortDesc).slice(0, 300) || undefined,
    author: guest && guest.toUpperCase() !== 'NA' ? guest : 'WIOF',
    imageUrl: YOUTUBE_ID.test(videoId) ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : fallbackImage,
    type: 'video.other'
  };
}

const STORAGE_URL = /^https:\/\/firebasestorage\.googleapis\.com\//;

/**
 * A WIOF Voice item's preview fields (/voice/:id, 9.1.0): its title, summary
 * and image; a petition names who runs it. Only Storage images are used.
 */
function voiceMeta(item, fallbackImage) {
  const organiser = String(item.organiser || '').trim();
  const image = String(item.imageUrl || '');
  return {
    title: item.title,
    description: String(item.summary || '').replace(/\s+/g, ' ').trim().slice(0, 300) || undefined,
    author: item.type === 'petition' && organiser ? organiser : 'WIOF',
    imageUrl: STORAGE_URL.test(image) ? image : fallbackImage,
    type: 'article'
  };
}

/**
 * A certificate's preview fields (/certificate/:id): whose it is, for what,
 * and that it can be checked. Only the public part (certificate_public),
 * never the email. A revoked one says so.
 */
function certificateMeta(cert, fallbackImage) {
  const heading = cert.kind === 'completion' ? 'Certificate of Completion' : 'Certificate of Participation';
  const name = String(cert.recipientName || '').trim();
  const programme = String(cert.programTitle || '').trim();
  // The issuer is who gives the certificate: ClimatEnlighten for workshops (not WIOF).
  const issuer = String(cert.issuer || 'World Is One Family').trim();
  return cert.status === 'revoked'
    ? { title: `Revoked certificate ${cert.certId}`, description: `This certificate was withdrawn by ${issuer} and is no longer valid.`, author: issuer, imageUrl: fallbackImage, type: 'article' }
    : {
      title: `${name}: ${heading}`,
      description: `${heading} for "${programme}", issued by ${issuer}. Open the link to see the certificate and check it is genuine.`,
      author: issuer,
      imageUrl: fallbackImage,
      type: 'article'
    };
}

module.exports = { escapeHtml, stripHtml, metaHtml, conversationMeta, voiceMeta, certificateMeta };
