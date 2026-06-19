import { logAction, logError } from "./logging.js";
import {
  DEFAULT_LOCATION,
  escapeHTML,
  getGoogleMapsUrl,
  normalizeText,
  toNumber
} from "./utils.js";

let mapInstance = null;
let infoWindow = null;
let mapsLoadPromise = null;
let markerClickHandler = null;
const markers = new Map();

function getApiKey() {
  return window.EV_GOOGLE_MAPS_API_KEY || "";
}

function hasUsableApiKey() {
  const key = getApiKey();
  return key && !key.includes("YOUR_GOOGLE_MAPS_API_KEY");
}

function renderMapFallback(container, message) {
  if (!container) return;
  container.innerHTML = `<div class="map-fallback">${escapeHTML(message)}</div>`;
}

function clearMarkers() {
  markers.forEach((marker) => marker.setMap(null));
  markers.clear();
}

export function getUserLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(DEFAULT_LOCATION);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: "Your location"
        };
        logAction("MAP_USER_LOCATION_ALLOWED", coords, { persist: false });
        resolve(coords);
      },
      () => {
        logAction("MAP_USER_LOCATION_FALLBACK", DEFAULT_LOCATION, { persist: false });
        resolve(DEFAULT_LOCATION);
      },
      {
        enableHighAccuracy: true,
        timeout: 7000,
        maximumAge: 60000
      }
    );
  });
}

export function loadGoogleMapsApi() {
  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  if (!hasUsableApiKey()) {
    return Promise.reject(new Error("Google Maps API key is not configured."));
  }

  if (mapsLoadPromise) {
    return mapsLoadPromise;
  }

  mapsLoadPromise = new Promise((resolve, reject) => {
    const callbackName = `initEvMaps_${Date.now()}`;
    const script = document.createElement("script");

    window[callbackName] = () => {
      delete window[callbackName];
      resolve(window.google.maps);
    };

    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(getApiKey())}&libraries=places&callback=${callbackName}`;
    script.async = true;
    script.defer = true;
    script.onerror = () => {
      delete window[callbackName];
      reject(new Error("Google Maps script failed to load."));
    };

    document.head.appendChild(script);
  });

  return mapsLoadPromise;
}

export async function initMap(options = {}) {
  const {
    containerId = "map",
    bunks = [],
    onMarkerClick = null
  } = options;
  const container = document.getElementById(containerId);

  markerClickHandler = onMarkerClick;

  if (!container) {
    return null;
  }

  if (!hasUsableApiKey()) {
    renderMapFallback(container, "Google Maps API key is not configured. Replace YOUR_GOOGLE_MAPS_API_KEY in user.html.");
    return null;
  }

  try {
    const userLocation = await getUserLocation();
    await loadGoogleMapsApi();

    mapInstance = new window.google.maps.Map(container, {
      center: userLocation,
      zoom: 12,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true
    });

    infoWindow = new window.google.maps.InfoWindow();
    renderBunkMarkers(bunks, onMarkerClick);
    logAction("MAP_INITIALISED", { center: userLocation, bunkCount: bunks.length }, { persist: false });
    return mapInstance;
  } catch (error) {
    logError("MAP_INIT_ERROR", error);
    renderMapFallback(container, error.message);
    return null;
  }
}

export function addBunkMarker(bunk, onMarkerClick = markerClickHandler) {
  if (!mapInstance || !window.google?.maps) return null;

  const latitude = toNumber(bunk.latitude, null);
  const longitude = toNumber(bunk.longitude, null);

  if (latitude === null || longitude === null) {
    return null;
  }

  const marker = new window.google.maps.Marker({
    position: {
      lat: latitude,
      lng: longitude
    },
    map: mapInstance,
    title: bunk.bunkName
  });

  marker.addListener("click", () => {
    const mapsUrl = getGoogleMapsUrl(latitude, longitude);
    infoWindow.setContent(`
      <div>
        <strong>${escapeHTML(bunk.bunkName)}</strong>
        <p>${escapeHTML(bunk.address)}</p>
        <a href="${mapsUrl}" target="_blank" rel="noopener">Open directions</a>
      </div>
    `);
    infoWindow.open(mapInstance, marker);
    logAction("MAP_MARKER_CLICK", { bunkId: bunk.id, bunkName: bunk.bunkName }, { persist: false });
    onMarkerClick?.(bunk);
  });

  markers.set(bunk.id, marker);
  return marker;
}

export function renderBunkMarkers(bunks = [], onMarkerClick = markerClickHandler) {
  clearMarkers();
  bunks.forEach((bunk) => addBunkMarker(bunk, onMarkerClick));
}

export function focusBunk(bunk, openInfo = false) {
  if (!mapInstance || !window.google?.maps || !bunk) return;

  const latitude = toNumber(bunk.latitude, null);
  const longitude = toNumber(bunk.longitude, null);
  if (latitude === null || longitude === null) return;

  const position = {
    lat: latitude,
    lng: longitude
  };

  mapInstance.panTo(position);
  mapInstance.setZoom(15);

  const marker = markers.get(bunk.id);
  if (marker && openInfo) {
    window.google.maps.event.trigger(marker, "click");
  }
}

export function searchBunks(query, bunks = []) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return bunks;

  return bunks.filter((bunk) => {
    const name = normalizeText(bunk.bunkName);
    const address = normalizeText(bunk.address);
    return name.includes(normalizedQuery) || address.includes(normalizedQuery);
  });
}
