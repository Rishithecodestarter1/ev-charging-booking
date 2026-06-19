import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import {
  getDownloadURL,
  ref as storageRef,
  uploadBytes
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";
import { requireRole } from "./auth.js";
import { COLLECTIONS, db, storage } from "./firebase-config.js";
import { logAction, logError } from "./logging.js";
import {
  $,
  $$,
  clearMessage,
  ensureDateIsNotPast,
  escapeHTML,
  formatCapacity,
  formatDate,
  formatSlotTime,
  getGoogleMapsUrl,
  getReferenceId,
  getStatusClass,
  isValidLatitude,
  isValidLongitude,
  readForm,
  setButtonLoading,
  showMessage,
  sortByDateAndTime,
  toNumber,
  toPositiveInteger,
  validatePhone
} from "./utils.js";

const state = {
  profile: null,
  bunks: [],
  currentSlots: [],
  counts: {
    slots: 0,
    bookings: 0
  }
};

function setActiveSection(sectionId) {
  $$("[data-section-target]").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.sectionTarget === sectionId);
  });

  $$("[data-dashboard-section]").forEach((section) => {
    section.classList.toggle("is-active", section.id === sectionId);
  });
}

function updateSummary() {
  $("#admin-bunk-count").textContent = String(state.bunks.length);
  $("#admin-slot-count").textContent = String(state.counts.slots);
  $("#admin-booking-count").textContent = String(state.counts.bookings);
}

function resetBunkForm() {
  const form = $("#bunk-form");
  form?.reset();
  $("#bunk-id").value = "";
  $("#existing-image-url").value = "";
  $("#save-bunk-button").textContent = "Save bunk";
  clearMessage("#admin-message");
}

function resetSlotForm() {
  const form = $("#slot-form");
  form?.reset();
  $("#slot-id").value = "";
  $("#save-slot-button").textContent = "Save slot";
}

function validateBunkForm(data, imageFile) {
  if (!data.bunkName?.trim()) return "Bunk name is required.";
  if (!data.address?.trim()) return "Address is required.";
  if (!validatePhone(data.mobile)) return "Enter a valid mobile number.";
  if (!isValidLatitude(data.latitude)) return "Latitude must be between -90 and 90.";
  if (!isValidLongitude(data.longitude)) return "Longitude must be between -180 and 180.";
  if (!data.bunkId && !imageFile) return "Upload a bunk image for new bunk records.";
  return "";
}

function validateSlotForm(data, selectedBunkId) {
  if (!selectedBunkId) return "Select a bunk before saving a slot.";
  if (!data.date) return "Slot date is required.";
  if (!ensureDateIsNotPast(data.date)) return "Slot date cannot be in the past.";
  if (!data.startTime || !data.endTime) return "Start time and end time are required.";
  if (data.startTime >= data.endTime) return "End time must be later than start time.";
  if (toPositiveInteger(data.capacity) < 1) return "Capacity must be at least 1.";
  return "";
}

function safeFileName(fileName) {
  return String(fileName || "bunk-image")
    .replace(/[^a-z0-9.\-_]/gi, "-")
    .toLowerCase();
}

async function uploadBunkImage(file, bunkName) {
  if (!file) return "";

  const path = `bunks/${state.profile.uid}/${Date.now()}-${safeFileName(file.name || bunkName)}`;
  const imageRef = storageRef(storage, path);
  const snapshot = await uploadBytes(imageRef, file);
  const downloadUrl = await getDownloadURL(snapshot.ref);

  await logAction("ADMIN_UPLOAD_BUNK_IMAGE", {
    admin: state.profile.email,
    bunkName,
    path
  });

  return downloadUrl;
}

async function loadCounts() {
  const [slotsSnap, bookingsSnap] = await Promise.all([
    getDocs(collection(db, COLLECTIONS.slots)),
    getDocs(collection(db, COLLECTIONS.bookings))
  ]);

  state.counts.slots = slotsSnap.size;
  state.counts.bookings = bookingsSnap.size;
}

async function loadBunks() {
  const snapshot = await getDocs(collection(db, COLLECTIONS.bunks));
  state.bunks = snapshot.docs
    .map((bunkDoc) => ({
      id: bunkDoc.id,
      ...bunkDoc.data()
    }))
    .filter((bunk) => bunk.deleted !== true)
    .sort((a, b) => String(a.bunkName || "").localeCompare(String(b.bunkName || "")));

  renderBunksTable();
  renderBunkSelect();
  updateSummary();
}

