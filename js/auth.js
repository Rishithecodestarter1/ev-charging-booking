import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { auth, COLLECTIONS, db, isFirebaseConfigured } from "./firebase-config.js";
import { logAction, logError } from "./logging.js";
import {
  $,
  $$,
  clearMessage,
  getPageName,
  readForm,
  redirectTo,
  setButtonLoading,
  showMessage,
  validateEmail,
  validateName,
  validatePassword
} from "./utils.js";

let currentUserProfile = null;

const roleRedirects = {
  admin: "admin.html",
  user: "user.html"
};

function saveSession(profile) {
  try {
    sessionStorage.setItem("evUserRole", profile.role);
    sessionStorage.setItem("evUserName", profile.name || "");
  } catch (error) {
    console.warn("Session storage unavailable", error.message);
  }
}

function clearSession() {
  try {
    sessionStorage.removeItem("evUserRole");
    sessionStorage.removeItem("evUserName");
  } catch (error) {
    console.warn("Session storage unavailable", error.message);
  }
}

function redirectByRole(role) {
  redirectTo(roleRedirects[role] || "user.html");
}

function mapAuthError(error) {
  const messages = {
    "auth/email-already-in-use": "This email is already registered.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/user-not-found": "No account exists for this email.",
    "auth/wrong-password": "Invalid email or password.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/network-request-failed": "Network error. Check your internet connection."
  };

  return messages[error?.code] || error?.message || "Authentication failed.";
}

function ensureFirebaseReady(messageTarget) {
  if (isFirebaseConfigured()) {
    return true;
  }

  showMessage(
    messageTarget,
    "Firebase is not configured yet. Replace the placeholders in js/firebase-config.js.",
    "error"
  );
  logAction("FIREBASE_CONFIG_MISSING", {}, { persist: false });
  return false;
}

export async function loadUserProfile(uid) {
  if (!uid) return null;

  const profileSnap = await getDoc(doc(db, COLLECTIONS.users, uid));
  if (!profileSnap.exists()) {
    currentUserProfile = null;
    return null;
  }

  currentUserProfile = {
    uid,
    ...profileSnap.data()
  };
  saveSession(currentUserProfile);
  return currentUserProfile;
}

export async function register(email, password, name, role, messageTarget = "#auth-message") {
  clearMessage(messageTarget);
  const cleanEmail = String(email || "").trim();
  const cleanName = String(name || "").trim();
  const cleanRole = role === "admin" ? "admin" : "user";

  if (!validateEmail(cleanEmail)) {
    showMessage(messageTarget, "Enter a valid email address.", "error");
    logAction("USER_REGISTER_VALIDATION_FAILED", { reason: "invalid_email", email: cleanEmail }, { persist: false });
    return null;
  }

  if (!validatePassword(password)) {
    showMessage(messageTarget, "Password must be at least 6 characters.", "error");
    logAction("USER_REGISTER_VALIDATION_FAILED", { reason: "weak_password", email: cleanEmail }, { persist: false });
    return null;
  }

  if (!validateName(cleanName)) {
    showMessage(messageTarget, "Name is required.", "error");
    logAction("USER_REGISTER_VALIDATION_FAILED", { reason: "missing_name", email: cleanEmail }, { persist: false });
    return null;
  }

  if (!ensureFirebaseReady(messageTarget)) {
    return null;
  }

  try {
    logAction("USER_REGISTER_ATTEMPT", { email: cleanEmail, role: cleanRole }, { persist: false });
    const credential = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    const profile = {
      uid: credential.user.uid,
      email: cleanEmail,
      role: cleanRole,
      name: cleanName,
      createdAt: serverTimestamp()
    };

    await setDoc(doc(db, COLLECTIONS.users, credential.user.uid), profile);
    currentUserProfile = {
      ...profile,
      createdAt: new Date().toISOString()
    };
    saveSession(currentUserProfile);
    await logAction("USER_REGISTER", { email: cleanEmail, role: cleanRole, name: cleanName });
    showMessage(messageTarget, "Account created. Redirecting now.", "success");
    redirectByRole(cleanRole);
    return currentUserProfile;
  } catch (error) {
    logError("USER_REGISTER_ERROR", error, { email: cleanEmail, role: cleanRole });
    showMessage(messageTarget, mapAuthError(error), "error");
    return null;
  }
}

