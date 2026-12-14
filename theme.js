// Day / night theme. The inline script in each <head> sets html[data-theme] before the CSS
// loads (so there is no flash); this file wires up the header toggle and keeps it in sync.
(() => {
  const STORAGE_KEY = "ni-theme";
  const THEME_COLORS = { day: "#e7e4d6", night: "#141611" };
  const root = document.documentElement;
  const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const readStored = () => {
    try {
      const value = localStorage.getItem(STORAGE_KEY);
      return value === "night" || value === "day" ? value : null;
    } catch {
      return null;
    }
  };

  const systemTheme = () => (darkQuery.matches ? "night" : "day");
  const currentTheme = () => (root.dataset.theme === "night" ? "night" : "day");

  function applyTheme(theme, { animate = false } = {}) {
    if (animate && !reducedMotion.matches) {
      root.classList.add("theme-transition");
      window.setTimeout(() => root.classList.remove("theme-transition"), 450);
    }
    root.dataset.theme = theme;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLORS[theme]);

    document.querySelectorAll(".theme-toggle").forEach((button) => {
      const isNight = theme === "night";
      button.setAttribute("aria-pressed", String(isNight));
      const label = button.querySelector(".theme-toggle-label");
      if (label) label.textContent = isNight ? "Day" : "Night";
    });
  }

  function init() {
    applyTheme(readStored() ?? systemTheme());

    document.querySelectorAll(".theme-toggle").forEach((button) => {
      button.hidden = false;
      button.addEventListener("click", () => {
        const next = currentTheme() === "night" ? "day" : "night";
        try {
          localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // Storage can be unavailable (private mode); the toggle still works for this page.
        }
        applyTheme(next, { animate: true });
      });
    });

    // Follow the system setting until the visitor picks a theme themselves.
    darkQuery.addEventListener("change", () => {
      if (!readStored()) applyTheme(systemTheme(), { animate: true });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
