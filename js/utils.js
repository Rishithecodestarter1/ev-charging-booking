export const DEFAULT_LOCATION = {
  lat: 12.9716,
  lng: 77.5946,
  label: "Bengaluru"
};

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function getPageName() {
  const fileName = window.location.pathname.split("/").pop() || "index.html";
  return fileName.toLowerCase();
}

export function redirectTo(path) {
  window.location.href = path;
}

export function readForm(form) {
  return Object.fromEntries(new FormData(form).entries());
}

export function showMessage(target, message, type = "info") {
  const element = typeof target === "string" ? $(target) : target;
  if (!element) return;

  element.textContent = message || "";
  element.className = `message-banner is-visible ${type}`;

  if (!message) {
    element.className = "message-banner";
  }
}

export function clearMessage(target) {
  showMessage(target, "");
}

export function setButtonLoading(button, isLoading, loadingText = "Please wait") {
  if (!button) return;

  if (isLoading) {
    button.dataset.originalText = button.textContent;
    button.textContent = loadingText;
    button.disabled = true;
    return;
  }

  button.textContent = button.dataset.originalText || button.textContent;
  button.disabled = false;
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

export function validatePassword(password) {
  return String(password || "").length >= 6;
}

export function validateName(name) {
  return String(name || "").trim().length > 0;
}

export function validatePhone(phone) {
  return /^[0-9+\-\s()]{7,18}$/.test(String(phone || "").trim());
}

export function isValidLatitude(value) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue >= -90 && numberValue <= 90;
}

export function isValidLongitude(value) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) && numberValue >= -180 && numberValue <= 180;
}

export function toNumber(value, fallback = 0) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? numberValue : fallback;
}

export function toPositiveInteger(value, fallback = 0) {
  const numberValue = Number.parseInt(value, 10);
  return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : fallback;
}

export function escapeHTML(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function normalizeText(value) {
  return String(value || "").trim().toLowerCase();
}

export function getGoogleMapsUrl(latitude, longitude) {
  return `https://www.google.com/maps?q=${encodeURIComponent(latitude)},${encodeURIComponent(longitude)}`;
}

export function formatDate(dateValue) {
  if (!dateValue) return "Not set";
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return dateValue;
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "2-digit"
  }).format(date);
}

export function formatTime(timeValue) {
  if (!timeValue) return "Not set";
  const date = new Date(`2000-01-01T${timeValue}`);
  if (Number.isNaN(date.getTime())) return timeValue;
  return new Intl.DateTimeFormat("en", {
    hour: "numeric",
    minute: "2-digit"
  }).format(date);
}

export function formatSlotTime(slot) {
  return `${formatTime(slot.startTime)} to ${formatTime(slot.endTime)}`;
}

export function getAvailableCount(slot) {
  return Math.max(0, Number(slot.capacity || 0));
}

export function formatCapacity(slot) {
  const available = getAvailableCount(slot);
  const total = available + Number(slot.bookedCount || 0);
  return `Available: ${available}/${total} slots`;
}

export function getStatusClass(status) {
  if (status === "confirmed" || status === "available") return "success";
  if (status === "cancelled") return "danger";
  if (status === "full") return "warning";
  return "info";
}

export function getReferenceId(value) {
  if (!value) return "";
  if (typeof value === "string") return value;
  if (value.id) return value.id;
  if (value.path) return value.path.split("/").pop();
  return "";
}

export function buildSlotStart(slot) {
  const dateValue = slot?.date;
  const timeValue = slot?.startTime;
  if (!dateValue || !timeValue) return null;

  const date = new Date(`${dateValue}T${timeValue}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function canCancelBooking(slot) {
  const slotStart = buildSlotStart(slot);
  if (!slotStart) return false;
  const oneHour = 60 * 60 * 1000;
  return slotStart.getTime() - Date.now() > oneHour;
}

export function sortByDateAndTime(a, b) {
  const first = `${a.date || ""} ${a.startTime || ""}`;
  const second = `${b.date || ""} ${b.startTime || ""}`;
  return first.localeCompare(second);
}

export function ensureDateIsNotPast(dateValue) {
  if (!dateValue) return false;
  const selected = new Date(`${dateValue}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return selected.getTime() >= today.getTime();
}

export function getSafeImageUrl(imageUrl) {
  return imageUrl || "./assets/images/ev-station.svg";
}
