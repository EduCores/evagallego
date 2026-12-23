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

  function syncThemeColor(theme) {
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "theme-color");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", theme === "light" ? "#f6f4ef" : "#070e1a");
  }

  function applyTheme(theme) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    document.documentElement.style.colorScheme = next;
    syncThemeColor(next);
    updateButtons(next);
  }

  function updateButtons(theme) {
    const isLight = theme === "light";
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(isLight));
      btn.setAttribute("aria-label", isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro");
      btn.setAttribute("title", isLight ? "Cambiar a modo oscuro" : "Cambiar a modo claro");
      btn.innerHTML = isLight ? '<i class="fi fi-rr-moon" aria-hidden="true"></i>' : '<i class="fi fi-rr-brightness" aria-hidden="true"></i>';
    });
  }

  function hasSavedPreference() {
    try {
      const saved = localStorage.getItem(KEY);
      return saved === "light" || saved === "dark";
    } catch (_) {
      return false;
    }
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
    const current = getPreferred();
    applyTheme(current);
    document.querySelectorAll("[data-theme-toggle]").forEach((btn) => {
      btn.addEventListener("click", toggleTheme);
    });
  });

  // Sincronizar al volver atrás/adelante en BFCache móvil
  window.addEventListener("pageshow", () => {
    applyTheme(getPreferred());
  });

  // Seguir cambios del sistema solo si el usuario no eligió manualmente
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onSchemeChange = (e) => {
      if (!hasSavedPreference()) {
        applyTheme(e.matches ? "light" : "dark");
      }
    };
    if (mq.addEventListener) mq.addEventListener("change", onSchemeChange);
    else if (mq.addListener) mq.addListener(onSchemeChange);
  }

  window.addEventListener("storage", (e) => {
    if (e.key === KEY && (e.newValue === "light" || e.newValue === "dark")) {
      applyTheme(e.newValue);
    }
  });
})();
