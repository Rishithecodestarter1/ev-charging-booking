import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import { requireRole } from "./auth.js";
import { COLLECTIONS, db } from "./firebase-config.js";
import { logAction, logError } from "./logging.js";
import {
  $,
  buildSlotStart,
  canCancelBooking,
  escapeHTML,
  formatCapacity,
  formatDate,
  formatSlotTime,
  getGoogleMapsUrl,
  getSafeImageUrl,
  getStatusClass,
  getReferenceId,
  showMessage,
  sortByDateAndTime
} from "./utils.js";
import {
  focusBunk,
  initMap,
  renderBunkMarkers,
  searchBunks
} from "./map.js";

const state = {
  profile: null,
  bunks: [],
  filteredBunks: [],
  selectedBunk: null,
  selectedSlots: [],
  bookings: [],
  availableSlotCount: 0
};

let searchTimer = null;

function updateSummary() {
  $("#user-bunk-count").textContent = String(state.bunks.length);
  $("#user-available-count").textContent = String(state.availableSlotCount);
  $("#user-booking-count").textContent = String(state.bookings.length);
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

  state.filteredBunks = [...state.bunks];
}

async function loadAvailableSlotCount() {
  const snapshot = await getDocs(collection(db, COLLECTIONS.slots));
  state.availableSlotCount = snapshot.docs
    .map((slotDoc) => slotDoc.data())
    .filter((slot) => {
      const slotStart = buildSlotStart(slot);
      return slot.status === "available" && Number(slot.capacity || 0) > 0 && slotStart && slotStart.getTime() >= Date.now();
    }).length;
}

function renderBunkList(bunks = state.filteredBunks) {
  const list = $("#bunk-list");
  if (!list) return;

  if (!bunks.length) {
    list.innerHTML = `<p class="empty-state">No matching bunks found.</p>`;
    return;
  }

  list.innerHTML = bunks.map((bunk) => `
    <button type="button" class="bunk-card" data-bunk-id="${escapeHTML(bunk.id)}">
      <h3>${escapeHTML(bunk.bunkName)}</h3>
      <p>${escapeHTML(bunk.address)}</p>
      <span class="pill success">View slots</span>
    </button>
  `).join("");
}

function renderDetailLoading(bunk) {
  const panel = $("#bunk-detail-panel");
  if (!panel) return;

  panel.innerHTML = `
    <div class="detail-grid">
      <img class="detail-image" src="${escapeHTML(getSafeImageUrl(bunk.imageUrl))}" alt="${escapeHTML(bunk.bunkName)}">
      <div>
        <h3>${escapeHTML(bunk.bunkName)}</h3>
        <p class="loading-inline">Loading available slots...</p>
      </div>
    </div>
  `;
}

function renderBunkDetails(bunk, slots) {
  const panel = $("#bunk-detail-panel");
  if (!panel) return;

  const mapsUrl = getGoogleMapsUrl(bunk.latitude, bunk.longitude);
  const slotCards = slots.length
    ? slots.map(renderSlotCard).join("")
    : `<p class="empty-state">No available upcoming slots for this bunk.</p>`;

  panel.innerHTML = `
    <div class="detail-grid">
      <img class="detail-image" src="${escapeHTML(getSafeImageUrl(bunk.imageUrl))}" alt="${escapeHTML(bunk.bunkName)}">
      <div>
        <p class="eyebrow">Bunk details</p>
        <h3>${escapeHTML(bunk.bunkName)}</h3>
        <p>${escapeHTML(bunk.address)}</p>
        <p>Mobile: ${escapeHTML(bunk.mobile)}</p>
        <a class="link-action" href="${mapsUrl}" target="_blank" rel="noopener">Open location</a>
      </div>
    </div>
    <div class="slot-list">
      ${slotCards}
    </div>
  `;
}

