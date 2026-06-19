import {
  addDoc,
  collection,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { auth, COLLECTIONS, db, isFirebaseConfigured } from "./firebase-config.js";

const consoleStyle = [
  "color: rgb(0, 150, 255)",
  "font-weight: 700"
].join("; ");

export async function logAction(action, details = {}, options = {}) {
  const timestamp = new Date().toISOString();
  const user = auth.currentUser?.email || "anonymous";
  const logEntry = {
    timestamp,
    user,
    action,
    details
  };

  console.log(`%c[LOG] ${timestamp} - ${action}`, consoleStyle, details);

  if (options.persist === false || !isFirebaseConfigured() || !auth.currentUser) {
    return logEntry;
  }

  try {
    await addDoc(collection(db, COLLECTIONS.logs), {
      ...logEntry,
      createdAt: serverTimestamp()
    });
  } catch (error) {
    console.warn("%c[LOG] Firestore log skipped", consoleStyle, error.message);
  }

  return logEntry;
}

export function logError(action, error, details = {}) {
  const message = error?.message || "Unknown error";
  return logAction(action, {
    ...details,
    error: message
  }, {
    persist: false
  });
}
