import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  FacebookAuthProvider,
  signInWithRedirect,
  signOut,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const gate = document.getElementById("loginGate");
const status = document.getElementById("memberFeedback");
const loginButton = document.getElementById("openLogin");
const config = window.MEHUL_FIREBASE_CONFIG;

function showMessage(message) {
  if (status) status.textContent = message;
  if (window.studyToast) window.studyToast(message);
}

if (!config?.apiKey || !config?.projectId || !config?.authDomain) {
  gate?.classList.remove("hidden");
  showMessage("Login is ready to connect. Mehul needs to add the Firebase web config first.");
} else {
  const app = initializeApp(config);
  const auth = getAuth(app);
  window.MEHUL_AUTH = auth;

  window.MEHUL_GET_ID_TOKEN = async () => auth.currentUser ? auth.currentUser.getIdToken() : null;

  onAuthStateChanged(auth, user => {
    gate?.classList.toggle("hidden", Boolean(user));
    if (loginButton) {
      loginButton.textContent = user ? "Log out" : "Log in";
      loginButton.onclick = () => user ? signOut(auth) : gate?.classList.remove("hidden");
    }
    if (user && status) status.textContent = `Signed in as ${user.displayName || user.email || "learner"}. This site is free.`;
  });

  document.getElementById("googleLogin")?.addEventListener("click", () => {
    const provider = new GoogleAuthProvider();
    signInWithRedirect(auth, provider).catch(error => showMessage(error.message));
  });

  document.getElementById("facebookLogin")?.addEventListener("click", () => {
    const provider = new FacebookAuthProvider();
    signInWithRedirect(auth, provider).catch(error => showMessage(error.message));
  });

  const emailField = document.getElementById("loginEmail");
  const emailLogin = document.getElementById("emailLogin");

  if (isSignInWithEmailLink(auth, window.location.href)) {
    const email = localStorage.getItem("mehul-email-for-signin") || window.prompt("Confirm your email to finish signing in");
    if (email) signInWithEmailLink(auth, email, window.location.href)
      .then(() => { localStorage.removeItem("mehul-email-for-signin"); history.replaceState(null, "", location.pathname + location.search); })
      .catch(error => showMessage(error.message));
  }

  emailLogin?.addEventListener("click", async () => {
    const email = emailField?.value.trim();
    if (!email) return showMessage("Enter your email address first.");
    try {
      await sendSignInLinkToEmail(auth, email, { url: `${location.origin}${location.pathname}`, handleCodeInApp: true });
      localStorage.setItem("mehul-email-for-signin", email);
      showMessage("Sign-in link sent. Open it from this device to continue.");
    } catch (error) { showMessage(error.message || "Could not send the sign-in link."); }
  });
}