function renderSlotCard(slot) {
  const available = Number(slot.capacity || 0);
  const isBookable = slot.status === "available" && available > 0;
  const statusClass = getStatusClass(isBookable ? "available" : slot.status || "full");
  const disabled = isBookable ? "" : "disabled";

  return `
    <article class="slot-card">
      <div>
        <h4>${escapeHTML(formatDate(slot.date))}</h4>
        <div class="slot-meta">
          <span class="pill">${escapeHTML(formatSlotTime(slot))}</span>
          <span class="pill ${statusClass}">${escapeHTML(formatCapacity(slot))}</span>
        </div>
      </div>
      <div class="vehicle-field">
        <label for="vehicle-${escapeHTML(slot.id)}">Vehicle number</label>
        <input id="vehicle-${escapeHTML(slot.id)}" class="vehicle-input" data-slot-vehicle="${escapeHTML(slot.id)}" type="text" placeholder="Optional">
        <button type="button" class="primary-action" data-book-slot="${escapeHTML(slot.id)}" ${disabled}>Book Now</button>
      </div>
    </article>
  `;
}

async function loadSlotsForBunk(bunkId) {
  const bunkRef = doc(db, COLLECTIONS.bunks, bunkId);
  const slotQuery = query(collection(db, COLLECTIONS.slots), where("bunkId", "==", bunkRef));
  const snapshot = await getDocs(slotQuery);

  state.selectedSlots = snapshot.docs
    .map((slotDoc) => ({
      id: slotDoc.id,
      ...slotDoc.data()
    }))
    .filter((slot) => {
      const slotStart = buildSlotStart(slot);
      return slot.status !== "cancelled" && slotStart && slotStart.getTime() >= Date.now();
    })
    .sort(sortByDateAndTime);

  return state.selectedSlots;
}

async function selectBunk(bunk, options = {}) {
  if (!bunk) return;

  state.selectedBunk = bunk;
  renderDetailLoading(bunk);

  if (options.focusMap) {
    focusBunk(bunk);
  }

  try {
    const slots = await loadSlotsForBunk(bunk.id);
    renderBunkDetails(bunk, slots);
    logAction("USER_VIEW_BUNK_DETAILS", {
      user: state.profile.email,
      bunkId: bunk.id,
      bunkName: bunk.bunkName,
      slotCount: slots.length
    });
  } catch (error) {
    logError("USER_LOAD_BUNK_DETAILS_ERROR", error, { bunkId: bunk.id });
    showMessage("#user-message", error.message, "error");
  }
}

function applySearch(query) {
  state.filteredBunks = searchBunks(query, state.bunks);
  renderBunkList(state.filteredBunks);
  renderBunkMarkers(state.filteredBunks, (bunk) => selectBunk(bunk, { focusMap: false }));
  logAction("USER_SEARCH_BUNKS", {
    query,
    resultCount: state.filteredBunks.length,
    user: state.profile.email
  }, { persist: false });
}

async function bookSlot(slotId) {
  const slot = state.selectedSlots.find((item) => item.id === slotId);
  const bunk = state.selectedBunk;
  const vehicleInput = $(`[data-slot-vehicle="${CSS.escape(slotId)}"]`);
  const vehicleNumber = vehicleInput?.value?.trim() || "";

  if (!slot || !bunk) {
    showMessage("#user-message", "Select a bunk and slot before booking.", "error");
    return;
  }

  const slotRef = doc(db, COLLECTIONS.slots, slotId);
  const bunkRef = doc(db, COLLECTIONS.bunks, bunk.id);
  const userRef = doc(db, COLLECTIONS.users, state.profile.uid);
  const bookingRef = doc(collection(db, COLLECTIONS.bookings));

  try {
    await runTransaction(db, async (transaction) => {
      const slotSnapshot = await transaction.get(slotRef);

      if (!slotSnapshot.exists()) {
        throw new Error("Selected slot no longer exists.");
      }

      const freshSlot = slotSnapshot.data();
      const remainingCapacity = Number(freshSlot.capacity || 0);
      const bookedCount = Number(freshSlot.bookedCount || 0);

      if (freshSlot.status !== "available" || remainingCapacity <= 0) {
        throw new Error("This slot is full or no longer available.");
      }

      const nextCapacity = remainingCapacity - 1;
      const nextBookedCount = bookedCount + 1;

      transaction.update(slotRef, {
        capacity: nextCapacity,
        bookedCount: nextBookedCount,
        status: nextCapacity <= 0 ? "full" : "available",
        updatedAt: serverTimestamp()
      });

      transaction.set(bookingRef, {
        userId: userRef,
        slotId: slotRef,
        bunkId: bunkRef,
        bookingDate: serverTimestamp(),
        status: "confirmed",
        vehicleNumber,
        createdAt: serverTimestamp()
      });
    });

    await logAction("USER_BOOK_SLOT", {
      message: `User ${state.profile.name} booked slot ${slotId} at ${bunk.bunkName}`,
      user: state.profile.email,
      slotId,
      bunkName: bunk.bunkName,
      vehicleNumber
    });

    showMessage(
      "#user-message",
      `Booking confirmed for ${bunk.bunkName} on ${formatDate(slot.date)} at ${formatSlotTime(slot)}.`,
      "success"
    );

    await selectBunk(bunk, { focusMap: false });
    await loadBookings();
    await loadAvailableSlotCount();
    updateSummary();
  } catch (error) {
    logError("USER_BOOK_SLOT_ERROR", error, { slotId, bunkId: bunk.id });
    showMessage("#user-message", error.message, "error");
  }
}