async function refreshDashboard() {
  await Promise.all([
    loadCounts(),
    loadBunks()
  ]);
  updateSummary();
}

function renderBunksTable() {
  const tableBody = $("#bunks-table-body");

  if (!tableBody) return;

  if (!state.bunks.length) {
    tableBody.innerHTML = `<tr><td colspan="5">No bunks available. Add your first bunk location.</td></tr>`;
    return;
  }

  tableBody.innerHTML = state.bunks.map((bunk) => {
    const mapsUrl = getGoogleMapsUrl(bunk.latitude, bunk.longitude);
    return `
      <tr>
        <td>${escapeHTML(bunk.bunkName)}</td>
        <td>${escapeHTML(bunk.address)}</td>
        <td>${escapeHTML(bunk.mobile)}</td>
        <td><a class="link-action" href="${mapsUrl}" target="_blank" rel="noopener">Map link</a></td>
        <td>
          <div class="table-actions">
            <button type="button" class="table-action" data-bunk-action="edit" data-bunk-id="${escapeHTML(bunk.id)}">Edit</button>
            <button type="button" class="table-action danger-action" data-bunk-action="delete" data-bunk-id="${escapeHTML(bunk.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function renderBunkSelect() {
  const select = $("#slot-bunk-select");
  if (!select) return;

  const selectedValue = select.value;
  select.innerHTML = `<option value="">Choose a bunk</option>` + state.bunks.map((bunk) => {
    return `<option value="${escapeHTML(bunk.id)}">${escapeHTML(bunk.bunkName)}</option>`;
  }).join("");

  if (state.bunks.some((bunk) => bunk.id === selectedValue)) {
    select.value = selectedValue;
  }
}

async function handleBunkSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const saveButton = $("#save-bunk-button");
  const data = readForm(form);
  const imageFile = $("#bunk-image").files?.[0] || null;
  const validationError = validateBunkForm(data, imageFile);

  if (validationError) {
    showMessage("#admin-message", validationError, "error");
    logAction("ADMIN_BUNK_VALIDATION_FAILED", { reason: validationError, admin: state.profile.email });
    return;
  }

  setButtonLoading(saveButton, true, "Saving bunk");

  try {
    const imageUrl = imageFile
      ? await uploadBunkImage(imageFile, data.bunkName)
      : data.existingImageUrl;

    const payload = {
      bunkName: data.bunkName.trim(),
      address: data.address.trim(),
      mobile: data.mobile.trim(),
      latitude: toNumber(data.latitude),
      longitude: toNumber(data.longitude),
      imageUrl,
      createdBy: state.profile.uid,
      deleted: false,
      updatedAt: serverTimestamp()
    };

    if (data.bunkId) {
      await updateDoc(doc(db, COLLECTIONS.bunks, data.bunkId), payload);
      await logAction("ADMIN_EDIT_BUNK", {
        message: `Admin ${state.profile.name} updated bunk ${payload.bunkName}`,
        bunkId: data.bunkId,
        bunkName: payload.bunkName,
        admin: state.profile.email
      });
      showMessage("#admin-message", "Bunk details updated.", "success");
    } else {
      const created = await addDoc(collection(db, COLLECTIONS.bunks), {
        ...payload,
        createdAt: serverTimestamp()
      });
      await logAction("ADMIN_ADD_BUNK", {
        message: `Admin ${state.profile.name} added bunk ${payload.bunkName}`,
        bunkId: created.id,
        bunkName: payload.bunkName,
        admin: state.profile.email
      });
      showMessage("#admin-message", "Bunk added successfully.", "success");
    }

    resetBunkForm();
    await refreshDashboard();
    setActiveSection("manage-bunks");
  } catch (error) {
    logError("ADMIN_SAVE_BUNK_ERROR", error, { admin: state.profile.email });
    showMessage("#admin-message", error.message, "error");
  } finally {
    setButtonLoading(saveButton, false);
  }
}

function editBunk(bunkId) {
  const bunk = state.bunks.find((item) => item.id === bunkId);
  if (!bunk) return;

  $("#bunk-id").value = bunk.id;
  $("#existing-image-url").value = bunk.imageUrl || "";
  $("#bunk-name").value = bunk.bunkName || "";
  $("#bunk-address").value = bunk.address || "";
  $("#bunk-mobile").value = bunk.mobile || "";
  $("#bunk-latitude").value = bunk.latitude ?? "";
  $("#bunk-longitude").value = bunk.longitude ?? "";
  $("#save-bunk-button").textContent = "Update bunk";
  setActiveSection("add-bunk");
  showMessage("#admin-message", "Bunk loaded for editing.", "info");
  logAction("ADMIN_EDIT_BUNK_OPEN", { bunkId, admin: state.profile.email });
}

async function deleteBunk(bunkId) {
  const bunk = state.bunks.find((item) => item.id === bunkId);
  if (!bunk) return;

  const confirmed = window.confirm(`Delete ${bunk.bunkName}? This will hide it from users.`);
  if (!confirmed) {
    logAction("ADMIN_DELETE_BUNK_CANCELLED", { bunkId, bunkName: bunk.bunkName, admin: state.profile.email });
    return;
  }

  try {
    await updateDoc(doc(db, COLLECTIONS.bunks, bunkId), {
      deleted: true,
      deletedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await logAction("ADMIN_DELETE_BUNK", {
      bunkId,
      bunkName: bunk.bunkName,
      admin: state.profile.email
    });
    showMessage("#admin-message", "Bunk deleted from active listings.", "success");
    await refreshDashboard();
  } catch (error) {
    logError("ADMIN_DELETE_BUNK_ERROR", error, { bunkId });
    showMessage("#admin-message", error.message, "error");
  }
}

async function loadSlotsForSelectedBunk() {
  const bunkId = $("#slot-bunk-select")?.value;
  const tableBody = $("#slots-table-body");

  resetSlotForm();

  if (!bunkId) {
    state.currentSlots = [];
    if (tableBody) {
      tableBody.innerHTML = `<tr><td colspan="5">Choose a bunk to manage slots.</td></tr>`;
    }
    return;
  }

  const bunkRef = doc(db, COLLECTIONS.bunks, bunkId);
  const slotQuery = query(collection(db, COLLECTIONS.slots), where("bunkId", "==", bunkRef));
  const snapshot = await getDocs(slotQuery);

  state.currentSlots = snapshot.docs
    .map((slotDoc) => ({
      id: slotDoc.id,
      ...slotDoc.data()
    }))
    .sort(sortByDateAndTime);

  renderSlotsTable();
  logAction("ADMIN_LOAD_SLOTS", { bunkId, slotCount: state.currentSlots.length, admin: state.profile.email });
}

function renderSlotsTable() {
  const tableBody = $("#slots-table-body");
  if (!tableBody) return;

  if (!state.currentSlots.length) {
    tableBody.innerHTML = `<tr><td colspan="5">No slots found for this bunk.</td></tr>`;
    return;
  }

  tableBody.innerHTML = state.currentSlots.map((slot) => {
    const statusClass = getStatusClass(slot.status);
    return `
      <tr>
        <td>${escapeHTML(formatDate(slot.date))}</td>
        <td>${escapeHTML(formatSlotTime(slot))}</td>
        <td>${escapeHTML(formatCapacity(slot))}</td>
        <td><span class="pill ${statusClass}">${escapeHTML(slot.status || "available")}</span></td>
        <td>
          <div class="table-actions">
            <button type="button" class="table-action" data-slot-action="edit" data-slot-id="${escapeHTML(slot.id)}">Edit</button>
            <button type="button" class="table-action danger-action" data-slot-action="delete" data-slot-id="${escapeHTML(slot.id)}">Delete</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

async function handleSlotSubmit(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const saveButton = $("#save-slot-button");
  const data = readForm(form);
  const selectedBunkId = $("#slot-bunk-select")?.value || "";
  const validationError = validateSlotForm(data, selectedBunkId);

  if (validationError) {
    showMessage("#admin-message", validationError, "error");
    logAction("ADMIN_SLOT_VALIDATION_FAILED", { reason: validationError, admin: state.profile.email });
    return;
  }

  const existingSlot = state.currentSlots.find((slot) => slot.id === data.slotId);
  const capacity = toPositiveInteger(data.capacity);
  const bookedCount = Number(existingSlot?.bookedCount || 0);

  if (capacity < bookedCount) {
    showMessage("#admin-message", "Capacity cannot be lower than the number of existing bookings.", "error");
    return;
  }

  setButtonLoading(saveButton, true, "Saving slot");

  try {
    const payload = {
      bunkId: doc(db, COLLECTIONS.bunks, selectedBunkId),
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      capacity,
      bookedCount,
      status: capacity <= bookedCount ? "full" : "available",
      updatedAt: serverTimestamp()
    };

    if (data.slotId) {
      await updateDoc(doc(db, COLLECTIONS.slots, data.slotId), payload);
      await logAction("ADMIN_EDIT_SLOT", {
        slotId: data.slotId,
        bunkId: selectedBunkId,
        admin: state.profile.email
      });
      showMessage("#admin-message", "Slot updated.", "success");
    } else {
      const created = await addDoc(collection(db, COLLECTIONS.slots), {
        ...payload,
        bookedCount: 0,
        createdAt: serverTimestamp()
      });
      await logAction("ADMIN_ADD_SLOT", {
        slotId: created.id,
        bunkId: selectedBunkId,
        admin: state.profile.email
      });
      showMessage("#admin-message", "Slot added.", "success");
    }

    resetSlotForm();
    await loadSlotsForSelectedBunk();
    await loadCounts();
    updateSummary();
  } catch (error) {
    logError("ADMIN_SAVE_SLOT_ERROR", error, { bunkId: selectedBunkId });
    showMessage("#admin-message", error.message, "error");
  } finally {
    setButtonLoading(saveButton, false);
  }
}

function editSlot(slotId) {
  const slot = state.currentSlots.find((item) => item.id === slotId);
  if (!slot) return;

  $("#slot-id").value = slot.id;
  $("#slot-date").value = slot.date || "";
  $("#slot-start-time").value = slot.startTime || "";
  $("#slot-end-time").value = slot.endTime || "";
  $("#slot-capacity").value = slot.capacity || "";
  $("#save-slot-button").textContent = "Update slot";
  showMessage("#admin-message", "Slot loaded for editing.", "info");
  logAction("ADMIN_EDIT_SLOT_OPEN", { slotId, bunkId: getReferenceId(slot.bunkId), admin: state.profile.email });
}

async function deleteSlot(slotId) {
  const slot = state.currentSlots.find((item) => item.id === slotId);
  if (!slot) return;

  const confirmed = window.confirm("Delete this slot?");
  if (!confirmed) {
    logAction("ADMIN_DELETE_SLOT_CANCELLED", { slotId, admin: state.profile.email });
    return;
  }

  try {
    await deleteDoc(doc(db, COLLECTIONS.slots, slotId));
    await logAction("ADMIN_DELETE_SLOT", {
      slotId,
      bunkId: getReferenceId(slot.bunkId),
      admin: state.profile.email
    });
    showMessage("#admin-message", "Slot deleted.", "success");
    await loadSlotsForSelectedBunk();
    await loadCounts();
    updateSummary();
  } catch (error) {
    logError("ADMIN_DELETE_SLOT_ERROR", error, { slotId });
    showMessage("#admin-message", error.message, "error");
  }
}

function bindAdminEvents() {
  $("#bunk-form")?.addEventListener("submit", handleBunkSubmit);
  $("#reset-bunk-form")?.addEventListener("click", resetBunkForm);
  $("#slot-form")?.addEventListener("submit", handleSlotSubmit);
  $("#reset-slot-form")?.addEventListener("click", resetSlotForm);
  $("#slot-bunk-select")?.addEventListener("change", loadSlotsForSelectedBunk);

  $("#bunks-table-body")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-bunk-action]");
    if (!button) return;
    const action = button.dataset.bunkAction;
    const bunkId = button.dataset.bunkId;

    if (action === "edit") editBunk(bunkId);
    if (action === "delete") deleteBunk(bunkId);
  });

  $("#slots-table-body")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-slot-action]");
    if (!button) return;
    const action = button.dataset.slotAction;
    const slotId = button.dataset.slotId;

    if (action === "edit") editSlot(slotId);
    if (action === "delete") deleteSlot(slotId);
  });
}

export async function initAdminPage() {
  state.profile = await requireRole("admin", "#admin-message");
  if (!state.profile) return;

  $("#admin-welcome").textContent = `Welcome, ${state.profile.name || "Admin"}`;
  bindAdminEvents();

  try {
    await refreshDashboard();
    await logAction("ADMIN_DASHBOARD_VIEW", {
      admin: state.profile.email
    });
  } catch (error) {
    logError("ADMIN_DASHBOARD_LOAD_ERROR", error, { admin: state.profile.email });
    showMessage("#admin-message", error.message, "error");
  }
}
