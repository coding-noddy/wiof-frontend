/**
 * A throwaway Ed25519 key pair for tests only (not WIOF's signing key).
 * src/app/models/Certificate.spec.ts uses the same public key.
 */
module.exports = {
  TEST_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\nMC4CAQAwBQYDK2VwBCIEINXaX7BVDadbOO8kQZ/M9AdJupUkEG3nSpZ0j0o/pJVr\n-----END PRIVATE KEY-----\n',
  TEST_PUBLIC_KEY: 'yjjHstmcaO6-2mLtjFmxIbrV4e1VkzYKDZE2V5JV0Po'
};