async function loadBookings() {
  const userRef = doc(db, COLLECTIONS.users, state.profile.uid);
  const bookingQuery = query(collection(db, COLLECTIONS.bookings), where("userId", "==", userRef));
  const snapshot = await getDocs(bookingQuery);

  state.bookings = await Promise.all(snapshot.docs.map(async (bookingDoc) => {
    const booking = {
      id: bookingDoc.id,
      ...bookingDoc.data()
    };

    const [slotSnapshot, bunkSnapshot] = await Promise.all([
      booking.slotId ? getDoc(booking.slotId) : Promise.resolve(null),
      booking.bunkId ? getDoc(booking.bunkId) : Promise.resolve(null)
    ]);

    return {
      ...booking,
      slot: slotSnapshot?.exists?.() ? { id: slotSnapshot.id, ...slotSnapshot.data() } : null,
      bunk: bunkSnapshot?.exists?.() ? { id: bunkSnapshot.id, ...bunkSnapshot.data() } : null
    };
  }));

  state.bookings.sort((a, b) => {
    const aKey = `${a.slot?.date || ""} ${a.slot?.startTime || ""}`;
    const bKey = `${b.slot?.date || ""} ${b.slot?.startTime || ""}`;
    return bKey.localeCompare(aKey);
  });

  renderBookings();
  updateSummary();
  logAction("USER_VIEW_BOOKINGS", {
    user: state.profile.email,
    count: state.bookings.length
  });
}

function renderBookings() {
  const tableBody = $("#bookings-table-body");
  if (!tableBody) return;

  if (!state.bookings.length) {
    tableBody.innerHTML = `<tr><td colspan="5">No bookings found.</td></tr>`;
    return;
  }

  tableBody.innerHTML = state.bookings.map((booking) => {
    const slot = booking.slot || {};
    const bunk = booking.bunk || {};
    const canCancel = booking.status === "confirmed" && canCancelBooking(slot);
    const action = canCancel
      ? `<button type="button" class="table-action danger-action" data-cancel-booking="${escapeHTML(booking.id)}">Cancel</button>`
      : `<span class="pill ${getStatusClass(booking.status)}">${escapeHTML(booking.status || "unknown")}</span>`;

    return `
      <tr>
        <td>${escapeHTML(bunk.bunkName || "Deleted bunk")}</td>
        <td>${escapeHTML(formatDate(slot.date))}</td>
        <td>${escapeHTML(formatSlotTime(slot))}</td>
        <td><span class="pill ${getStatusClass(booking.status)}">${escapeHTML(booking.status || "unknown")}</span></td>
        <td>${action}</td>
      </tr>
    `;
  }).join("");
}

