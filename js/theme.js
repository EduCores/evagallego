/* ==========================================================================
   Controlador de Tema Claro / Oscuro Compartido (index.html + admin.html)
   Persiste en localStorage y sincroniza entre pestañas
   ========================================================================== */

(function () {
  const KEY = "eg_theme_v1";

  function getPreferred() {
    try {
      const saved = localStorage.getItem(KEY);
      if (saved === "light" || saved === "dark") return saved;
    } catch (_) {}
    if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) {
      return "light";
    }
    return "dark";
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    updateButtons(next);
  }

  function updateButtons(theme) {
    const isLight = theme === "light";
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isLight));
      btn.setAttribute("title", isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro");
      btn.innerHTML = isLight ? '<i class="fi fi-rr-moon" aria-hidden="true"></i>' : '<i class="fi fi-rr-brightness" aria-hidden="true"></i>';
    });
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "light" ? "dark" : "light";
    try {
      localStorage.setItem(KEY, next);
    } catch (_) {}
    applyTheme(next);
  }

  // Aplicar de inmediato antes del primer pintado
  applyTheme(getPreferred());

  document.addEventListener("DOMContentLoaded", () => {
    updateButtons(document.documentElement.getAttribute("data-theme") || "dark");
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", toggleTheme);
    });
  });

  window.addEventListener("storage", (e) => {
    if (e.key === KEY && (e.newValue === "light" || e.newValue === "dark")) {
      applyTheme(e.newValue);
    }
  });
})();
