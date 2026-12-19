/** Codes that mean the visitor closed the Google window or asked again: nothing went wrong. */
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled'];

/**
 * A page opened inside another app (Instagram, Facebook, LinkedIn…). Google
 * refuses sign-in there, and the window just closes or never opens.
 */
export function isInAppBrowser(userAgent: string): boolean {
  return /FBAN|FBAV|FB_IAB|Instagram|LinkedInApp|Snapchat|Line\/|MicroMessenger|; wv\)/i.test(userAgent || '');
}

/** What to tell a visitor whose Google sign-in failed, or null when they just closed the window. */
export function signInErrorMessage(error: any, userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent): string | null {
  const code = String(error?.code || '');
  if (code !== 'auth/network-request-failed' && isInAppBrowser(userAgent)) {
    return "Google sign-in doesn't work inside this app. Open WIOF in Chrome or Safari and sign in there.";
  }
  if (CANCELLED.includes(code)) return null;
  switch (code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.';
    case 'auth/network-request-failed':
      return "Couldn't reach Google. Check your connection and try again.";
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/web-storage-unsupported':
      return 'Your browser is blocking cookies, which sign-in needs. Allow cookies for this site and try again.';
    default:
      return "Google sign-in didn't complete. Please try again.";
  }
}
