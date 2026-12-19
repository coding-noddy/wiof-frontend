/** The same shape the `subscribe` function accepts, plus a top-level domain of 2+ letters: capitals and long endings (.family, .online) are fine. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/;
