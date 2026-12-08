import { newsVideoFrom } from './NewsVideo';

describe('newsVideoFrom', () => {
  it('reads YouTube IDs and links', () => {
    expect(newsVideoFrom('dQw4w9WgXcQ')).toEqual({ kind: 'youtube', id: 'dQw4w9WgXcQ' });
    expect(newsVideoFrom('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toEqual({ kind: 'youtube', id: 'dQw4w9WgXcQ' });
    expect(newsVideoFrom('https://youtu.be/dQw4w9WgXcQ?t=10')).toEqual({ kind: 'youtube', id: 'dQw4w9WgXcQ' });
    expect(newsVideoFrom('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toEqual({ kind: 'youtube', id: 'dQw4w9WgXcQ' });
  });

  it('reads Vimeo links', () => {
    expect(newsVideoFrom('https://vimeo.com/76979871')).toEqual({ kind: 'vimeo', id: '76979871' });
    expect(newsVideoFrom('https://player.vimeo.com/video/76979871?h=abc')).toEqual({ kind: 'vimeo', id: '76979871' });
  });

  it('plays video files in the page', () => {
    expect(newsVideoFrom('https://example.org/clips/flood.mp4')).toEqual({ kind: 'file', url: 'https://example.org/clips/flood.mp4' });
    expect(newsVideoFrom('https://cdn.example.org/a.webm?x=1')?.kind).toBe('file');
  });

  it('opens any other page in a new tab, named by its site', () => {
    expect(newsVideoFrom('https://www.instagram.com/reel/abc123/')).toEqual({
      kind: 'link',
      url: 'https://www.instagram.com/reel/abc123/',
      host: 'instagram.com'
    });
    // A ?v= on another site isn't a YouTube video.
    expect(newsVideoFrom('https://news.example.com/watch?v=dQw4w9WgXcQ')?.kind).toBe('link');
  });

  it('ignores empty, non-https and broken links', () => {
    expect(newsVideoFrom('')).toBeNull();
    expect(newsVideoFrom(null)).toBeNull();
    expect(newsVideoFrom('http://example.org/video.mp4')).toBeNull();
    expect(newsVideoFrom('javascript:alert(1)')).toBeNull();
    expect(newsVideoFrom('not a link')).toBeNull();
    expect(newsVideoFrom('https://www.youtube.com/channel/abc')).toBeNull();
  });
});
