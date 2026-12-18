import { isInAppBrowser, signInErrorMessage } from './sign-in-error';

const CHROME = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0';

describe('signInErrorMessage', () => {
  it('says nothing when the visitor just closed the window', () => {
    expect(signInErrorMessage({ code: 'auth/popup-closed-by-user' }, CHROME)).toBeNull();
    expect(signInErrorMessage({ code: 'auth/cancelled-popup-request' }, CHROME)).toBeNull();
  });

  it('explains a blocked window and a lost connection', () => {
    expect(signInErrorMessage({ code: 'auth/popup-blocked' }, CHROME)).toContain('Allow pop-ups');
    expect(signInErrorMessage({ code: 'auth/network-request-failed' }, CHROME)).toContain('connection');
  });

  it("always has something to say for a failure it doesn't know", () => {
    expect(signInErrorMessage(new Error('odd'), CHROME)).toContain('try again');
    expect(signInErrorMessage(undefined, CHROME)).toContain('try again');
  });

  it("points people in another app's browser to Chrome or Safari, even when the window only closed", () => {
    expect(isInAppBrowser(INSTAGRAM)).toBeTrue();
    expect(isInAppBrowser(CHROME)).toBeFalse();
    expect(signInErrorMessage({ code: 'auth/popup-closed-by-user' }, INSTAGRAM)).toContain('Chrome or Safari');
  });
});