export async function login(email, password, messageTarget = "#auth-message") {
  clearMessage(messageTarget);
  const cleanEmail = String(email || "").trim();

  if (!validateEmail(cleanEmail)) {
    showMessage(messageTarget, "Enter a valid email address.", "error");
    logAction("USER_LOGIN_VALIDATION_FAILED", { reason: "invalid_email", email: cleanEmail }, { persist: false });
    return null;
  }

  if (!validatePassword(password)) {
    showMessage(messageTarget, "Password must be at least 6 characters.", "error");
    logAction("USER_LOGIN_VALIDATION_FAILED", { reason: "short_password", email: cleanEmail }, { persist: false });
    return null;
  }

  if (!ensureFirebaseReady(messageTarget)) {
    return null;
  }

  try {
    logAction("USER_LOGIN_ATTEMPT", { email: cleanEmail }, { persist: false });
    const credential = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const profile = await loadUserProfile(credential.user.uid);

    if (!profile) {
      await signOut(auth);
      showMessage(messageTarget, "User profile was not found in Firestore.", "error");
      logAction("USER_LOGIN_PROFILE_MISSING", { email: cleanEmail }, { persist: false });
      return null;
    }

    await logAction("USER_LOGIN", { email: cleanEmail, role: profile.role });
    showMessage(messageTarget, "Login successful. Redirecting now.", "success");
    redirectByRole(profile.role);
    return profile;
  } catch (error) {
    logError("USER_LOGIN_ERROR", error, { email: cleanEmail });
    showMessage(messageTarget, mapAuthError(error), "error");
    return null;
  }
}

export async function logout() {
  const email = auth.currentUser?.email || "anonymous";
  await logAction("USER_LOGOUT", { email });
  await signOut(auth);
  currentUserProfile = null;
  clearSession();
  redirectTo("index.html");
}

export function waitForAuthState() {
  return new Promise((resolve) => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      unsubscribe();

      if (!firebaseUser) {
        currentUserProfile = null;
        resolve({ user: null, profile: null });
        return;
      }

      try {
        const profile = await loadUserProfile(firebaseUser.uid);
        resolve({ user: firebaseUser, profile });
      } catch (error) {
        logError("AUTH_PROFILE_LOAD_ERROR", error, { uid: firebaseUser.uid });
        resolve({ user: firebaseUser, profile: null });
      }
    });
  });
}

export function checkAuthState() {
  return onAuthStateChanged(auth, async (firebaseUser) => {
    const page = getPageName();

    if (!firebaseUser) {
      currentUserProfile = null;
      clearSession();
      if (page === "admin.html" || page === "user.html") {
        logAction("AUTH_REQUIRED_REDIRECT", { page }, { persist: false });
        redirectTo("index.html");
      }
      return;
    }

    const profile = await loadUserProfile(firebaseUser.uid);

    if (!profile) {
      if (page !== "index.html") {
        showMessage(".message-banner", "Profile not found. Please login again.", "error");
        redirectTo("index.html");
      }
      return;
    }

    if (page === "index.html") {
      redirectByRole(profile.role);
      return;
    }

    if (page === "admin.html" && profile.role !== "admin") {
      logAction("ADMIN_UNAUTHORIZED_ACCESS", { email: profile.email, page });
      redirectTo("user.html");
      return;
    }

    if (page === "user.html" && profile.role !== "user") {
      logAction("USER_PORTAL_ADMIN_REDIRECT", { email: profile.email, page });
      redirectTo("admin.html");
    }
  });
}

export async function requireRole(role, messageTarget = ".message-banner") {
  const { user, profile } = await waitForAuthState();

  if (!user) {
    showMessage(messageTarget, "Please login to continue.", "error");
    redirectTo("index.html");
    return null;
  }

  if (!profile || profile.role !== role) {
    showMessage(messageTarget, "You are not authorised to access this page.", "error");
    logAction("ROLE_CHECK_FAILED", {
      expectedRole: role,
      actualRole: profile?.role || "none"
    });
    redirectByRole(profile?.role || "user");
    return null;
  }

  return profile;
}

export function getCurrentUser() {
  return auth.currentUser;
}

export async function getCurrentUserProfile() {
  if (currentUserProfile) {
    return currentUserProfile;
  }

  if (!auth.currentUser) {
    return null;
  }

  return loadUserProfile(auth.currentUser.uid);
}

export function attachAuthForms() {
  const loginForm = $("#login-form");
  const registerForm = $("#register-form");

  $$("[data-auth-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      const mode = button.dataset.authTab;
      $$("[data-auth-tab]").forEach((tab) => {
        const active = tab.dataset.authTab === mode;
        tab.classList.toggle("is-active", active);
        tab.setAttribute("aria-selected", String(active));
      });
      $$("[data-auth-panel]").forEach((panel) => {
        panel.classList.toggle("is-hidden", panel.dataset.authPanel !== mode);
      });
      clearMessage("#auth-message");
      logAction("AUTH_TAB_SWITCH", { mode }, { persist: false });
    });
  });

  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = loginForm.querySelector("button[type='submit']");
    const formData = readForm(loginForm);

    setButtonLoading(submitButton, true, "Logging in");
    await login(formData.email, formData.password);
    setButtonLoading(submitButton, false);
  });

  registerForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitButton = registerForm.querySelector("button[type='submit']");
    const formData = readForm(registerForm);

    setButtonLoading(submitButton, true, "Creating");
    await register(formData.email, formData.password, formData.name, formData.role);
    setButtonLoading(submitButton, false);
  });
}
