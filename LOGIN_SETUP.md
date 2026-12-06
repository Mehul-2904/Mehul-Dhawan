# Free sign-in setup

The study site has no paid plan. Users sign in before entering. Google, Facebook, and email-link sign-in use Firebase Authentication.

## Connect the Firebase project

1. In Firebase Console, open **Project settings → Your apps** and copy the web app config (`apiKey`, `authDomain`, `projectId`, and `appId`).
2. In **Authentication → Sign-in method**, enable Google and Facebook. Email-link sign-in can also be enabled for the email option.
3. In **Authentication → Settings → Authorized domains**, add `mehul-2904.github.io`.
4. Put the web app config object in `firebase-config.js` as `window.MEHUL_FIREBASE_CONFIG = { ... };` and publish the file.

The Firebase web config is public and belongs in the site. Never put passwords, Razorpay secrets, or AI API keys in it or in this repository.

