export const environment = {
  production: true,
  youtube_api_key: "AIzaSyBTfpeDChRfmYSgBevDVHcCEdkiPDNqdBs",
  aqi_api_key: "655a2796ba9301e9aa31a2119528c6dfaa383f53",
  data_gov_api_key: "579b464db66ec23bdd000001621cba90a5da4f495a68b73125383b41",
  usda_api_key: "lVaK8acJ1Fi3yHBCXhdFzUJ2g4L86wmCOGwXpIWR",

  // reCAPTCHA Enterprise site key for Firebase App Check (empty = App Check off).
  appCheckSiteKey: '',

  // Certificates: the public half of WIOF's signing key, by key ID (staging's key).
  // The private half is in Secret Manager (CERT_SIGNING_KEY) for the Cloud Functions only.
  certificateKeys: { 'wiof-1': '64VheW_zcJ-uSSVK-DZa8ST56TNC7oXyLvYNDEXVGqM' } as Record<string, string>,

  firebaseConfig: {
    apiKey: "AIzaSyBru9kG2e19cnaeRwnGIp0zT9Op1DOcvWM",
    authDomain: "wiof-staging.firebaseapp.com",
    databaseURL: "https://wiof-staging.firebaseio.com",
    projectId: "wiof-staging",
    storageBucket: "wiof-staging.appspot.com",
    messagingSenderId: "1062529288860",
    appId: "1:1062529288860:web:d503fcf87348389340fb59",
    measurementId: "G-9WDZE318VX"
  }
};
