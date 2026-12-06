import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, getIdToken, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore, collection, doc, getDocs, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getMessaging, getToken, isSupported } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging.js";

const firebaseConfig = {
  apiKey: "AIzaSyAw4VEbIUKfOSMIu23F-7Vo3JQ-mGx3LSY",
  authDomain: "mehul-study-circle.firebaseapp.com",
  projectId: "mehul-study-circle",
  storageBucket: "mehul-study-circle.firebasestorage.app",
  messagingSenderId: "836499449342",
  appId: "1:836499449342:web:e674007a2c08116a058caf",
  measurementId: "G-N4701ELXHN"
};

const app = getApps()[0] || initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const firebaseVapidKey = "BHCVv1zynSC2hkWtlKDg5M2K0W2b2dzzOPDW1EBII4fmSNfd_VUuXMBaeo10dilhsyI39Xc5NHk0k5iySO1GUOg";
const studyKey = "mehul-study-circle-v1";
const dailyKey = "mehul-study-daily-v1";
let user = null;
let state = { notes: [], groups: [], focusMinutes: 0, daily: {}, profile: {} };
function applyTheme(theme) {
  const selected = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = selected;
  try { localStorage.setItem("msc-theme", selected); } catch {}
}
applyTheme(localStorage.getItem("msc-theme") || "light");
let resolveReady;
const ready = new Promise(resolve => { resolveReady = resolve; });

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") || fallback; }
  catch { return fallback; }
}
function scopedKey(key) { return `${key}:${user?.uid || "guest"}`; }
function showError(message) {
  let notice = document.getElementById("firebaseNotice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "firebaseNotice";
    notice.setAttribute("role", "status");
    notice.style.cssText = "position:fixed;z-index:10002;left:50%;bottom:18px;transform:translateX(-50%);max-width:min(560px,calc(100% - 28px));padding:12px 16px;border-radius:12px;background:#683b35;color:#fff;font:600 13px/1.45 system-ui;box-shadow:0 10px 35px #0003";
    document.body.appendChild(notice);
  }
  notice.textContent = message;
}
function indiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = key => parts.find(item => item.type === key)?.value || "00";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function previousIndiaDate(dateKey) {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10);
}
async function callReminderWorker(payload) {
  const endpoint = window.MEHUL_AI_ENDPOINT || "";
  if (!endpoint || !user) return false;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getIdToken(user)}` },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || "The reminder service could not save this browser.");
  }
  return true;
}
function showMissedDayPopup() {
  if (document.getElementById("mscMissedDayPopup")) return;
  const style = document.createElement("style");
  style.textContent = ".msc-missed-backdrop{position:fixed;inset:0;z-index:10003;display:grid;place-items:center;padding:20px;background:#10231dd9;backdrop-filter:blur(7px)}.msc-missed-card{width:min(420px,100%);padding:27px;border-radius:22px;background:#fff;color:#17231e;text-align:center;font:14px/1.55 system-ui;box-shadow:0 25px 80px #0005}.msc-missed-card h2{font-size:23px;margin:8px 0}.msc-missed-card p{color:#637168;margin:0 0 20px}.msc-missed-card button{border:0;border-radius:11px;padding:11px 15px;background:#26735d;color:#fff;font-weight:700;cursor:pointer}.msc-missed-card .msc-later{display:block;margin:12px auto 0;background:transparent;color:#607067;font-weight:600}";
  document.head.appendChild(style);
  const popup = document.createElement("div");
  popup.id = "mscMissedDayPopup";
  popup.className = "msc-missed-backdrop";
  popup.setAttribute("role", "dialog");
  popup.setAttribute("aria-modal", "true");
  popup.setAttribute("aria-labelledby", "mscMissedTitle");
  popup.innerHTML = `<section class="msc-missed-card"><div style="font-size:34px" aria-hidden="true">✦</div><h2 id="mscMissedTitle">Ready to get back to it?</h2><p>It looks like you missed a study day. A short session today is a great way to restart your rhythm.</p><button type="button" id="mscMissedStart">Start studying</button><button type="button" class="msc-later" id="mscMissedLater">Maybe later</button></section>`;
  document.body.appendChild(popup);
  document.getElementById("mscMissedStart").onclick = () => {
    popup.remove();
    if (/study\.html$/.test(location.pathname)) document.getElementById("tools")?.scrollIntoView({ behavior: "smooth" });
    else location.href = "./study.html#tools";
  };
  document.getElementById("mscMissedLater").onclick = () => popup.remove();
}

const loginStyle = document.createElement("style");
loginStyle.textContent = `
  .msc-auth-button{border:1px solid #dce6dc;background:#fff;color:#1a5546;border-radius:10px;padding:8px 12px;font:700 11px system-ui;cursor:pointer;white-space:nowrap}
  .msc-account-button{display:inline-flex;align-items:center;gap:7px;border:1px solid #dce6dc;background:#fff;color:#1a5546;border-radius:999px;padding:3px 9px 3px 4px;font:700 11px system-ui;cursor:pointer;max-width:175px}
  .msc-account-avatar{width:27px;height:27px;border-radius:50%;display:grid;place-items:center;overflow:hidden;background:#dcefe2;color:#1a5546;font:800 10px system-ui;flex:none}
  .msc-account-avatar img{width:100%;height:100%;object-fit:cover}
  .msc-account-backdrop{position:fixed;inset:0;z-index:10005;display:grid;place-items:center;padding:18px;background:#10231dbb;backdrop-filter:blur(7px)}
  .msc-account-backdrop[hidden]{display:none!important}
  .msc-account-card{width:min(430px,100%);max-height:min(88vh,720px);overflow:auto;background:#fff;border-radius:22px;padding:24px;color:#17231e;box-shadow:0 25px 80px #0005;font:14px/1.5 system-ui}
  .msc-account-card h2{font-size:22px;margin:0 0 4px}.msc-account-card p{color:#68756c;margin:0 0 16px;font-size:12px}
  .msc-account-card label{display:block;font-size:12px;font-weight:700;margin:13px 0 6px}
  .msc-account-card input[type=text]{width:100%;padding:11px 12px;border:1px solid #dce6dc;border-radius:10px;font:14px system-ui}
  .msc-account-card select{width:100%;padding:11px 12px;border:1px solid #dce6dc;border-radius:10px;background:#fff;color:#17231e;font:14px system-ui}
  .msc-account-card input[type=file]{width:100%;font:12px system-ui}
  .msc-account-preview{display:flex;align-items:center;gap:11px;margin:12px 0;color:#68756c;font-size:12px}
  .msc-account-preview .msc-account-avatar{width:52px;height:52px;font-size:17px}
  .msc-account-actions{display:flex;gap:8px;margin-top:18px}
  .msc-account-actions button,.msc-account-card button{border:0;border-radius:10px;padding:10px 13px;font:700 12px system-ui;cursor:pointer}
  .msc-account-save,.msc-confirm-yes{background:#26735d;color:#fff}.msc-account-close,.msc-confirm-no{background:#edf3ed;color:#375447}
  .msc-signout{width:100%;margin-top:17px;background:#fff1ef;color:#a33f37}
  .msc-signout-confirm{padding:13px;margin-top:12px;border-radius:12px;background:#f7f8f5}.msc-signout-confirm p{margin:0 0 10px;color:#28362d;font-weight:600}
  :root[data-theme="dark"]{color-scheme:dark;--ink:#edf5ef;--muted:#a6b5aa;--line:#33473b;--paper:#101813;--white:#1b2720;--green:#70c99b;--green-dark:#9be2b8;--mint:#243a2d;--blue:#243548;--peach:#403329;--shadow:0 18px 50px #0005}
  :root[data-theme="dark"] body{background:var(--paper);color:var(--ink)}
  :root[data-theme="dark"] .topbar{background:#121c16!important;border-color:var(--line)!important}
  :root[data-theme="dark"] .hero,:root[data-theme="dark"] .hero-card,:root[data-theme="dark"] .hero-grid,:root[data-theme="dark"] .hero-mini,:root[data-theme="dark"] .promise,:root[data-theme="dark"] .feature,:root[data-theme="dark"] .quote,:root[data-theme="dark"] .testimonials,:root[data-theme="dark"] .stat,:root[data-theme="dark"] .panel,:root[data-theme="dark"] .compare-card,:root[data-theme="dark"] .editor,:root[data-theme="dark"] .editor-wrap,:root[data-theme="dark"] .ai-card,:root[data-theme="dark"] .tool-card,:root[data-theme="dark"] .flashcard,:root[data-theme="dark"] .group-item,:root[data-theme="dark"] .note-item,:root[data-theme="dark"] .modal-card,:root[data-theme="dark"] .welcome,:root[data-theme="dark"] .streak,:root[data-theme="dark"] .subject,:root[data-theme="dark"] .groups-panel,:root[data-theme="dark"] .group-form,:root[data-theme="dark"] .workspace{background:#1a2720!important;color:var(--ink)!important;border-color:var(--line)!important;box-shadow:var(--shadow)}
  :root[data-theme="dark"] .hero,:root[data-theme="dark"] .cta{background:linear-gradient(120deg,#20382b,#1a2c22)!important}
  :root[data-theme="dark"] .testimonials{background:#16231b!important}
  :root[data-theme="dark"] input,:root[data-theme="dark"] textarea,:root[data-theme="dark"] select{background:#111a15!important;color:var(--ink)!important;border-color:#3a5042!important}
  :root[data-theme="dark"] blockquote,:root[data-theme="dark"] .quote blockquote{color:#d3e1d7!important}
  :root[data-theme="dark"] .bar-area{border-color:var(--line);background:repeating-linear-gradient(to top,transparent 0 36px,#2b3a31 37px 38px)}
  :root[data-theme="dark"] .msc-account-card{background:#1a2720;color:var(--ink)}
  :root[data-theme="dark"] .msc-account-card select{background:#111a15;color:var(--ink);border-color:var(--line)}
  :root[data-theme="dark"] .msc-signout-confirm{background:#26342b}
  :root[data-theme="dark"] .msc-signout-confirm p{color:var(--ink)}
  :root[data-theme="dark"] .float-chip,:root[data-theme="dark"] .promise,:root[data-theme="dark"] .feature,:root[data-theme="dark"] .quote,:root[data-theme="dark"] .testimonials,:root[data-theme="dark"] .hero-mini,:root[data-theme="dark"] .stat,:root[data-theme="dark"] .panel,:root[data-theme="dark"] .subject,:root[data-theme="dark"] .note-item,:root[data-theme="dark"] .editor-wrap,:root[data-theme="dark"] .editor,:root[data-theme="dark"] .group-item,:root[data-theme="dark"] .group-create,:root[data-theme="dark"] .ai-controls,:root[data-theme="dark"] .ai-answer,:root[data-theme="dark"] .ai-mode,:root[data-theme="dark"] .tool-card,:root[data-theme="dark"] .flashcard,:root[data-theme="dark"] .modal-card,:root[data-theme="dark"] .modal-close,:root[data-theme="dark"] .compare-card,:root[data-theme="dark"] .sample-label{background:#1a2720!important;color:var(--ink)!important;border-color:var(--line)!important}
  :root[data-theme="dark"] .hero p,:root[data-theme="dark"] .hero-card p,:root[data-theme="dark"] .nav,:root[data-theme="dark"] .nav a,:root[data-theme="dark"] .subject small,:root[data-theme="dark"] .note-meta small,:root[data-theme="dark"] .ai-controls label,:root[data-theme="dark"] .ai-answer-top,:root[data-theme="dark"] .ai-answer-text,:root[data-theme="dark"] .flashcard strong,:root[data-theme="dark"] .day,:root[data-theme="dark"] .group-name small,:root[data-theme="dark"] .compare-card small,:root[data-theme="dark"] .bar-col-label,:root[data-theme="dark"] .bar-val,:root[data-theme="dark"] .table th,:root[data-theme="dark"] .empty,:root[data-theme="dark"] .footer,:root[data-theme="dark"] .foot,:root[data-theme="dark"] .feature p,:root[data-theme="dark"] .quote blockquote{color:var(--muted)!important}
  :root[data-theme="dark"] .button.alt,:root[data-theme="dark"] .button.secondary,:root[data-theme="dark"] .small-button,:root[data-theme="dark"] .group-item button,:root[data-theme="dark"] .ai-mode,:root[data-theme="dark"] .modal-close{background:#26372d!important;color:var(--ink)!important;border-color:var(--line)!important}
  :root[data-theme="dark"] .sample-label{background:#3b3425!important;color:#efca7c!important}
  :root[data-theme="dark"] .ai-card{background:linear-gradient(130deg,#1a2720,#17231b)!important}
  :root[data-theme="dark"] .hero::after,:root[data-theme="dark"] .hero-card::after{opacity:.28}
  @media(max-width:520px){.msc-account-button{padding-right:4px;max-width:38px}.msc-account-button .msc-account-name{display:none}}
  .msc-auth-wall{position:fixed;inset:0;z-index:10000;display:grid;place-items:center;padding:20px;background:#10231dd9;backdrop-filter:blur(8px)}
  .msc-auth-wall[hidden]{display:none!important}
  .msc-auth-card{width:min(440px,100%);padding:28px;border-radius:22px;background:#fff;color:#17231e;box-shadow:0 25px 80px #0005;text-align:center;font-family:system-ui}
  .msc-auth-card h2{margin:0 0 8px;font-size:24px}.msc-auth-card p{margin:0 auto 20px;max-width:340px;color:#637168;font-size:14px;line-height:1.55}
  .msc-google-button{display:flex;justify-content:center;align-items:center;gap:10px;width:100%;padding:13px;border:0;border-radius:12px;background:#26735d;color:#fff;font-size:14px;font-weight:700;cursor:pointer}
  .msc-auth-help{margin-top:14px!important;font-size:11px!important}
`;
document.head.appendChild(loginStyle);

const loginWall = document.createElement("div");
loginWall.className = "msc-auth-wall";
loginWall.hidden = document.body.dataset.authRequired !== "true";
loginWall.innerHTML = `<section class="msc-auth-card"><div style="font-size:32px;margin-bottom:9px">✳</div><h2>Welcome to Mehul Study Circle</h2><p>Sign in with Google to save your notes and daily progress to your account, then continue studying from your devices.</p><button class="msc-google-button" id="mscGoogleSignIn"><span aria-hidden="true">G</span> Continue with Google</button><p class="msc-auth-help">Your account data is private to your Google sign-in. This site is free.</p></section>`;
document.body.appendChild(loginWall);

const accountDialog = document.createElement("div");
accountDialog.className = "msc-account-backdrop";
accountDialog.hidden = true;
accountDialog.setAttribute("role", "dialog");
accountDialog.setAttribute("aria-modal", "true");
accountDialog.setAttribute("aria-labelledby", "mscAccountTitle");
accountDialog.innerHTML = `<section class="msc-account-card"><h2 id="mscAccountTitle">Account settings</h2><p>Customize your name and profile picture for Mehul Study Circle. Your Google account stays unchanged.</p><label for="mscDisplayName">Name shown on this site</label><input id="mscDisplayName" type="text" maxlength="40" autocomplete="name" placeholder="Your name"><label for="mscThemeSelect">Theme for the whole site</label><select id="mscThemeSelect"><option value="light">Light</option><option value="dark">Dark</option></select><p>Applies to Home, Study Space and Dashboard. Save changes to sync it to your account.</p><label for="mscProfileFile">Profile picture</label><input id="mscProfileFile" type="file" accept="image/*"><div class="msc-account-preview"><span id="mscProfilePreview" class="msc-account-avatar"></span><span>Only your account can see this profile.</span></div><div class="msc-account-actions"><button id="mscSaveProfile" class="msc-account-save" type="button">Save changes</button><button id="mscCloseAccount" class="msc-account-close" type="button">Close</button></div><button id="mscSignOut" class="msc-signout" type="button">Sign out</button><div id="mscSignOutConfirm" class="msc-signout-confirm" hidden><p>Are you sure you want to sign out?</p><div class="msc-account-actions"><button id="mscConfirmSignOut" class="msc-confirm-yes" type="button">Yes, sign out</button><button id="mscCancelSignOut" class="msc-confirm-no" type="button">No, stay signed in</button></div></div></section>`;
document.body.appendChild(accountDialog);

const headerActions = document.querySelector(".topbar .nav");
let authButton = null;
let accountButton = null;
function profileName() { return state.profile?.displayName || user?.displayName || "Learner"; }
function profilePhoto() { return state.profile?.photoData || user?.photoURL || ""; }
function fillAvatar(node, name, photo) {
  node.replaceChildren();
  if (photo) {
    const image = document.createElement("img");
    image.src = photo;
    image.alt = "";
    node.append(image);
  } else node.textContent = name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase() || "U";
}
function refreshAccountButton() {
  if (!accountButton || !user) return;
  const name = profileName();
  accountButton.title = `${name} · Account settings`;
  accountButton.setAttribute("aria-label", `${name}, account settings`);
  const avatar = document.createElement("span");
  avatar.className = "msc-account-avatar";
  fillAvatar(avatar, name, profilePhoto());
  const label = document.createElement("span");
  label.className = "msc-account-name";
  label.textContent = name;
  accountButton.replaceChildren(avatar, label);
}
function openAccountSettings() {
  if (!user) return;
  document.getElementById("mscDisplayName").value = profileName();
  document.getElementById("mscThemeSelect").value = state.profile?.theme || localStorage.getItem("msc-theme") || "light";
  document.getElementById("mscProfileFile").value = "";
  const preview = document.getElementById("mscProfilePreview");
  fillAvatar(preview, profileName(), profilePhoto());
  document.getElementById("mscSignOutConfirm").hidden = true;
  accountDialog.hidden = false;
}
let pendingPhotoData = "";
document.getElementById("mscProfileFile").onchange = async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { showError("Choose an image file for your profile picture."); return; }
  if (file.size > 8 * 1024 * 1024) { showError("Choose an image smaller than 8 MB."); event.target.value = ""; return; }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 420 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    pendingPhotoData = canvas.toDataURL("image/jpeg", 0.76);
    if (pendingPhotoData.length > 520000) throw new Error("That image is too large after resizing. Please choose another picture.");
    fillAvatar(document.getElementById("mscProfilePreview"), profileName(), pendingPhotoData);
  } catch (e) { pendingPhotoData = ""; showError(e.message || "Could not read that image. Try another one."); }
};
document.getElementById("mscSaveProfile").onclick = async () => {
  if (!user) return;
  const button = document.getElementById("mscSaveProfile");
  const displayName = document.getElementById("mscDisplayName").value.trim();
  if (displayName.length < 2) return showError("Enter a name with at least 2 characters.");
  button.disabled = true;
  try {
    const photoData = pendingPhotoData || state.profile?.photoData || "";
    const theme = document.getElementById("mscThemeSelect").value === "dark" ? "dark" : "light";
    await setDoc(doc(db, `users/${user.uid}/profile/main`), { displayName, photoData, theme, updatedAt: Date.now() }, { merge: true });
    cacheState({ profile: { ...state.profile, displayName, photoData, theme } });
    applyTheme(theme);
    refreshAccountButton();
    accountDialog.hidden = true;
    showError("Account settings saved.");
  } catch (e) { showError(e.message || "Could not save your profile. Please try again."); }
  finally { button.disabled = false; pendingPhotoData = ""; }
};
document.getElementById("mscCloseAccount").onclick = () => { accountDialog.hidden = true; pendingPhotoData = ""; };
document.getElementById("mscThemeSelect").onchange = event => applyTheme(event.target.value);
accountDialog.addEventListener("click", event => { if (event.target === accountDialog) accountDialog.hidden = true; });
document.getElementById("mscSignOut").onclick = () => { document.getElementById("mscSignOutConfirm").hidden = false; };
document.getElementById("mscCancelSignOut").onclick = () => { document.getElementById("mscSignOutConfirm").hidden = true; };
document.getElementById("mscConfirmSignOut").onclick = async () => {
  try { await signOut(auth); accountDialog.hidden = true; }
  catch (e) { showError(e.message || "Could not sign out. Please try again."); }
};
accountDialog.addEventListener("keydown", event => { if (event.key === "Escape") accountDialog.hidden = true; });

if (headerActions) {
  authButton = document.createElement("button");
  authButton.id = "mscAuthButton";
  authButton.className = "msc-auth-button";
  authButton.textContent = "Sign in";
  authButton.type = "button";
  headerActions.append(authButton);
  authButton.onclick = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => showError(e.message || "Google sign-in could not start. Try again."));
  accountButton = document.createElement("button");
  accountButton.id = "mscAccountButton";
  accountButton.className = "msc-account-button";
  accountButton.type = "button";
  accountButton.hidden = true;
  accountButton.onclick = openAccountSettings;
  headerActions.append(accountButton);
  const reminderButton = document.createElement("button");
  reminderButton.id = "mscReminderButton";
  reminderButton.className = "msc-auth-button";
  reminderButton.textContent = "Enable reminders";
  reminderButton.type = "button";
  reminderButton.title = "Get a study reminder if you miss a day";
  reminderButton.hidden = true;
  headerActions.append(reminderButton);
  reminderButton.onclick = async () => {
    if (!user) return showError("Sign in first to save your reminder settings.");
    if (!window.MEHUL_AI_ENDPOINT) return showError("The secure reminder server has not been connected yet.");
    if (!firebaseVapidKey) return showError("Push reminders need the Firebase Web Push public key to be configured first.");
    if (!(await isSupported())) return showError("Push reminders are not supported in this browser. You can still see a missed-day reminder when you return to the site.");
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return showError("This browser does not support push reminders.");
    try {
      const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
      if (permission !== "granted") return showError("Notifications are blocked. Allow notifications for this site in browser settings, then try again.");
      const registration = await navigator.serviceWorker.register("./firebase-messaging-sw.js");
      const messaging = getMessaging(app);
      const token = await getToken(messaging, { vapidKey: firebaseVapidKey, serviceWorkerRegistration: registration });
      if (!token) throw new Error("Firebase did not create a push token. Please try again.");
      let deviceId = localStorage.getItem(`msc-push-device:${user.uid}`);
      if (!deviceId) {
        deviceId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem(`msc-push-device:${user.uid}`, deviceId);
      }
      await setDoc(doc(db, `users/${user.uid}/devices/web-${deviceId}`), { token, updatedAt: Date.now(), platform: "web" });
      const lastStudyDate = Object.keys(state.daily || {}).sort().at(-1) || "";
      await callReminderWorker({ action: "push-register", deviceId, token, lastStudyDate });
      reminderButton.textContent = "Reminders on";
      showError("Study reminders enabled on this browser.");
    } catch (e) {
      console.error("Push setup failed", e);
      showError(e.message || "Could not enable study reminders. Check your browser permission and try again.");
    }
  };
}

getRedirectResult(auth).catch(e => {
  console.error("Google redirect sign-in failed", e);
  showError(e.message || "Google sign-in could not finish. Please try again.");
});

document.getElementById("mscGoogleSignIn").onclick = async () => {
  const button = document.getElementById("mscGoogleSignIn");
  button.disabled = true;
  const provider = new GoogleAuthProvider();
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia("(max-width: 720px)").matches;
  button.textContent = isMobile ? "Redirecting to Google sign-in…" : "Opening Google sign-in…";
  if (isMobile) {
    try { await signInWithRedirect(auth, provider); }
    catch (e) {
      button.disabled = false;
      button.innerHTML = '<span aria-hidden="true">G</span> Continue with Google';
      showError(e.message || "Google sign-in could not start. Try again.");
    }
    return;
  }
  const waitTimer = setTimeout(() => {
    if (!user) {
      button.disabled = false;
      button.innerHTML = '<span aria-hidden="true">G</span> Try Google sign-in again';
      showError("Google sign-in is still waiting. Allow pop-ups for this site, then try again.");
    }
  }, 20000);
  try {
    await signInWithPopup(auth, provider);
    loginWall.hidden = true;
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">G</span> Continue with Google';
  }
  catch (e) {
    button.disabled = false;
    button.innerHTML = '<span aria-hidden="true">G</span> Continue with Google';
    showError(e.code === "auth/unauthorized-domain" ? "This website address needs to be added to Firebase Authentication → Settings → Authorized domains." : (e.message || "Google sign-in could not start. Try again."));
  } finally { clearTimeout(waitTimer); }
};

async function readCollection(path) {
  const snapshot = await getDocs(collection(db, path));
  return snapshot.docs.map(item => ({ id: item.id, ...item.data() }));
}
async function writeState(next) {
  const base = `users/${user.uid}`;
  await Promise.all([
    ...(next.notes || []).map(item => setDoc(doc(db, `${base}/notes/${item.id}`), item)),
    ...(next.groups || []).map(item => setDoc(doc(db, `${base}/groups/${item.id}`), item)),
    setDoc(doc(db, `${base}/profile/main`), { focusMinutes: next.focusMinutes || 0, displayName: state.profile?.displayName || user.displayName || "Learner", updatedAt: Date.now() }, { merge: true })
  ]);
}
function cacheState(next) {
  state = { ...state, ...next };
  try {
    localStorage.setItem(scopedKey(studyKey), JSON.stringify({ notes: state.notes, groups: state.groups, focusMinutes: state.focusMinutes }));
    localStorage.setItem(scopedKey(dailyKey), JSON.stringify(state.daily));
  } catch { /* Cloud Firestore remains the primary copy after sign-in. */ }
}
async function loadForUser() {
  const base = `users/${user.uid}`;
  const [notes, groups, dailyRows, profiles] = await Promise.all([
    readCollection(`${base}/notes`), readCollection(`${base}/groups`), readCollection(`${base}/daily`), readCollection(`${base}/profile`)
  ]);
  const profile = profiles.find(item => item.id === "main") || {};
  let loaded = {
    notes,
    groups,
    focusMinutes: profile.focusMinutes || 0,
    daily: Object.fromEntries(dailyRows.map(({ id, ...value }) => [id, value])),
    profile: { displayName: profile.displayName || user.displayName || "Learner", photoData: profile.photoData || "", theme: profile.theme || localStorage.getItem("msc-theme") || "light" }
  };
  const legacyNotes = readLocal(studyKey, { notes: [], groups: [], focusMinutes: 0 });
  const legacyDaily = readLocal(dailyKey, {});
  const hasCloudData = notes.length || groups.length || dailyRows.length || profile.focusMinutes;
  const migrationKey = "mehul-study-cloud-migration-v1";
  if (!hasCloudData && !localStorage.getItem(migrationKey) && (legacyNotes.notes?.length || legacyNotes.groups?.length || Object.keys(legacyDaily).length)) {
    loaded = { ...loaded, notes: legacyNotes.notes || [], groups: legacyNotes.groups || [], focusMinutes: legacyNotes.focusMinutes || 0, daily: legacyDaily };
    await writeState(loaded);
    await Promise.all(Object.entries(loaded.daily).map(([day, value]) => setDoc(doc(db, `${base}/daily/${day}`), value)));
  }
  localStorage.setItem(migrationKey, "done");
  cacheState(loaded);
  applyTheme(loaded.profile.theme);
  refreshAccountButton();
  const missedStudyDay = loaded.daily && Object.keys(loaded.daily).sort().at(-1);
  if (missedStudyDay && missedStudyDay < previousIndiaDate(indiaDateKey())) showMissedDayPopup();
  document.body.classList.add("msc-signed-in");
  loginWall.hidden = true;
  document.dispatchEvent(new CustomEvent("mehul:cloud-ready", { detail: { user, state: loaded } }));
}

window.MehulCloud = {
  ready,
  get user() { return user; },
  get state() { return state; },
  async saveStudy(next) {
    cacheState({ ...state, ...next });
    if (!user) return;
    try { await writeState(state); }
    catch (e) { showError("Could not sync this change to your account. Check your connection and Firebase Firestore rules."); console.error("Firebase sync failed", e); }
  },
  async saveDaily(day, value) {
    cacheState({ daily: { ...state.daily, [day]: value } });
    if (!user) return;
    try {
      await Promise.all([
        setDoc(doc(db, `users/${user.uid}/daily/${day}`), value),
        setDoc(doc(db, `users/${user.uid}/profile/main`), { lastStudyDate: day, lastNudgeDate: "" }, { merge: true })
      ]);
      const deviceId = localStorage.getItem(`msc-push-device:${user.uid}`);
      if (deviceId) await callReminderWorker({ action: "push-activity", deviceId, day }).catch(error => console.warn("Could not update push reminder activity.", error));
    }
    catch (e) { showError("Daily progress could not sync to your account. Check your connection and Firestore rules."); console.error("Daily progress sync failed", e); }
  }
};

onAuthStateChanged(auth, async currentUser => {
  user = currentUser;
  const authButton = document.getElementById("mscAuthButton");
  if (authButton) {
    authButton.hidden = Boolean(user);
    authButton.textContent = "Sign in with Google";
    authButton.title = user?.email || "Sign in to save your study data";
  }
  if (accountButton) {
    accountButton.hidden = !user;
    if (user) refreshAccountButton();
  }
  const reminderButton = document.getElementById("mscReminderButton");
  if (reminderButton) reminderButton.hidden = !user;
  if (!user) {
    accountDialog.hidden = true;
    if (document.body.dataset.authRequired === "true") loginWall.hidden = false;
    document.body.classList.remove("msc-signed-in");
    resolveReady({ user: null, state: null });
    return;
  }
  // Remove the blocking sign-in layer as soon as authentication succeeds.
  // Firestore can take longer to load; it must not trap the user behind the login card.
  loginWall.hidden = true;
  document.body.classList.add("msc-signed-in");
  try { await loadForUser(); }
  catch (e) {
    showError(e.code === "permission-denied" ? "Sign-in worked, but Firestore rules are not ready yet. Allow your signed-in user to access only their own data." : "Could not load your account data. Check that Firestore is enabled and try again.");
    console.error("Firebase account load failed", e);
  } finally { resolveReady({ user, state }); }
});

