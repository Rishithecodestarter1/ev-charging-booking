import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";

/*
  Replace these placeholder values with the Web App config from:
  Firebase Console -> Project settings -> General -> Your apps.
*/
export const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY",
  authDomain: "YOUR_FIREBASE_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_FIREBASE_PROJECT_ID",
  storageBucket: "YOUR_FIREBASE_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_FIREBASE_MESSAGING_SENDER_ID",
  appId: "YOUR_FIREBASE_APP_ID"
};

export const COLLECTIONS = {
  users: "users",
  bunks: "bunks",
  slots: "slots",
  bookings: "bookings",
  logs: "logs"
};

const placeholderPrefix = "YOUR_";

export function isFirebaseConfigured() {
  return Object.values(firebaseConfig).every((value) => {
    const text = String(value || "");
    return text.length > 0 && !text.includes(placeholderPrefix);
  });
}

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