async function cancelBooking(bookingId) {
  const booking = state.bookings.find((item) => item.id === bookingId);

  if (!booking || !booking.slot) {
    showMessage("#user-message", "Booking details are not available.", "error");
    return;
  }

  if (!canCancelBooking(booking.slot)) {
    showMessage("#user-message", "Bookings cannot be cancelled within 1 hour of the slot start time.", "error");
    logAction("USER_CANCEL_BOOKING_BLOCKED", { bookingId, user: state.profile.email });
    return;
  }

  const confirmed = window.confirm("Cancel this booking?");
  if (!confirmed) {
    logAction("USER_CANCEL_BOOKING_ABORTED", { bookingId, user: state.profile.email });
    return;
  }

  const bookingRef = doc(db, COLLECTIONS.bookings, bookingId);
  const slotRef = doc(db, COLLECTIONS.slots, getReferenceId(booking.slotId));

  try {
    await runTransaction(db, async (transaction) => {
      const [bookingSnapshot, slotSnapshot] = await Promise.all([
        transaction.get(bookingRef),
        transaction.get(slotRef)
      ]);

      if (!bookingSnapshot.exists()) {
        throw new Error("Booking no longer exists.");
      }

      const freshBooking = bookingSnapshot.data();
      if (freshBooking.status !== "confirmed") {
        throw new Error("Only confirmed bookings can be cancelled.");
      }

      if (!slotSnapshot.exists()) {
        throw new Error("Slot no longer exists.");
      }

      const freshSlot = slotSnapshot.data();
      if (!canCancelBooking(freshSlot)) {
        throw new Error("Bookings cannot be cancelled within 1 hour of the slot start time.");
      }

      const nextCapacity = Number(freshSlot.capacity || 0) + 1;
      const nextBookedCount = Math.max(0, Number(freshSlot.bookedCount || 0) - 1);

      transaction.update(bookingRef, {
        status: "cancelled",
        cancelledAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      transaction.update(slotRef, {
        capacity: nextCapacity,
        bookedCount: nextBookedCount,
        status: "available",
        updatedAt: serverTimestamp()
      });
    });

    await logAction("USER_CANCEL_BOOKING", {
      bookingId,
      slotId: getReferenceId(booking.slotId),
      user: state.profile.email
    });
    showMessage("#user-message", "Booking cancelled and slot capacity restored.", "success");

    await loadBookings();
    if (state.selectedBunk) {
      await selectBunk(state.selectedBunk, { focusMap: false });
    }
    await loadAvailableSlotCount();
    updateSummary();
  } catch (error) {
    logError("USER_CANCEL_BOOKING_ERROR", error, { bookingId });
    showMessage("#user-message", error.message, "error");
  }
}

function bindUserEvents() {
  $("#bunk-search")?.addEventListener("input", (event) => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      applySearch(event.target.value);
    }, 180);
  });

  $("#bunk-list")?.addEventListener("click", (event) => {
    const card = event.target.closest("[data-bunk-id]");
    if (!card) return;
    const bunk = state.bunks.find((item) => item.id === card.dataset.bunkId);
    selectBunk(bunk, { focusMap: true });
  });

  $("#bunk-detail-panel")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-book-slot]");
    if (!button) return;
    bookSlot(button.dataset.bookSlot);
  });

  $("#bookings-table-body")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-cancel-booking]");
    if (!button) return;
    cancelBooking(button.dataset.cancelBooking);
  });

  $("#refresh-bookings")?.addEventListener("click", loadBookings);
}

export async function initUserPage() {
  state.profile = await requireRole("user", "#user-message");
  if (!state.profile) return;

  $("#user-welcome").textContent = `Welcome, ${state.profile.name || "EV owner"}`;
  bindUserEvents();

  try {
    await Promise.all([
      loadBunks(),
      loadAvailableSlotCount(),
      loadBookings()
    ]);
    renderBunkList();
    updateSummary();
    await initMap({
      bunks: state.filteredBunks,
      onMarkerClick: (bunk) => selectBunk(bunk, { focusMap: false })
    });
    await logAction("USER_DASHBOARD_VIEW", {
      user: state.profile.email,
      bunkCount: state.bunks.length
    });
  } catch (error) {
    logError("USER_DASHBOARD_LOAD_ERROR", error, { user: state.profile.email });
    showMessage("#user-message", error.message, "error");
  }
}
