"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Languages } from "lucide-react";
import { translate } from "@/lib/english";

type Choice = "system" | "zh-CN" | "en";
const key = "iplens-language";
const Context = createContext({
  locale: "zh-CN", choice: "system" as Choice, choose: (_value: Choice) => {},
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<Choice>("system");
  const [system, setSystem] = useState("zh-CN");
  useEffect(() => {
    const sync = () => {
      const language = (navigator.languages ?? [navigator.language]).find(code => /^(zh|en)\b/i.test(code));
      setSystem(language?.toLowerCase().startsWith("zh") ? "zh-CN" : "en");
      try {
        const pref = localStorage.getItem(key);
        setChoice(pref === "en" || pref === "zh-CN" ? pref : "system");
      } catch { /* Private mode can still switch languages. */ }
    };
    const storage = (event: StorageEvent) => { if (event.key === key) sync(); };
    sync();
    window.addEventListener("languagechange", sync);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener("languagechange", sync);
      window.removeEventListener("storage", storage);
    };
  }, []);
  function choose(value: Choice) {
    setChoice(value);
    try { localStorage.setItem(key, value); } catch { /* Only persist if storage is available. */ }
  }
  const locale = choice === "system" ? system : choice;
  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = locale === "en" ? "IP Lens · Claude connectivity and IP reputation" : "IP Lens · Claude 连接与 IP 纯净度检测";
  }, [locale]);
  return <Context.Provider value={{ choice, locale, choose }}>{children}</Context.Provider>;
}

export function useLanguage() {
  const value = useContext(Context);
  const en = value.locale === "en";
  return { ...value, en, tr: (key: string) => en ? translate(key) : key };
}

export function LanguageMenu() {
  const { choice, choose, en } = useLanguage();
  return (
    <label className="lang-select" title="语言 / Language">
      <Languages size={18} aria-hidden />
      <span>{en ? "EN" : "中"}</span>
      <select aria-label="语言 / Language" value={choice} onChange={e => choose(e.target.value as Choice)}>
        <option value="system">跟随系统 / System</option>
        <option value="zh-CN">简体中文</option>
        <option value="en">English</option>
      </select>
    </label>
  );
}
