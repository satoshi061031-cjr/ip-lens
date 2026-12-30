"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useLanguage } from "./language";

const key = "iplens-appearance";
const options = [
  ["light", "浅色", "Light", Sun],
  ["dark", "深色", "Dark", Moon],
  ["system", "跟随系统", "System", Monitor],
] as const;
type Appearance = (typeof options)[number][0];

function preference(): Appearance {
  try {
    const saved = localStorage.getItem(key);
    if (saved === "dark" || saved === "light") return saved;
  } catch { /* Local storage may be unavailable in private browsing. */ }
  return "system";
}

export default function Appearance() {
  const { en } = useLanguage();
  const [choice, setChoice] = useState<Appearance>("system");
  const label = en ? "Appearance" : "外观";
  useEffect(() => {
    const sync = () => setChoice(preference());
    sync();
    const changed = (e: StorageEvent) => {
      if (e.key === key || e.key === null) sync();
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = choice === "system" ? media.matches : choice === "dark";
      document.documentElement.dataset.appearance = dark ? "dark" : "light";
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0d0e10" : "#f7f8f9");
      window.dispatchEvent(new Event("ip-lens-appearance"));
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [choice]);

  function select(value: Appearance) {
    setChoice(value);
    try { localStorage.setItem(key, value); } catch { /* Keep the in-memory preference. */ }
  }

  return (
    <aside className="appearance-head">
      <div className="wrap appearance-bar">
        <strong>{label}</strong>
        <div role="group" aria-label={label}>
          {options.map(([value, zh, english, Icon]) => (
            <button type="button" key={value} aria-pressed={choice === value} onClick={() => select(value)}>
              <Icon size={15} aria-hidden="true" />{en ? english : zh}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}
