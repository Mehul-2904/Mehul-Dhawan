/* Background-only Firebase Cloud Messaging worker for GitHub Pages. */
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAw4VEbIUKfOSMIu23F-7Vo3JQ-mGx3LSY",
  authDomain: "mehul-study-circle.firebaseapp.com",
  projectId: "mehul-study-circle",
  storageBucket: "mehul-study-circle.firebasestorage.app",
  messagingSenderId: "836499449342",
  appId: "1:836499449342:web:e674007a2c08116a058caf"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  const title = payload.data?.title || "Your study circle is waiting";
  const options = {
    body: payload.data?.body || "A new day is a fresh chance to learn.",
    icon: "./favicon.ico",
    badge: "./favicon.ico",
    data: { url: payload.data?.url || new URL("study.html", self.registration.scope).href },
    tag: "mehul-missed-study-day"
  };
  self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data?.url || new URL("study.html", self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
    const existing = windows.find(client => client.url.startsWith(self.registration.scope));
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  }));
});

