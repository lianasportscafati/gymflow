"use client";

import { useEffect, useSyncExternalStore } from "react";

type Theme = "light" | "dark";
const key = "gymflow-theme";

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0A0B0E" : "#F6F7FA");
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== key && event.key !== null) return;
    applyTheme(event.newValue === "dark" ? "dark" : "light");
    onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("gymflow-theme-change", onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("gymflow-theme-change", onChange);
  };
}

const getSnapshot = (): Theme => document.documentElement.dataset.theme === "dark" ? "dark" : "light";
const getServerSnapshot = (): Theme => "light";

export default function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => { applyTheme(getSnapshot()); }, [theme]);
  const target = theme === "dark" ? "chiaro" : "scuro";
  function toggle() {
    const next = getSnapshot() === "dark" ? "light" : "dark";
    applyTheme(next);
    try { localStorage.setItem(key, next); } catch { /* Still usable when storage is disabled. */ }
    window.dispatchEvent(new Event("gymflow-theme-change"));
  }
  return (
    <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Attiva tema ${target}`} title={`Attiva tema ${target}`}>
      <svg className="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
      </svg>
      <svg className="theme-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M20.8 13A9 9 0 0 1 11 3.2 9 9 0 1 0 20.8 13Z" />
      </svg>
      <span>Tema {target}</span>
    </button>
  );
}
