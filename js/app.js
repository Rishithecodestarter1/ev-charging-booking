import { attachAuthForms, checkAuthState, logout } from "./auth.js";
import { logAction, logError } from "./logging.js";
import { $$, getPageName, showMessage } from "./utils.js";

function setupSectionNavigation() {
  const buttons = $$("[data-section-target]");
  const sections = $$("[data-dashboard-section]");

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const targetId = button.dataset.sectionTarget;

      buttons.forEach((item) => {
        item.classList.toggle("is-active", item === button);
      });

      sections.forEach((section) => {
        section.classList.toggle("is-active", section.id === targetId);
      });

      logAction("SECTION_NAVIGATE", { targetId }, { persist: false });
    });
  });
}

function setupLogoutButtons() {
  $$("[data-logout]").forEach((button) => {
    button.addEventListener("click", async () => {
      button.disabled = true;
      await logout();
    });
  });
}

async function loadPageModule(page) {
  try {
    if (page === "admin.html") {
      const { initAdminPage } = await import("./admin.js");
      await initAdminPage();
    }

    if (page === "user.html") {
      const { initUserPage } = await import("./user.js");
      await initUserPage();
    }
  } catch (error) {
    logError("PAGE_MODULE_LOAD_ERROR", error, { page });
    showMessage(".message-banner", "This page could not finish loading. Check the console for details.", "error");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  const page = getPageName();
  logAction("APP_INIT", { page }, { persist: false });

  attachAuthForms();
  setupSectionNavigation();
  setupLogoutButtons();
  checkAuthState();

  await loadPageModule(page);
});
