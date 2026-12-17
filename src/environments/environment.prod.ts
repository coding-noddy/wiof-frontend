export const environment = {
  production: true,
  youtube_api_key: "AIzaSyBTfpeDChRfmYSgBevDVHcCEdkiPDNqdBs",
  aqi_api_key: "655a2796ba9301e9aa31a2119528c6dfaa383f53",
  data_gov_api_key: "579b464db66ec23bdd000001621cba90a5da4f495a68b73125383b41",
  usda_api_key: "lVaK8acJ1Fi3yHBCXhdFzUJ2g4L86wmCOGwXpIWR",

  // reCAPTCHA Enterprise site key for Firebase App Check (empty = App Check off).
  appCheckSiteKey: '',

  // Certificates: the public half of WIOF's signing key, by key ID. Empty
  // until the production key is made (docs/CERTIFICATES.md, "Setting up
  // signing"); until then certificates show as not checked.
  // The private half is in Secret Manager (CERT_SIGNING_KEY) for the Cloud Functions only.
  certificateKeys: { 'wiof-1': 'As_aC2WKoGQ6SykDltCnKUuWmsLtXfi5UMe-DJ_Nm4k' } as Record<string, string>,

  firebaseConfig: {
    apiKey: "AIzaSyAYH1Y5nG3RtKyYqfr0bgDluxAwczAoyRo",
    authDomain: "wiof-production.firebaseapp.com",
    databaseURL: "https://wiof-production.firebaseio.com",
    projectId: "wiof-production",
    storageBucket: "wiof-production.appspot.com",
    messagingSenderId: "473258267258",
    appId: "1:473258267258:web:3570a04884ffc96616e1c3",
    measurementId: "G-LVRMZJ5K4C"
  }
};
