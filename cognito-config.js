// English Speaking Pro – Cognito public browser configuration.
// Fill CLIENT_ID from AWS Cognito > User pool > App clients > YOUR APP CLIENT > Client ID.
// Do not put Google Client Secret, AWS secret access key, or database passwords here.
window.ESP_COGNITO_CONFIG = {
  domain: "https://ap-south-1hvbtglygq.auth.ap-south-1.amazoncognito.com",
  clientId: "2gmb7rhatbr582vvhbc37m1j2s",
  redirectUri: "https://prinsgupta7055-in.github.io/english-speaking-pro/",
  signOutUri: "https://prinsgupta7055-in.github.io/english-speaking-pro/",
  scope: "openid email profile"
};
